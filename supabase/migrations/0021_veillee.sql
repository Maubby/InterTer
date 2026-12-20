-- ============================================================
-- INTERTER — La Veillée de Noël
-- Une partie de famille : un joueur lance une veillée (10 questions de
-- Noël), envoie le lien à toute la tablée, et chacun joue de son côté
-- sur son téléphone. Le tableau compare les joueurs ET les villes.
--
-- Une veillée est un duel d'un autre genre (duels.kind = 'veillee') :
-- get_duel et play_duel la servent comme un duel, sans table nouvelle.
--
-- Les invités n'ont pas besoin de compte : un prénom et une ville
-- suffisent (connexion anonyme Supabase + rejoindre_invite).
-- PRÉREQUIS : Supabase > Authentication > Sign In / Providers >
--             « Allow anonymous sign-ins » activé.
-- ============================================================

-- 1. Collections d'épreuves : un pack saisonnier (ici 'noel') garde le
--    thème de son personnage (cuisine, légendes, fêtes…) et se repère
--    par sa collection. Les épreuves d'une collection sont réservées à
--    leur événement : la Quête du Jour et les duels ne les tirent pas.
alter table public.game_items add column if not exists collection text;
create index if not exists game_items_collection_idx
  on public.game_items (collection) where is_active;

-- 2. Le genre de partie, et la date de fin propre à chaque genre
alter table public.duels add column if not exists kind text not null default 'duel';
alter table public.duels drop constraint if exists duels_kind_chk;
alter table public.duels add constraint duels_kind_chk check (kind in ('duel', 'veillee'));

-- ============================================================
-- REJOINDRE_INVITE(p_prenom, p_city_id) → pseudo retenu
-- Pour un invité connecté anonymement (ou un joueur sans profil) :
-- crée son profil avec son prénom et sa ville. Les pseudos sont
-- uniques ; s'il y a déjà une « Marie », l'invitée devient « Marie de
-- Lyon », puis « Marie de Lyon 2 »…
-- Un joueur qui a déjà un profil garde son pseudo ; on complète
-- seulement sa ville si elle manque.
-- ============================================================
create or replace function public.rejoindre_invite(p_prenom text, p_city_id text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user    uuid := auth.uid();
  v_prenom  text := regexp_replace(trim(coalesce(p_prenom, '')), '\s+', ' ', 'g');
  v_ville   text;
  v_pseudo  text;
  v_actuel  public.profiles;
  n         integer := 1;
begin
  if v_user is null then
    raise exception 'Connexion requise';
  end if;
  select name into v_ville from public.cities where id = p_city_id;
  if v_ville is null then
    raise exception 'Choisis ta ville dans la liste';
  end if;

  select * into v_actuel from public.profiles where id = v_user;
  if found then
    if v_actuel.city_id is null then
      update public.profiles set city_id = p_city_id where id = v_user;
    end if;
    return v_actuel.pseudo;
  end if;

  if char_length(v_prenom) < 2 or char_length(v_prenom) > 20 then
    raise exception 'Ton prénom doit faire entre 2 et 20 lettres';
  end if;
  -- « marie » devient « Marie » (le reste du prénom est gardé tel quel)
  v_prenom := upper(left(v_prenom, 1)) || substr(v_prenom, 2);

  v_pseudo := v_prenom;
  loop
    begin
      insert into public.profiles (id, pseudo, city_id) values (v_user, v_pseudo, p_city_id);
      return v_pseudo;
    exception when unique_violation then
      n := n + 1;
      v_pseudo := case when n = 2 then v_prenom || ' de ' || v_ville
                       else v_prenom || ' de ' || v_ville || ' ' || (n - 1) end;
      if n > 50 then
        raise exception 'Choisis un autre prénom';
      end if;
    end;
  end loop;
end;
$$;

-- ============================================================
-- CREATE_VEILLEE() → code de la veillée
-- 10 questions de la collection 'noel', en variant les personnages,
-- et ouverte jusqu'au 4 janvier (au moins 7 jours si lancée plus tard).
-- ============================================================
create or replace function public.create_veillee()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user   uuid := auth.uid();
  v_items  uuid[];
  v_code   text;
  v_alpha  text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_fin    timestamptz := greatest(timestamptz '2027-01-04 23:59:59+01', now() + interval '7 days');
begin
  if v_user is null then
    raise exception 'Connexion requise';
  end if;
  if not exists (select 1 from public.profiles where id = v_user and city_id is not null) then
    raise exception 'Choisis d''abord ta ville pour lancer une veillée !';
  end if;
  if (select count(*) from public.duels
        where created_by = v_user and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Tu as lancé beaucoup de parties aujourd''hui : reviens demain !';
  end if;

  -- 10 questions au hasard, en faisant tourner les thèmes (personnages)
  -- pour que la tablée voie défiler toute la guilde
  select array_agg(id order by rang, random()) into v_items from (
    select id, row_number() over (partition by coalesce(theme, game_type) order by random()) as rang
      from public.game_items
      where is_active and collection = 'noel'
        and game_type in ('qcm', 'true_false', 'riddle', 'intruder', 'order_dates', 'carte')
  ) t
  where rang <= 10;
  v_items := v_items[1:10];
  if coalesce(array_length(v_items, 1), 0) < 10 then
    raise exception 'Les questions de Noël ne sont pas encore prêtes';
  end if;

  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_alpha, 1 + floor(random() * length(v_alpha))::int, 1);
    end loop;
    begin
      insert into public.duels (code, created_by, item_ids, kind, expires_at)
      values (v_code, v_user, v_items, 'veillee', v_fin);
      exit;
    exception when unique_violation then
    end;
  end loop;

  return v_code;
end;
$$;

-- ============================================================
-- CREATE_DUEL : la même que la 0013, sans les épreuves de collection
-- (le pack de Noël reste à la veillée)
-- ============================================================
create or replace function public.create_duel()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user   uuid := auth.uid();
  v_items  uuid[];
  v_code   text;
  v_alpha  text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if v_user is null then
    raise exception 'Connexion requise';
  end if;
  if not exists (select 1 from public.profiles where id = v_user and city_id is not null) then
    raise exception 'Choisis d''abord ta ville pour lancer un duel !';
  end if;
  if (select count(*) from public.duels
        where created_by = v_user and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Tu as lancé beaucoup de duels aujourd''hui — reviens demain !';
  end if;

  select array_agg(id) into v_items from (
    select id from (
      select distinct on (coalesce(theme, game_type)) id
        from public.game_items
        where is_active and department_code is null and collection is null
          and game_type in ('qcm', 'true_false', 'riddle', 'intruder', 'order_dates')
        order by coalesce(theme, game_type), random()
    ) un_par_theme
    order by random()
    limit 5
  ) tirage;
  if coalesce(array_length(v_items, 1), 0) < 5 then
    select array_agg(id) into v_items from (
      select id from public.game_items
        where is_active and department_code is null and collection is null
          and game_type in ('qcm', 'true_false', 'riddle', 'intruder', 'order_dates')
        order by random()
        limit 5
    ) tirage;
  end if;
  if coalesce(array_length(v_items, 1), 0) < 5 then
    raise exception 'Pas assez de questions pour un duel';
  end if;

  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_alpha, 1 + floor(random() * length(v_alpha))::int, 1);
    end loop;
    begin
      insert into public.duels (code, created_by, item_ids) values (v_code, v_user, v_items);
      exit;
    exception when unique_violation then
    end;
  end loop;

  return v_code;
end;
$$;

-- ============================================================
-- GET_DUEL : la même que la 0013, plus le genre de partie
-- ('veillee' ou 'duel'), la ville de son créateur et le département
-- de chaque joueur (pour le tableau des villes).
-- ============================================================
create or replace function public.get_duel(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user     uuid := auth.uid();
  v_duel     public.duels;
  v_createur text;
  v_ville_c  text;
  v_mon_jeu  public.duel_plays;
  v_a_joue   boolean := false;
  v_items    jsonb;
  v_joueurs  jsonb;
begin
  select * into v_duel from public.duels where code = upper(trim(p_code));
  if not found then
    return null;
  end if;
  select p.pseudo, c.name into v_createur, v_ville_c
    from public.profiles p left join public.cities c on c.id = p.city_id
    where p.id = v_duel.created_by;

  if v_user is not null then
    select * into v_mon_jeu from public.duel_plays
      where duel_id = v_duel.id and user_id = v_user;
    v_a_joue := found;
  end if;

  if v_user is not null and not v_a_joue then
    select jsonb_agg(
             jsonb_build_object(
               'id', g.id,
               'game_type', g.game_type,
               'theme', g.theme,
               'payload', g.payload - 'answer' - 'answers' - 'correct_order'
                                    - 'intruder' - 'solution' - 'accepted_answers'
             )
             order by array_position(v_duel.item_ids, g.id))
      into v_items
      from public.game_items g
      where g.id = any (v_duel.item_ids);
  end if;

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
    'expire_le', v_duel.expires_at,
    'expire', v_duel.expires_at < now(),
    'a_joue', v_a_joue,
    'mon_score', v_mon_jeu.score,
    'total', coalesce(array_length(v_duel.item_ids, 1), 0) * 10,
    'items', v_items,
    'joueurs', v_joueurs
  );
end;
$$;

-- ============================================================
-- PLAY_DUEL : la même que la 0016, avec un message de fin qui vaut
-- pour les duels (7 jours) comme pour les veillées (jusqu'au 4 janvier)
-- ============================================================
create or replace function public.play_duel(p_code text, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user     uuid := auth.uid();
  v_duel     public.duels;
  v_item     public.game_items;
  v_answer   jsonb;
  v_nb       integer;
  v_score    integer := 0;
  v_correct  integer := 0;
begin
  if v_user is null then
    raise exception 'Connexion requise';
  end if;
  if not exists (select 1 from public.profiles where id = v_user) then
    raise exception 'Choisis d''abord ta ville pour jouer !';
  end if;

  select * into v_duel from public.duels where code = upper(trim(p_code));
  if not found then
    raise exception 'Cette partie n''existe pas';
  end if;
  if v_duel.expires_at < now() then
    raise exception 'Cette partie est terminée';
  end if;

  v_nb := array_length(v_duel.item_ids, 1);
  if jsonb_typeof(p_answers) is distinct from 'array'
     or jsonb_array_length(p_answers) <> v_nb then
    raise exception 'Format de réponses invalide';
  end if;

  for i in 0..v_nb - 1 loop
    v_answer := p_answers->i;
    select * into v_item from public.game_items
      where id = (v_answer->>'item_id')::uuid
        and id = any (v_duel.item_ids);
    if found and public.check_answer(v_item, coalesce(v_answer->'answer', '{}'::jsonb)) then
      v_correct := v_correct + 1;
      v_score := v_score + case when v_answer->>'essai' = '2' then 5 else 10 end;
    end if;
  end loop;

  begin
    insert into public.duel_plays (duel_id, user_id, answers, score, correct_count)
    values (v_duel.id, v_user, p_answers, v_score, v_correct);
  exception when unique_violation then
    raise exception 'Tu as déjà joué cette partie !';
  end;

  perform public.lier_amis(v_user, v_duel.created_by);

  return jsonb_build_object('score', v_score, 'correct_count', v_correct, 'total', v_nb * 10);
end;
$$;

-- ============================================================
-- COMPOSE_DAILY_CHALLENGE : sans les épreuves de collection (le pack de
-- Noël ne part pas dans la Quête du Jour). Quand toutes les épreuves ont
-- été servies, on ressert les plus anciennes au lieu de s'arrêter (la
-- Quête du Jour s'était arrêtée le 27 novembre 2026, banque épuisée).
-- ============================================================
create or replace function public.compose_daily_challenge()
returns public.daily_challenges
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_ids uuid[];
  v_challenge public.daily_challenges;
begin
  select * into v_challenge from public.daily_challenges
    where challenge_date = v_today;
  if found then
    return v_challenge;
  end if;

  with tirage as (
    select id from public.game_items
    where is_active = true and collection is null
    order by last_served_date nulls first, random()
    limit 5
  )
  select array_agg(id) into v_ids from tirage;

  if v_ids is null or array_length(v_ids, 1) < 5 then
    raise exception
      'Banque insuffisante : % épreuves actives seulement, il en faut 5',
      coalesce(array_length(v_ids, 1), 0);
  end if;

  update public.game_items
  set last_served_date = v_today
  where id = any (v_ids);

  insert into public.daily_challenges (challenge_date, game_type, item_ids, is_published)
  values (v_today, 'mixte', v_ids, true)
  returning * into v_challenge;

  return v_challenge;
end;
$$;

grant execute on function public.compose_daily_challenge() to postgres, service_role;
grant execute on function public.rejoindre_invite(text, text) to authenticated;
grant execute on function public.create_veillee() to authenticated;
grant execute on function public.create_duel() to authenticated;
grant execute on function public.get_duel(text) to anon, authenticated;
grant execute on function public.play_duel(text, jsonb) to authenticated;
