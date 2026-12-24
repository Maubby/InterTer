-- ============================================================
-- INTERTER : l'explication n'arrive qu'après la réponse
--
-- Elle partait au navigateur avec la question, et la donnait souvent :
-- « Saint-Léonard-de-Noblat compte 4 366 habitants, devant… ».
-- 1. La vue publique ne la montre plus, et ne montre plus les épreuves de
--    ville : un joueur ne reçoit que les siennes, par epreuves_locales.
-- 2. check_practice_item la rend avec le verdict, quand il ne reste plus
--    d'essai au joueur.
-- Les défis font déjà ainsi depuis la 0029.
--
-- À passer APRÈS 0028, puis publier les écrans dans la foulée : entre les
-- deux, l'explication ne s'affiche plus. Rejouable.
-- ============================================================
begin;

-- Ce qu'un joueur peut voir d'une épreuve avant d'y répondre
create or replace function public.sans_reponse(p_payload jsonb)
returns jsonb
language sql immutable
as $$
  select p_payload - '{answer,answers,accepted_answers,correct_order,intruder,solution,explanation}'::text[];
$$;
grant execute on function public.sans_reponse(jsonb) to anon, authenticated;

drop view if exists public.game_items_public;
create view public.game_items_public as
  select id, game_type, theme, public.sans_reponse(payload) as payload, difficulty, department_code
  from public.game_items
  where is_active and collection is distinct from 'locale';

-- Lecture seule : la vue lit la table avec les droits de son propriétaire
revoke all on public.game_items_public from anon, authenticated;
grant select on public.game_items_public to anon, authenticated;

-- CHECK_PRACTICE_ITEM : p_dernier dit que le joueur n'a plus d'essai. Un QCM
-- raté au premier essai ne livre donc pas son explication.
drop function if exists public.check_practice_item(uuid, jsonb);
create or replace function public.check_practice_item(
  p_item_id uuid, p_answer jsonb, p_dernier boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item   public.game_items;
  v_juste  boolean;
begin
  select * into v_item from public.game_items where id = p_item_id and is_active;
  if not found then
    raise exception 'Item introuvable';
  end if;
  v_juste := coalesce(public.check_answer(v_item, coalesce(p_answer, '{}'::jsonb)), false);
  return jsonb_build_object(
    'is_correct', v_juste,
    'explanation', case when v_juste or p_dernier or v_item.game_type <> 'qcm'
                        then v_item.payload->>'explanation' end);
end;
$$;
grant execute on function public.check_practice_item(uuid, jsonb, boolean) to anon, authenticated;

-- EPREUVES_LOCALES : celle de la 0028, qui lisait la vue. Seul le contenu
-- change : il vient de la table, sans la réponse ni l'explication.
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
               'id', g.id, 'game_type', g.game_type, 'theme', g.theme, 'payload', public.sans_reponse(g.payload))
             order by t.ordre), '[]'::jsonb)
      from public.tirage_local(v_user.id, public.quota_local(v_user.is_supporter, v_jouees)) t
      join public.game_items g on g.id = t.item_id
      where not exists (
        select 1 from public.practice_plays pp
        where pp.user_id = v_user.id and pp.item_id = t.item_id
          and pp.played_date = (now() at time zone 'Europe/Paris')::date)
    ));
end;
$$;

commit;
