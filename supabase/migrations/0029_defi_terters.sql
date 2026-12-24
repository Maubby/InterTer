-- ============================================================
-- INTERTER : le défi « terter contre terter »
--
-- 1. Cinq questions sur la zone du créateur, cinq sur celle de son ami.
--    Les deux joueurs répondent aux dix. La moitié du créateur est tirée au
--    lancement, celle de l'ami quand il relève le défi : sa ville est alors
--    connue. Un ami choisi dans la liste a sa moitié dès le lancement.
-- 2. Un même lien sert à plusieurs amis : chacun a son face-à-face avec le
--    créateur, qui joue son terter une fois, puis celui de chaque ami.
-- 3. À égalité de points, le meilleur score à l'extérieur l'emporte. Deux
--    joueurs de la même ville font un derby, sans ce départage.
-- 4. Chaque réponse est enregistrée aussitôt (repondre_duel), pour tous les
--    genres de défi : recharger la page reprend la partie où elle en était.
--    L'explication, qui donne souvent la réponse, n'arrive qu'après le coup.
-- 5. Le défi national (« Défi France ») reste, avec 3 mini-jeux au plus.
--
-- play_duel et challenge_friend disparaissent : passer cette migration, puis
-- publier les écrans dans la foulée. À passer APRÈS 0028. Rejouable.
-- ============================================================
begin;

-- ============================================================
-- 1. TABLES
-- ============================================================
alter table public.duels drop constraint if exists duels_kind_chk;
alter table public.duels add constraint duels_kind_chk check (kind in ('duel', 'veillee', 'terter'));

-- Défi de terters : duels.item_ids est la moitié du créateur, et city_id sa
-- ville au lancement (il peut en changer ensuite)
alter table public.duels add column if not exists city_id text references public.cities (id);

-- Un ami qui a relevé le défi, et sa moitié
create table if not exists public.duel_adversaires (
  duel_id     uuid not null references public.duels (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  city_id     text not null references public.cities (id),
  item_ids    uuid[] not null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '7 days',
  primary key (duel_id, user_id)
);
create index if not exists duel_adversaires_user_idx on public.duel_adversaires (user_id);

-- Les réponses, une par une. juste reste vide tant qu'il reste un essai.
create table if not exists public.duel_coups (
  duel_id   uuid not null references public.duels (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  item_id   uuid not null references public.game_items (id) on delete cascade,
  essais    integer not null default 0,
  reponse   jsonb,
  juste     boolean,
  points    integer not null default 0,
  joker     integer[],                       -- les choix retirés par le joker
  joue_le   timestamptz not null default now(),
  primary key (duel_id, user_id, item_id)
);
create index if not exists duel_coups_user_idx on public.duel_coups (user_id, item_id);

alter table public.duel_adversaires enable row level security;
alter table public.duel_coups       enable row level security;
revoke all on public.duel_adversaires, public.duel_coups from anon, authenticated;

-- ============================================================
-- 2. TIRER LES CINQ QUESTIONS D'UN TERTER
-- Le mélange suit ce que la base contient, avec quatre garde-fous :
--   - une question sur la commune même, s'il en reste une jamais jouée ;
--   - trois au plus sur une même commune ;
--   - deux au plus de géographie ;
--   - jamais plus de deux fois la même bonne réponse (sinon il suffirait de
--     répondre « Versailles » partout).
-- Les deux du milieu cèdent quand la zone n'a rien d'autre. D'abord les
-- questions qu'aucun des joueurs n'a jouées, puis les autres, puis des
-- questions nationales (la Guyane, par exemple, n'a pas de quoi faire).
-- ============================================================
create or replace function public.tirer_terter(p_city text, p_joueurs uuid[], p_exclus uuid[])
returns uuid[]
language plpgsql
security definer
set search_path = public
as $$
declare
  -- La banque de la zone, mélangée une fois : une épreuve par rang
  b_id        uuid[];
  b_commune   text[];
  b_geo       boolean[];
  b_bonne     text[];
  b_vue       boolean[];
  v_choix     uuid[] := '{}';
  v_bonnes    text[] := '{}';
  v_communes  text[] := '{}';
  v_geo       integer := 0;
begin
  -- Une panne ici ne bloque pas le défi : on aura des questions nationales
  begin
    perform public.generer_defis_locaux(p_city);
  exception when others then
    raise warning 'Épreuves locales de % non fabriquées : %', p_city, sqlerrm;
  end;

  select array_agg(id order by hasard), array_agg(city_id order by hasard), array_agg(geo order by hasard),
         array_agg(bonne order by hasard), array_agg(vue order by hasard)
    into b_id, b_commune, b_geo, b_bonne, b_vue
  from (
    select g.id, g.city_id,
           split_part(g.cle, ':', 1) in ('pop', 'proche', 'intrus') as geo,
           g.payload->'choices'->>(g.payload->>'answer')::integer as bonne,
           exists (select 1 from public.practice_plays pp
                   where pp.item_id = g.id and pp.user_id = any (p_joueurs))
             or exists (select 1 from public.duel_coups dc
                        where dc.item_id = g.id and dc.user_id = any (p_joueurs) and dc.essais > 0) as vue,
           -- Au hasard, mais une commune de poids 5 sort plus souvent
           -power(random(), 1.0 / z.poids) as hasard
    from public.zone_locale(p_city) z
    join public.game_items g on g.city_id = z.city_id and g.is_active and g.collection = 'locale'
    where g.id <> all (p_exclus)
  ) banque;

  -- D'abord les questions jamais jouées, puis les autres. À chaque fois :
  -- 0 : une sur la commune même ; 1 : tous les garde-fous ; 2 : géographie
  -- libre ; 3 : commune libre
  <<tirage>>
  for v_tour in 0..7 loop
    for i in 1..coalesce(cardinality(b_id), 0) loop
      exit tirage when cardinality(v_choix) = 5;
      exit when v_tour % 4 = 0 and p_city = any (v_communes);
      continue when b_vue[i] <> (v_tour >= 4)
        or b_id[i] = any (v_choix)
        or cardinality(array_positions(v_bonnes, b_bonne[i])) >= 2
        or (v_tour % 4 = 0 and b_commune[i] <> p_city)
        or (v_tour % 4 < 3 and cardinality(array_positions(v_communes, b_commune[i])) >= 3)
        or (v_tour % 4 < 2 and b_geo[i] and v_geo >= 2);
      v_choix    := v_choix || b_id[i];
      v_bonnes   := v_bonnes || b_bonne[i];
      v_communes := v_communes || b_commune[i];
      v_geo      := v_geo + b_geo[i]::integer;
    end loop;
  end loop;

  if cardinality(v_choix) < 5 then
    v_choix := v_choix || array(
      select g.id from public.game_items g
      where g.is_active and g.collection is null and g.department_code is null
        and g.game_type in ('qcm', 'true_false', 'carte')
        and g.id <> all (p_exclus)
      order by exists (select 1 from public.duel_coups dc
                       where dc.item_id = g.id and dc.user_id = any (p_joueurs)), random()
      limit 5 - cardinality(v_choix));
  end if;
  if cardinality(v_choix) < 5 then
    raise exception 'Pas assez de questions pour l''instant';
  end if;

  return array(select x from unnest(v_choix) x order by random());
end;
$$;

-- ============================================================
-- 3. LANCER ET RELEVER
-- ============================================================
-- Enregistre un défi, avec un code libre de 6 caractères
create or replace function public.nouveau_duel(p_kind text, p_items uuid[], p_city text default null)
returns public.duels
language plpgsql
security definer
set search_path = public
as $$
declare
  v_duel   public.duels;
  v_code   text;
  v_alpha  text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- sans 0/O ni 1/I
begin
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_alpha, 1 + floor(random() * length(v_alpha))::int, 1);
    end loop;
    begin
      insert into public.duels (code, created_by, item_ids, kind, city_id)
        values (v_code, auth.uid(), p_items, p_kind, p_city)
        returning * into v_duel;
      return v_duel;
    exception when unique_violation then
      null;  -- code déjà pris : on en tire un autre
    end;
  end loop;
end;
$$;

-- Qui peut lancer un défi : un joueur qui a une ville, 20 fois par jour au plus.
-- Rend sa ville.
create or replace function public.verifier_lanceur()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_city text;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  select city_id into v_city from public.profiles where id = auth.uid();
  if v_city is null then
    raise exception 'Choisis d''abord ta ville pour défier tes amis !';
  end if;
  if (select count(*) from public.duels
        where created_by = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Tu as lancé beaucoup de défis aujourd''hui : reviens demain !';
  end if;
  return v_city;
end;
$$;

-- Ajoute un ami au défi et tire sa moitié. Aucune question ne sert deux fois
-- sur le même lien.
create or replace function public.ajouter_adversaire(p_duel uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_duel    public.duels;
  v_city    text;
  v_exclus  uuid[];
begin
  -- for update : deux amis qui arrivent ensemble passent l'un après l'autre
  select * into v_duel from public.duels where id = p_duel for update;
  if exists (select 1 from public.duel_adversaires where duel_id = p_duel and user_id = p_user) then
    return;
  end if;
  if (select count(*) from public.duel_adversaires where duel_id = p_duel) >= 20 then
    raise exception 'Ce défi a déjà 20 adversaires : lance le tien !';
  end if;

  select city_id into v_city from public.profiles where id = p_user;
  select v_duel.item_ids || coalesce(array_agg(x), '{}') into v_exclus
    from public.duel_adversaires a, unnest(a.item_ids) x where a.duel_id = p_duel;

  insert into public.duel_adversaires (duel_id, user_id, city_id, item_ids)
  values (p_duel, p_user, v_city,
          public.tirer_terter(v_city, array[v_duel.created_by, p_user], v_exclus));
end;
$$;

-- CREATE_DUEL_TERTER(p_ami) → code du défi. Avec un ami de la liste, sa ville
-- est connue : les dix questions sont prêtes tout de suite.
create or replace function public.create_duel_terter(p_ami uuid default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_city  text := public.verifier_lanceur();
  v_duel  public.duels;
begin
  if p_ami is not null and not exists (
    select 1 from public.friendships where user_id = auth.uid() and friend_id = p_ami
  ) then
    raise exception 'Tu ne peux défier que tes amis';
  end if;

  v_duel := public.nouveau_duel('terter',
    public.tirer_terter(v_city, array_remove(array[auth.uid(), p_ami], null), '{}'), v_city);

  if p_ami is not null then
    insert into public.duel_invites (duel_id, user_id) values (v_duel.id, p_ami);
    if exists (select 1 from public.profiles where id = p_ami and city_id is not null) then
      perform public.ajouter_adversaire(v_duel.id, p_ami);
    end if;
  end if;
  return v_duel.code;
end;
$$;

-- RELEVER_DUEL(p_code) : l'ami accepte, sa moitié est tirée sur sa ville
create or replace function public.relever_duel(p_code text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_duel public.duels;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and city_id is not null) then
    raise exception 'Choisis d''abord ta ville pour relever le défi !';
  end if;
  select * into v_duel from public.duels where code = upper(trim(p_code)) and kind = 'terter';
  if not found then
    raise exception 'Ce défi n''existe pas';
  end if;
  if v_duel.created_by = auth.uid()
     or exists (select 1 from public.duel_adversaires
                where duel_id = v_duel.id and user_id = auth.uid()) then
    return;
  end if;
  if v_duel.expires_at < now() then
    raise exception 'Ce défi est terminé : il fallait le relever dans les 7 jours';
  end if;
  perform public.ajouter_adversaire(v_duel.id, auth.uid());
  perform public.lier_amis(auth.uid(), v_duel.created_by);
end;
$$;

-- CREATE_DUEL(p_noel) : le défi national de la 0025, ou celui de Noël, avec
-- 3 mini-jeux au plus (ils durent 1 à 2 minutes chacun)
create or replace function public.create_duel(p_noel boolean default false)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_items  uuid[];
begin
  perform public.verifier_lanceur();

  -- 10 défis en faisant tourner les thèmes (les personnages de la guilde)
  with banque as (
    select id, game_type, coalesce(theme, game_type) as theme,
           row_number() over (partition by game_type = 'mini_jeu' order by random()) as rang
    from public.game_items
    where is_active and department_code is null
      and game_type in ('qcm', 'true_false', 'riddle', 'intruder', 'order_dates', 'carte', 'mini_jeu')
      and (case when p_noel then collection = 'noel' else collection is null end)
  ), tours as (
    select id, row_number() over (partition by theme order by random()) as tour
    from banque where game_type <> 'mini_jeu' or rang <= 3
  )
  select array_agg(id order by tour, random()) into v_items from tours;
  v_items := v_items[1:10];
  if coalesce(cardinality(v_items), 0) < 10 then
    raise exception 'Pas assez de défis pour l''instant';
  end if;
  return (public.nouveau_duel('duel', v_items)).code;
end;
$$;

-- ============================================================
-- 4. OÙ EN EST LA PARTIE (fonctions internes)
-- ============================================================
-- Les séries de questions d'un joueur, dans l'ordre où il les joue. hote est
-- le joueur dont c'est le terter (vide pour un défi national).
create or replace function public.manches_duel(p_duel uuid, p_user uuid)
returns table (ordre bigint, items uuid[], hote uuid, ville text, jusqu_a timestamptz)
language sql stable
set search_path = public
as $$
  with d as (
    select * from public.duels where id = p_duel
  )
  -- Défi national ou veillée : une seule série, la même pour tous
  select 0::bigint, d.item_ids, null::uuid, null::text, d.expires_at
  from d where d.kind <> 'terter'
  union all
  -- Le créateur, chez lui : tant qu'un ami peut encore venir ou jouer
  select 0, d.item_ids, d.created_by, c.name,
         greatest(d.expires_at, (select max(a.expires_at) from public.duel_adversaires a where a.duel_id = d.id))
  from d join public.cities c on c.id = d.city_id
  where d.kind = 'terter' and d.created_by = p_user
  union all
  -- Le créateur, chez chaque ami
  select row_number() over (order by a.created_at, a.user_id), a.item_ids, a.user_id, c.name, a.expires_at
  from d join public.duel_adversaires a on a.duel_id = d.id join public.cities c on c.id = a.city_id
  where d.created_by = p_user
  union all
  -- L'ami : d'abord chez le créateur, puis chez lui
  select 0, d.item_ids, d.created_by, c.name, a.expires_at
  from d join public.duel_adversaires a on a.duel_id = d.id join public.cities c on c.id = d.city_id
  where a.user_id = p_user
  union all
  select 1, a.item_ids, a.user_id, c.name, a.expires_at
  from d join public.duel_adversaires a on a.duel_id = d.id join public.cities c on c.id = a.city_id
  where a.user_id = p_user;
$$;

-- Les face-à-face d'un joueur sur un défi de terters, vus de son côté.
-- Une question restée sans réponse à la fin des 7 jours vaut zéro.
create or replace function public.faces_duel(p_duel uuid, p_user uuid)
returns table (
  adversaire uuid, pseudo text, ville text, ma_ville text, derby boolean, depuis timestamptz, expire boolean,
  moi_chez_moi integer, moi_dehors integer, lui_chez_lui integer, lui_dehors integer,
  moi_fini boolean, lui_fini boolean, verdict text, departage boolean
)
language sql stable
set search_path = public
as $$
  with f as (
    select a.created_at as depuis, a.expires_at as fin, a.expires_at < now() as expire,
           d.city_id = a.city_id as derby,
           case when d.created_by = p_user then a.user_id  else d.created_by end as adversaire,
           case when d.created_by = p_user then a.city_id  else d.city_id    end as sa_ville,
           case when d.created_by = p_user then d.city_id  else a.city_id    end as ma_ville,
           case when d.created_by = p_user then d.item_ids else a.item_ids   end as chez_moi,
           case when d.created_by = p_user then a.item_ids else d.item_ids   end as chez_lui
    from public.duels d join public.duel_adversaires a on a.duel_id = d.id
    where d.id = p_duel and p_user in (d.created_by, a.user_id)
  ), s as (
    select f.*, x.*,
           x.mc = cardinality(f.chez_moi || f.chez_lui) as moi_fini,
           x.lc = cardinality(f.chez_moi || f.chez_lui) as lui_fini
    from f cross join lateral (
      select
        coalesce(sum(c.points) filter (where c.user_id = p_user and c.item_id = any (f.chez_moi)), 0)::integer as mm,
        coalesce(sum(c.points) filter (where c.user_id = p_user and c.item_id = any (f.chez_lui)), 0)::integer as md,
        coalesce(sum(c.points) filter (where c.user_id = f.adversaire and c.item_id = any (f.chez_lui)), 0)::integer as ll,
        coalesce(sum(c.points) filter (where c.user_id = f.adversaire and c.item_id = any (f.chez_moi)), 0)::integer as ld,
        count(*) filter (where c.user_id = p_user) as mc,
        count(*) filter (where c.user_id = f.adversaire) as lc
      from public.duel_coups c
      where c.duel_id = p_duel and c.juste is not null
        and c.user_id in (p_user, f.adversaire) and c.item_id = any (f.chez_moi || f.chez_lui)
        and c.joue_le <= f.fin
    ) x
  )
  select s.adversaire, p.pseudo, v.name, w.name, s.derby, s.depuis, s.expire,
         s.mm, s.md, s.ll, s.ld, s.moi_fini, s.lui_fini,
         case when not s.expire and not (s.moi_fini and s.lui_fini) then 'attente'
              else case sign(s.mm + s.md - s.ll - s.ld) when 1 then 'victoire' when -1 then 'defaite'
              else case when s.derby then 'egalite'
                        when s.md > s.ld then 'victoire' when s.md < s.ld then 'defaite'
                        else 'egalite' end end end,
         (s.expire or (s.moi_fini and s.lui_fini))
           and not s.derby and s.mm + s.md = s.ll + s.ld and s.md <> s.ld
  from s
  join public.profiles p on p.id = s.adversaire
  join public.cities v on v.id = s.sa_ville
  join public.cities w on w.id = s.ma_ville
  order by s.depuis, s.adversaire;
$$;

-- ============================================================
-- 5. JOUER
-- ============================================================
-- GET_DUEL(p_code) : le défi vu par le joueur. items ne contient que ce qui
-- lui reste à jouer, sans réponse ni explication ; un QCM déjà raté une fois
-- revient avec ce choix (rate) et ceux que le joker a retirés (eliminees).
-- Les scores des autres restent cachés tant que le joueur n'a pas fini.
create or replace function public.get_duel(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user       uuid := auth.uid();
  v_duel       public.duels;
  v_terter     boolean;
  v_createur   text;
  v_ville_c    text;
  v_mon_jeu    public.duel_plays;
  v_participe  boolean;
  v_a_joue     boolean;
  v_expire     boolean;
  v_items      jsonb;
  v_joueurs    jsonb;
begin
  select * into v_duel from public.duels where code = upper(trim(p_code));
  if not found then
    return null;
  end if;
  v_terter := v_duel.kind = 'terter';
  select p.pseudo, c.name into v_createur, v_ville_c
    from public.profiles p left join public.cities c on c.id = coalesce(v_duel.city_id, p.city_id)
    where p.id = v_duel.created_by;

  select * into v_mon_jeu from public.duel_plays where duel_id = v_duel.id and user_id = v_user;
  v_participe := v_user is not null and (not v_terter or exists (
    select 1 from public.manches_duel(v_duel.id, v_user)));

  if v_participe and v_mon_jeu.user_id is null then
    select jsonb_agg(jsonb_build_object(
             'id', g.id,
             'game_type', g.game_type,
             'theme', g.theme,
             'payload', g.payload - 'answer' - 'answers' - 'correct_order' - 'intruder'
                                  - 'solution' - 'accepted_answers' - 'explanation',
             'hote', h.pseudo,
             'chez_moi', m.hote = v_user,
             'ville', m.ville,
             'rang', o.rang,
             'sur', cardinality(m.items),
             'rate', case when c.essais = 1 then (c.reponse->>'choice')::integer end,
             'eliminees', coalesce(to_jsonb(c.joker), '[]'::jsonb)
           ) order by m.ordre, o.rang)
      into v_items
      from public.manches_duel(v_duel.id, v_user) m
      cross join lateral unnest(m.items) with ordinality as o (id, rang)
      join public.game_items g on g.id = o.id
      left join public.profiles h on h.id = m.hote
      left join public.duel_coups c
        on c.duel_id = v_duel.id and c.user_id = v_user and c.item_id = g.id
      where m.jusqu_a > now() and c.juste is null;
  end if;

  v_a_joue := case when v_terter then v_participe and v_items is null else v_mon_jeu.user_id is not null end;
  v_expire := case when v_terter and v_participe
    then not exists (select 1 from public.manches_duel(v_duel.id, v_user) where jusqu_a > now())
    else v_duel.expires_at < now() end;

  select coalesce(jsonb_agg(
           jsonb_build_object(
             'pseudo', p.pseudo,
             'ville', c.name,
             'score', case when v_a_joue then dp.score end,
             'correct_count', case when v_a_joue then dp.correct_count end,
             'moi', dp.user_id = v_user,
             'createur', dp.user_id = v_duel.created_by
           )
           order by dp.score desc, dp.played_at), '[]'::jsonb)
    into v_joueurs
    from public.duel_plays dp
    join public.profiles p on p.id = dp.user_id
    left join public.cities c on c.id = p.city_id
    where dp.duel_id = v_duel.id;

  return jsonb_build_object(
    'code', v_duel.code,
    'genre', v_duel.kind,
    'createur', v_createur,
    'ville_createur', v_ville_c,
    'je_suis_createur', v_duel.created_by = v_user,
    'participe', v_participe,
    'expire_le', v_duel.expires_at,
    'expire', v_expire,
    'a_joue', v_a_joue,
    'mon_score', v_mon_jeu.score,
    'total', cardinality(v_duel.item_ids) * 10,
    'joues', (select count(*) from public.duel_coups
              where duel_id = v_duel.id and user_id = v_user and juste is not null),
    'joker_pris', exists (select 1 from public.duel_coups
                          where duel_id = v_duel.id and user_id = v_user and joker is not null),
    'items', v_items,
    'joueurs', v_joueurs,
    -- Défi de terters : le score du créateur chez lui, puis les face-à-face
    'chez_moi', case when v_terter and v_duel.created_by = v_user then (
      select coalesce(sum(points), 0) from public.duel_coups
      where duel_id = v_duel.id and user_id = v_user and item_id = any (v_duel.item_ids)) end,
    'faces', case when v_terter then (
      select coalesce(jsonb_agg(jsonb_build_object(
               'pseudo', f.pseudo, 'ville', f.ville, 'ma_ville', f.ma_ville, 'derby', f.derby, 'expire', f.expire,
               'verdict', f.verdict, 'departage', f.departage,
               'moi_fini', f.moi_fini, 'lui_fini', f.lui_fini,
               'moi', jsonb_build_object('chez_moi', f.moi_chez_moi, 'dehors', f.moi_dehors),
               'lui', case when f.moi_fini or f.expire then
                 jsonb_build_object('chez_lui', f.lui_chez_lui, 'dehors', f.lui_dehors) end
             ) order by f.depuis desc), '[]'::jsonb)
      from public.faces_duel(v_duel.id, v_user) f) end
  );
end;
$$;

-- REPONDRE_DUEL : enregistre une réponse et la corrige. Un QCM raté laisse un
-- second essai, à 5 points au lieu de 10. Renvoyer la même réponse (réseau
-- coupé, double appui) redonne le même résultat sans consommer d'essai.
create or replace function public.repondre_duel(p_code text, p_item_id uuid, p_answer jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user   uuid := auth.uid();
  v_duel   public.duels;
  v_item   public.game_items;
  v_coup   public.duel_coups;
  v_juste  boolean;
begin
  -- for update : deux envois en même temps passent l'un après l'autre
  perform 1 from public.profiles where id = v_user for update;
  if not found then
    raise exception 'Choisis d''abord ta ville pour jouer !';
  end if;
  select * into v_duel from public.duels where code = upper(trim(p_code));
  if not found then
    raise exception 'Ce défi n''existe pas';
  end if;
  select * into v_item from public.game_items where id = p_item_id;
  select * into v_coup from public.duel_coups
    where duel_id = v_duel.id and user_id = v_user and item_id = p_item_id;

  if v_coup.juste is null and (v_coup.reponse is null or v_coup.reponse <> p_answer) then
    if v_duel.kind <> 'terter' and exists (
      select 1 from public.duel_plays where duel_id = v_duel.id and user_id = v_user
    ) then
      raise exception 'Tu as déjà joué cette partie !';
    end if;
    if not exists (select 1 from public.manches_duel(v_duel.id, v_user) m where p_item_id = any (m.items)) then
      raise exception 'Cette question ne fait pas partie de ton défi';
    end if;
    if not exists (select 1 from public.manches_duel(v_duel.id, v_user) m
                   where p_item_id = any (m.items) and m.jusqu_a > now()) then
      raise exception 'Ce défi est terminé';
    end if;

    v_juste := coalesce(public.check_answer(v_item, coalesce(p_answer, '{}'::jsonb)), false);
    insert into public.duel_coups as c (duel_id, user_id, item_id, essais, reponse, juste, points)
    values (v_duel.id, v_user, p_item_id, 1, coalesce(p_answer, '{}'::jsonb),
            case when v_juste then true when v_item.game_type <> 'qcm' then false end,
            case when v_juste then 10 else 0 end)
    on conflict (duel_id, user_id, item_id) do update
      set essais  = c.essais + 1,
          reponse = excluded.reponse,
          juste   = case when v_juste or v_item.game_type <> 'qcm' or c.essais = 1 then v_juste end,
          points  = case when not v_juste then 0 when c.essais = 1 then 5 else 10 end,
          joue_le = now()
    returning * into v_coup;

    -- Défi national ou veillée : la dernière réponse inscrit le score au tableau
    if v_duel.kind <> 'terter' and v_coup.juste is not null then
      insert into public.duel_plays (duel_id, user_id, answers, score, correct_count)
      select v_duel.id, v_user,
             jsonb_agg(jsonb_build_object('item_id', item_id, 'answer', reponse, 'essai', essais)),
             sum(points), count(*) filter (where juste)
      from public.duel_coups
      where duel_id = v_duel.id and user_id = v_user and juste is not null
      having count(*) = cardinality(v_duel.item_ids);
      if found then
        perform public.lier_amis(v_user, v_duel.created_by);
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'fini', v_coup.juste is not null,
    'is_correct', coalesce(v_coup.juste, false),
    'points', v_coup.points,
    'explanation', case when v_coup.juste is not null then v_item.payload->>'explanation' end);
end;
$$;

-- JOKER_DUEL : retire deux mauvaises réponses d'un QCM (dont celle déjà ratée),
-- une fois par joueur et par défi. Redemandé sur la même question, il redonne
-- les deux mêmes : le rappeler n'aide pas à trouver.
create or replace function public.joker_duel(p_code text, p_item_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user    uuid := auth.uid();
  v_duel    uuid;
  v_item    public.game_items;
  v_coup    public.duel_coups;
  v_retire  integer[];
begin
  perform 1 from public.profiles where id = v_user for update;
  select id into v_duel from public.duels where code = upper(trim(p_code));
  select * into v_item from public.game_items where id = p_item_id and game_type = 'qcm';
  if v_item.id is null or not exists (
    select 1 from public.manches_duel(v_duel, v_user) m
    where p_item_id = any (m.items) and m.jusqu_a > now()
  ) then
    raise exception 'Joker indisponible pour cette question';
  end if;
  select * into v_coup from public.duel_coups
    where duel_id = v_duel and user_id = v_user and item_id = p_item_id;
  if v_coup.joker is not null then
    return to_jsonb(v_coup.joker);
  end if;
  if v_coup.juste is not null or exists (
    select 1 from public.duel_coups where duel_id = v_duel and user_id = v_user and joker is not null
  ) then
    raise exception 'Tu as déjà utilisé ton joker';
  end if;

  v_retire := array(
    select i from generate_series(0, jsonb_array_length(v_item.payload->'choices') - 1) i
    where i::text <> v_item.payload->>'answer'
    order by i::text = v_coup.reponse->>'choice' desc nulls last, random()
    limit 2);
  insert into public.duel_coups (duel_id, user_id, item_id, joker)
    values (v_duel, v_user, p_item_id, v_retire)
    on conflict (duel_id, user_id, item_id) do update set joker = excluded.joker;
  return to_jsonb(v_retire);
end;
$$;

-- ============================================================
-- 6. MES DÉFIS
-- Une ligne par défi national, une ligne par face-à-face. a_toi : il me reste
-- des questions à jouer maintenant.
-- ============================================================
create or replace function public.list_my_duels()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    return '[]'::jsonb;
  end if;
  return (
    with miens as (
      select d.*, pc.pseudo as createur
      from public.duels d join public.profiles pc on pc.id = d.created_by
      where d.created_by = v_user
         or exists (select 1 from public.duel_plays x where x.duel_id = d.id and x.user_id = v_user)
         or exists (select 1 from public.duel_adversaires x where x.duel_id = d.id and x.user_id = v_user)
         or exists (select 1 from public.duel_invites x where x.duel_id = d.id and x.user_id = v_user)
      order by d.created_at desc
      limit 20
    ), lignes as (
      -- Défis nationaux et veillées
      select d.created_at as cree, jsonb_build_object(
               'nb_joueurs', (select count(*) from public.duel_plays x where x.duel_id = d.id),
               'mon_score', mp.score,
               'meilleur_adverse', case when mp.user_id is not null then
                 (select max(x.score) from public.duel_plays x
                    where x.duel_id = d.id and x.user_id <> v_user) end,
               'expire', d.expires_at < now(),
               'a_toi', mp.user_id is null and d.expires_at > now()
             ) as etat, d.id
      from miens d
      left join public.duel_plays mp on mp.duel_id = d.id and mp.user_id = v_user
      where d.kind <> 'terter'
      union all
      -- Terters : un face-à-face par ligne
      select f.depuis, jsonb_build_object(
               'nb_joueurs', 2,
               'adversaire', f.pseudo,
               'ville_adversaire', f.ville,
               'mon_score', case when f.moi_fini or f.expire then f.moi_chez_moi + f.moi_dehors end,
               'meilleur_adverse', case when f.verdict <> 'attente' then f.lui_chez_lui + f.lui_dehors end,
               'verdict', f.verdict,
               'expire', f.expire,
               'a_toi', not f.moi_fini and not f.expire
             ), d.id
      from miens d cross join lateral public.faces_duel(d.id, v_user) f
      where d.kind = 'terter'
      union all
      -- Terters que personne n'a encore relevés
      select d.created_at, jsonb_build_object(
               'nb_joueurs', 1,
               'verdict', 'attente',
               'expire', d.expires_at < now(),
               'mon_score', case when m.finies = 5 then m.points end,
               'a_toi', d.expires_at > now() and m.finies < 5
             ), d.id
      from miens d cross join lateral (
        select count(*) as finies, coalesce(sum(c.points), 0) as points
        from public.duel_coups c
        where c.duel_id = d.id and c.user_id = v_user and c.juste is not null
      ) m
      where d.kind = 'terter' and not exists (select 1 from public.faces_duel(d.id, v_user))
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'code', d.code,
             'genre', d.kind,
             'createur', d.createur,
             'je_suis_createur', d.created_by = v_user,
             'cree_le', d.created_at,
             -- pseudos des amis à qui ce défi est adressé
             'adresse_a', (select jsonb_agg(pi.pseudo) from public.duel_invites di
                             join public.profiles pi on pi.id = di.user_id
                             where di.duel_id = d.id)
           ) || l.etat order by l.cree desc), '[]'::jsonb)
    from lignes l join miens d on d.id = l.id
  );
end;
$$;

-- ============================================================
-- 7. DROITS
-- ============================================================
drop function if exists public.play_duel(text, jsonb);
drop function if exists public.challenge_friend(uuid);

revoke execute on function
  public.tirer_terter(text, uuid[], uuid[]), public.nouveau_duel(text, uuid[], text),
  public.verifier_lanceur(), public.ajouter_adversaire(uuid, uuid),
  public.manches_duel(uuid, uuid), public.faces_duel(uuid, uuid),
  public.create_duel_terter(uuid), public.relever_duel(text), public.create_duel(boolean),
  public.get_duel(text), public.repondre_duel(text, uuid, jsonb), public.joker_duel(text, uuid),
  public.list_my_duels()
  from public, anon, authenticated;
grant execute on function
  public.create_duel_terter(uuid), public.relever_duel(text), public.create_duel(boolean),
  public.repondre_duel(text, uuid, jsonb), public.joker_duel(text, uuid), public.list_my_duels()
  to authenticated;
-- Un visiteur sans compte voit qui le défie
grant execute on function public.get_duel(text) to anon, authenticated;

commit;
