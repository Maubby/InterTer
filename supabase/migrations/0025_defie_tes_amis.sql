-- ============================================================
-- INTERTER — « Défie tes amis » : le duel et la veillée ne font plus qu'un
-- Une liste de 10 défis partagée par un lien ; chacun la joue une seule
-- fois (clé primaire de duel_plays) et devient l'ami du créateur
-- (play_duel → lier_amis, inchangé). Option « Spécial Noël » : les défis
-- de la collection noel. create_veillee reste pour les anciens liens.
-- À passer APRÈS 0024 (qui redéfinit encore create_duel() sans argument).
-- ============================================================

drop function if exists public.create_duel();

create or replace function public.create_duel(p_noel boolean default false)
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
  v_types  text[] := array['qcm', 'true_false', 'riddle', 'intruder', 'order_dates', 'carte', 'mini_jeu'];
begin
  if v_user is null then
    raise exception 'Connexion requise';
  end if;
  if not exists (select 1 from public.profiles where id = v_user and city_id is not null) then
    raise exception 'Choisis d''abord ta ville pour défier tes amis !';
  end if;
  if (select count(*) from public.duels
        where created_by = v_user and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Tu as lancé beaucoup de défis aujourd''hui — reviens demain !';
  end if;

  -- 10 défis en faisant tourner les thèmes (les personnages de la guilde),
  -- dans la banque générale ou dans la collection de Noël
  select array_agg(id order by rang, random()) into v_items from (
    select id, row_number() over (partition by coalesce(theme, game_type) order by random()) as rang
      from public.game_items
      where is_active and department_code is null and game_type = any (v_types)
        and (case when p_noel then collection = 'noel' else collection is null end)
  ) t
  where rang <= 10;
  v_items := v_items[1:10];
  if coalesce(array_length(v_items, 1), 0) < 10 then
    raise exception 'Pas assez de défis pour l''instant';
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

revoke execute on function public.create_duel(boolean) from public, anon;
grant execute on function public.create_duel(boolean) to authenticated;
