-- ============================================================
-- INTERTER : les épreuves locales, fabriquées selon la ville du joueur
--
-- 1. La table faits_locaux reçoit une fois, par import d'un fichier CSV,
--    des faits publics sur toute la France (monuments, personnalités).
--    Fichier fabriqué par scripts/faits-locaux.mjs.
-- 2. Quand un joueur choisit sa ville, generer_defis_locaux fabrique les
--    épreuves de sa commune, des communes à moins de 15 km et de la grande
--    ville proche. Aucun appel réseau. Chaque commune n'est faite qu'une
--    fois : le joueur suivant du même coin retrouve les mêmes épreuves.
-- 3. epreuves_locales donne les épreuves du jour, record_practice_answer
--    enregistre la réponse et les points de la ville.
--
-- Ces épreuves portent collection = 'locale' : la Quête du Jour et les
-- défis entre amis ne prennent que les épreuves sans collection.
-- Tant que faits_locaux est vide, rien n'est fabriqué. Rejouable.
-- ============================================================
begin;

-- ============================================================
-- 1. TABLES
-- ============================================================
create table if not exists public.faits_locaux (
  cle      text primary key,                 -- 'mh:PA00100200', 'pers:Q39931'
  genre    text not null check (genre in ('monument', 'siecle', 'personne')),
  city_id  text not null references public.cities (id),
  nom      text not null,
  detail   text,                             -- siècle (en chiffres) ou métier
  annee    text                              -- année de naissance, vide si inconnue
);
create index if not exists faits_locaux_city_idx on public.faits_locaux (city_id);

-- Les communes dont les épreuves sont déjà fabriquées
create table if not exists public.communes_pretes (
  city_id   text primary key references public.cities (id),
  prete_le  timestamptz not null default now()
);

create table if not exists public.signalements (
  item_id     uuid not null references public.game_items (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (item_id, user_id)
);

-- Ces tables contiennent les réponses ou servent en interne : aucun joueur
-- ne les lit, seules les fonctions ci-dessous y touchent.
alter table public.faits_locaux    enable row level security;
alter table public.communes_pretes enable row level security;
alter table public.signalements    enable row level security;
revoke all on public.faits_locaux, public.communes_pretes, public.signalements
  from anon, authenticated;

-- La commune dont parle l'épreuve, et sa clé (une épreuve par fait)
alter table public.game_items add column if not exists city_id text references public.cities (id);
alter table public.game_items add column if not exists cle text;
create unique index if not exists game_items_cle_idx on public.game_items (cle);
create index if not exists game_items_city_idx on public.game_items (city_id) where is_active;

create index if not exists cities_latitude_idx on public.cities (latitude);
create index if not exists cities_grandes_idx on public.cities (id) where population >= 100000;

-- ============================================================
-- 2. OUTILS
-- ============================================================
-- Distance en km (approximation plane, assez juste à l'échelle d'une région)
create or replace function public.distance_km(
  lat1 double precision, lon1 double precision, lat2 double precision, lon2 double precision
)
returns double precision
language sql immutable
as $$
  select 111.2 * sqrt(power(lat1 - lat2, 2) + power((lon1 - lon2) * cos(radians(lat1)), 2));
$$;

-- « de Limoges », « d'Orvault », « du Havre », « des Abymes »
create or replace function public.de_commune(p_nom text)
returns text
language sql immutable
as $$
  select case
    when p_nom ~ '^Le '  then 'du '  || substr(p_nom, 4)
    when p_nom ~ '^Les ' then 'des ' || substr(p_nom, 5)
    when p_nom ~* '^[aeiouyhàâéèêëîïôœ]' then 'd''' || p_nom
    else 'de ' || p_nom
  end;
$$;

-- Les 8 communes les plus proches, d'au moins p_min habitants
create or replace function public.communes_autour(p_city text, p_min integer)
returns table (nom text, habitants integer, km double precision)
language sql stable
set search_path = public
as $$
  select c.name, c.population, public.distance_km(v.latitude, v.longitude, c.latitude, c.longitude) as km
  from public.cities v join public.cities c
    on c.latitude between v.latitude - 0.4 and v.latitude + 0.4
   and c.longitude between v.longitude - 0.6 and v.longitude + 0.6
  where v.id = p_city and c.population >= p_min and c.id <> v.id and c.name <> v.name
  order by km limit 8;
$$;

-- Compose un QCM : la bonne réponse et 3 fausses, dans un ordre fixé par la
-- clé. Rend null s'il n'y a pas assez de fausses réponses.
create or replace function public.qcm_local(
  p_cle text, p_question text, p_bonne text, p_fausses text[], p_explication text
)
returns jsonb
language sql immutable
as $$
  with fausses as (
    select x from (select distinct unnest(p_fausses) as x) s
    where x <> p_bonne
    order by md5(p_cle || x) limit 3
  ), choix as (
    select x, row_number() over (order by md5(x || p_cle)) - 1 as rang
    from (select x from fausses union all select p_bonne) s
  )
  select jsonb_build_object(
    'question', p_question,
    'choices', jsonb_agg(x order by rang),
    'answer', max(rang) filter (where x = p_bonne),
    'explanation', p_explication)
  from choix having count(*) = 4;
$$;

-- La zone d'un joueur : sa commune, les 30 plus proches à moins de 15 km, et
-- la grande ville (100 000 habitants à moins de 80 km, sinon la plus peuplée
-- du département). Le poids dit combien d'épreuves la commune place par tour.
create or replace function public.zone_locale(p_city text)
returns table (city_id text, poids integer)
language sql stable
set search_path = public
as $$
  with v as (
    select * from public.cities where id = p_city
  ), voisines as (
    select c.id
    from v join public.cities c
      on c.latitude between v.latitude - 0.14 and v.latitude + 0.14
     and c.longitude between v.longitude - 0.25 and v.longitude + 0.25
    where c.id <> v.id
      and public.distance_km(v.latitude, v.longitude, c.latitude, c.longitude) <= 15
    order by public.distance_km(v.latitude, v.longitude, c.latitude, c.longitude)
    limit 30
  ), metropole as (
    select c.id
    from v join public.cities c on c.population >= 100000
    where public.distance_km(v.latitude, v.longitude, c.latitude, c.longitude) <= 80
    -- La plus attirante, pas la plus proche : Paris pour Versailles, pas Boulogne
    order by c.population / power(10 + public.distance_km(v.latitude, v.longitude, c.latitude, c.longitude), 2) desc
    limit 1
  ), chef_lieu as (
    select c.id
    from v join public.cities c on c.department_code = v.department_code
    where not exists (select 1 from metropole)
    order by c.population desc nulls last
    limit 1
  )
  select id, max(poids) from (
    select id, 5 as poids from v
    union all select id, 3 from metropole
    union all select id, 3 from chef_lieu
    union all select id, 1 from voisines
  ) s group by id;
$$;

-- ============================================================
-- 3. FABRIQUER LES ÉPREUVES D'UNE ZONE
-- ============================================================
create or replace function public.generer_defis_locaux(p_city text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_communes text[];
  v_loin     text[];
  v_grande   text;
  v_total    integer := 0;
  v_ajout    integer;
begin
  -- Sans les faits importés, on ne marque rien : la commune sera faite plus tard
  if p_city is null or not exists (select 1 from public.faits_locaux) then
    return 0;
  end if;

  with nouvelles as (
    insert into public.communes_pretes (city_id)
    select z.city_id from public.zone_locale(p_city) z
    on conflict do nothing
    returning city_id
  )
  select array_agg(city_id) into v_communes from nouvelles;
  if v_communes is null then
    return 0;
  end if;

  -- a) Monuments et personnalités. Les fausses réponses sont des communes
  --    voisines, et parfois la grande ville : elle n'est pas toujours la bonne.
  select c.name into v_grande
  from public.zone_locale(p_city) z join public.cities c on c.id = z.city_id
  where z.city_id <> p_city order by z.poids desc, c.population desc nulls last limit 1;

  insert into public.game_items (game_type, theme, collection, department_code, city_id, cle, payload)
  select 'qcm', 'chroniques', 'locale', c.department_code, c.id, f.cle, q.payload
  from public.cities c
  join public.faits_locaux f on f.city_id = c.id
  cross join lateral (
    -- « Solignac (Haute-Vienne) », mais « Paris » tout court
    select c.name || coalesce(' (' || nullif(c.department_name, c.name) || ')', '') as nom
  ) lieu
  cross join lateral (
    select array_agg(a.nom) as noms
    from (
      -- Autour d'une ville, on écarte les hameaux
      select b.nom from public.communes_autour(c.id, case when c.population >= 20000 then 2000 else 100 end) b
      union select v_grande
    ) a
    where strpos(public.norm_txt(f.nom), public.norm_txt(a.nom)) = 0
  ) autour
  cross join lateral (
    select case f.genre
      when 'monument' then public.qcm_local(f.cle,
        'Dans quelle commune se trouve ce monument : ' || f.nom || ' ?',
        c.name, autour.noms,
        upper(left(f.nom, 1)) || substr(f.nom, 2) || ' : ' || lieu.nom || '. Monument historique protégé.')
      when 'personne' then public.qcm_local(f.cle,
        'Quelle commune a vu naître ' || f.nom || ', ' || f.detail || ' ?',
        c.name, autour.noms,
        f.nom || ', ' || f.detail || '. Lieu de naissance : ' || lieu.nom || coalesce(', en ' || nullif(f.annee, ''), '') || '.')
      when 'siecle' then public.qcm_local(f.cle,
        'De quel siècle date ce monument : ' || f.nom
          || case when strpos(public.norm_txt(f.nom), public.norm_txt(c.name)) = 0
                  then ' (' || c.name || ')' else '' end || ' ?',
        f.detail || 'e siècle',
        -- Un siècle sur deux, du 10e au 20e : les réponses restent distinctes
        (select array_agg(s || 'e siècle') from generate_series(10, 20) s
          where s <> f.detail::integer and (s - f.detail::integer) % 2 = 0),
        upper(left(f.nom, 1)) || substr(f.nom, 2) || ' : construction principale au ' || f.detail
          || 'e siècle, selon le ministère de la Culture.')
    end as payload
  ) q
  where c.id = any (v_communes) and q.payload is not null
  on conflict (cle) do nothing;
  get diagnostics v_total = row_count;

  -- b) Géographie : trois questions par commune, avec ses vraies voisines
  select array_agg(name) into v_loin from (
    select c.name from public.cities c, public.cities v
    where v.id = p_city and c.region_name <> v.region_name
      and c.population between 2000 and 20000
      and public.distance_km(v.latitude, v.longitude, c.latitude, c.longitude) > 200
    order by md5(p_city || c.id) limit 60
  ) s;

  insert into public.game_items (game_type, theme, collection, department_code, city_id, cle, payload)
  select 'qcm', 'geographie', 'locale', c.department_code, c.id, q.cle, q.payload
  from public.cities c
  cross join lateral (
    select array_agg(a.nom order by a.km) as noms,
           array_agg(a.habitants order by a.km) as habitants,
           array_agg(a.km order by a.km) as km
    from public.communes_autour(c.id, 100) a
  ) a
  cross join lateral (
    -- La plus peuplée : la commune et ses trois premières voisines
    select 'pop:' || c.id as cle, public.qcm_local('pop:' || c.id,
      'Laquelle de ces communes a le plus d''habitants ?',
      t.nom, array[c.name] || a.noms[1:3],
      t.nom || ' compte ' || replace(to_char(t.hab, 'FM999G999G999'), ',', ' ') || ' habitants, devant '
        || t.second || ' (' || replace(to_char(t.hab2, 'FM999G999G999'), ',', ' ') || ').') as payload
    from (
      select nom, hab, lead(nom) over (order by hab desc) as second, lead(hab) over (order by hab desc) as hab2
      from unnest(array[c.name] || a.noms[1:3], array[c.population] || a.habitants[1:3]) as u (nom, hab)
      order by hab desc limit 1
    ) t
    where t.hab >= 1.25 * t.hab2

    union all
    -- La plus proche : la première voisine contre les plus éloignées des huit
    select 'proche:' || c.id, public.qcm_local('proche:' || c.id,
      'Quelle commune est la plus proche ' || public.de_commune(c.name) || ' ?',
      a.noms[1], a.noms[6:8],
      a.noms[1] || ' est à environ ' || greatest(1, round(a.km[1])) || ' km ' || public.de_commune(c.name)
        || ' à vol d''oiseau.')
    where a.km[6] >= 1.5 * a.km[1]

    union all
    -- L'intruse : trois voisines et une commune d'une autre région
    select 'intrus:' || c.id, public.qcm_local('intrus:' || c.id,
      'Trois de ces communes sont à côté ' || public.de_commune(c.name) || '. Laquelle en est loin ?',
      l.name, a.noms[1:3],
      l.name || ' se trouve dans une autre région : ' || l.region_name || ' (' || l.department_name || ').')
    from (
      select x.name, x.region_name, x.department_name
      from public.cities x
      where x.name = any (v_loin) and x.population between 2000 and 20000
        and x.region_name <> c.region_name
        and public.distance_km(c.latitude, c.longitude, x.latitude, x.longitude) > 150
      order by md5(c.id || x.id) limit 1
    ) l
    where a.km[3] <= 20
  ) q
  where c.id = any (v_communes) and c.population > 0 and q.payload is not null
  on conflict (cle) do nothing;
  get diagnostics v_ajout = row_count;

  return v_total + v_ajout;
end;
$$;

-- Au choix de la ville. Une erreur ici ne doit jamais empêcher l'inscription :
-- epreuves_locales refera l'essai à la première partie.
create or replace function public.profil_ville_choisie()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.generer_defis_locaux(new.city_id);
  return new;
exception when others then
  raise warning 'Épreuves locales de % non fabriquées : %', new.city_id, sqlerrm;
  return new;
end;
$$;

drop trigger if exists profil_ville_choisie on public.profiles;
create trigger profil_ville_choisie
  after insert or update of city_id on public.profiles
  for each row when (new.city_id is not null)
  execute function public.profil_ville_choisie();

-- ============================================================
-- 4. JOUER
-- ============================================================
-- Les épreuves du jour d'un joueur, toujours les mêmes tout au long de la
-- journée. D'abord celles qu'il n'a jamais jouées, puis les plus anciennes.
-- On alterne monuments, personnalités et géographie, et on fait le tour des
-- communes pour que la grande ville ne prenne pas toute la place.
create or replace function public.tirage_local(p_user uuid, p_nombre integer)
returns table (item_id uuid, ordre bigint)
language sql stable
set search_path = public
as $$
  with zone as (
    select z.city_id, z.poids
    from public.profiles p, public.zone_locale(p.city_id) z
    where p.id = p_user
  ), jouees as (
    select pp.item_id, max(pp.played_date) as derniere
    from public.practice_plays pp
    where pp.user_id = p_user and pp.played_date < (now() at time zone 'Europe/Paris')::date
    group by pp.item_id
  ), banque as (
    select g.id, j.derniere, z.poids, g.city_id,
           case when g.cle like 'mh:%' then 'mh' when g.cle like 'pers:%' then 'pers' else 'geo' end as famille,
           md5(g.id::text || p_user::text) as hasard
    from zone z
    join public.game_items g on g.city_id = z.city_id and g.is_active and g.collection = 'locale'
    left join jouees j on j.item_id = g.id
  ), tours as (
    select *, (row_number() over (partition by derniere, famille, city_id order by hasard) - 1) / poids as tour
    from banque
  ), rangs as (
    select *, row_number() over (partition by famille order by derniere nulls first, tour, hasard) as rang
    from tours
  )
  select id, row_number() over (order by derniere nulls first, rang, hasard)
  from rangs
  order by 2
  limit p_nombre;
$$;

-- Combien d'épreuves aujourd'hui : 2, ou 5 de plus que déjà jouées (Supporter)
create or replace function public.quota_local(p_supporter boolean, p_jouees integer)
returns integer
language sql immutable
as $$
  select case when p_supporter then p_jouees + 5 else 2 end;
$$;

-- EPREUVES_LOCALES() → {ville, jouees, epreuves: [{id, game_type, theme, payload}]}
create or replace function public.epreuves_locales()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user    public.profiles;
  v_jouees  integer;
begin
  select * into v_user from public.profiles where id = auth.uid();
  if not found or v_user.city_id is null then
    raise exception 'Choisis d''abord ta ville';
  end if;

  -- Joueurs inscrits avant les épreuves locales, ou fabrication ratée
  perform public.generer_defis_locaux(v_user.city_id);

  select count(*) into v_jouees from public.practice_plays
    where user_id = v_user.id and played_date = (now() at time zone 'Europe/Paris')::date;

  return jsonb_build_object(
    'ville', (select name from public.cities where id = v_user.city_id),
    'jouees', v_jouees,
    'epreuves', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', g.id, 'game_type', g.game_type, 'theme', g.theme, 'payload', g.payload)
             order by t.ordre), '[]'::jsonb)
      from public.tirage_local(v_user.id, public.quota_local(v_user.is_supporter, v_jouees)) t
      join public.game_items_public g on g.id = t.item_id
      where not exists (
        select 1 from public.practice_plays pp
        where pp.user_id = v_user.id and pp.item_id = t.item_id
          and pp.played_date = (now() at time zone 'Europe/Paris')::date)
    ));
end;
$$;

-- RECORD_PRACTICE_ANSWER : remplace la version de la 0002. L'épreuve doit
-- faire partie du tirage du jour du joueur, et ne se joue qu'une fois. Un
-- second essai (p_essai = 2) vaut 5 points, comme dans la Quête du Jour.
drop function if exists public.record_practice_answer(uuid, jsonb);
create or replace function public.record_practice_answer(
  p_item_id uuid, p_answer jsonb, p_essai integer default 1
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user     public.profiles;
  v_item     public.game_items;
  v_today    date := (now() at time zone 'Europe/Paris')::date;
  v_jouees   integer;
  v_correct  boolean;
  v_points   integer;
begin
  -- for update : deux envois en même temps passent l'un après l'autre
  select * into v_user from public.profiles where id = auth.uid() for update;
  if not found or v_user.city_id is null then
    raise exception 'Choisis d''abord ta ville';
  end if;

  if exists (select 1 from public.practice_plays
             where user_id = v_user.id and item_id = p_item_id and played_date = v_today) then
    raise exception 'Tu as déjà joué cette épreuve aujourd''hui';
  end if;

  select count(*) into v_jouees from public.practice_plays
    where user_id = v_user.id and played_date = v_today;

  if not exists (
    select 1 from public.tirage_local(v_user.id, public.quota_local(v_user.is_supporter, v_jouees)) t
    where t.item_id = p_item_id
  ) then
    raise exception 'Cette épreuve ne fait pas partie de tes épreuves du jour';
  end if;

  select * into v_item from public.game_items where id = p_item_id;
  v_correct := public.check_answer(v_item, coalesce(p_answer, '{}'::jsonb));
  v_points := case when not v_correct then 0 when p_essai = 1 then 10 else 5 end;

  insert into public.practice_plays (user_id, item_id, played_date, is_correct)
    values (v_user.id, v_item.id, v_today, v_correct);

  -- play_count n'augmente pas : le classement l'affiche en nombre de quêtes
  if v_points > 0 then
    insert into public.city_scores (city_id, total_points) values (v_user.city_id, v_points)
    on conflict (city_id)
      do update set total_points = city_scores.total_points + excluded.total_points,
                    updated_at   = now();
  end if;

  return jsonb_build_object('is_correct', v_correct, 'points', v_points);
end;
$$;

-- SIGNALER_EPREUVE : le joueur dit qu'une épreuve locale est fausse. À trois
-- joueurs différents, elle n'est plus proposée à personne.
create or replace function public.signaler_epreuve(p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.practice_plays pp join public.game_items g on g.id = pp.item_id
    where pp.user_id = auth.uid() and pp.item_id = p_item_id and g.collection = 'locale'
  ) then
    raise exception 'Joue d''abord cette épreuve';
  end if;
  insert into public.signalements (item_id, user_id) values (p_item_id, auth.uid())
    on conflict do nothing;
  update public.game_items set is_active = false
    where id = p_item_id
      and (select count(*) from public.signalements where item_id = p_item_id) >= 3;
end;
$$;

-- ============================================================
-- 5. DROITS : les joueurs n'appellent que les trois fonctions du jeu
-- ============================================================
revoke execute on function
  public.communes_autour(text, integer), public.zone_locale(text),
  public.qcm_local(text, text, text, text[], text), public.generer_defis_locaux(text),
  public.profil_ville_choisie(), public.tirage_local(uuid, integer),
  public.quota_local(boolean, integer),
  public.epreuves_locales(), public.record_practice_answer(uuid, jsonb, integer),
  public.signaler_epreuve(uuid)
  from public, anon, authenticated;
grant execute on function
  public.epreuves_locales(), public.record_practice_answer(uuid, jsonb, integer),
  public.signaler_epreuve(uuid)
  to authenticated;

commit;
