-- ============================================================
-- INTERTER — Quête du Jour mélangée : 2 mini-jeux au plus sur 5 épreuves
-- Les 100 mini-jeux de la 0024 n'ont jamais été servis : sans plafond, le
-- tirage (jamais servies d'abord) ne donnerait qu'eux pendant 20 jours.
-- Le reste est identique à la 0021. Rejouable.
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

  with banque as (
    select id, game_type, last_served_date,
           row_number() over (partition by game_type = 'mini_jeu'
                              order by last_served_date nulls first, random()) as rang
    from public.game_items
    where is_active = true and collection is null
  ), tirage as (
    select id from banque
    where game_type <> 'mini_jeu' or rang <= 2
    order by last_served_date nulls first, random()
    limit 5
  )
  select array_agg(id order by random()) into v_ids from tirage;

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
