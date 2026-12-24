-- ============================================================
-- INTERTER : l'essai sans compte change à chaque partie
--
-- 1. tirage_essai donne un QCM, une devinette et un intrus au hasard dans la
--    banque nationale. L'écran prenait toujours la première épreuve de chaque
--    format. La vue publique ne montre pas la collection : sans cette
--    fonction, la plupart des intrus tirés seraient des épreuves de Noël.
-- 2. Deux textes faux dans les épreuves : les remparts de Lille ne sont pas
--    classés à l'UNESCO (son beffroi l'est, depuis 2005), et l'Aveyron était
--    écrit « Aveygon ».
-- Rejouable.
-- ============================================================
begin;

-- Le contenu vient de la vue publique : ce qu'elle cache reste caché ici
create or replace function public.tirage_essai()
returns jsonb
language sql volatile
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(
           jsonb_build_object('id', v.id, 'game_type', v.game_type, 'theme', v.theme, 'payload', v.payload)
           order by f.rang), '[]'::jsonb)
  from unnest(array['qcm', 'riddle', 'intruder']) with ordinality as f(format, rang)
  cross join lateral (
    select g.id from public.game_items g
    where g.is_active and g.collection is null and g.department_code is null
      and g.game_type = f.format
    order by random()
    limit 1
  ) tirage
  join public.game_items_public v on v.id = tirage.id;
$$;

revoke execute on function public.tirage_essai() from public;
grant execute on function public.tirage_essai() to anon, authenticated;

update public.game_items
  set payload = jsonb_set(payload, '{hints,0}', to_jsonb('Mon beffroi est classé à l''UNESCO.'::text))
  where game_type = 'riddle' and payload->'hints'->>0 = 'Mes remparts sont classés à l''UNESCO.';

update public.game_items
  set payload = jsonb_set(payload, '{explanation}', to_jsonb(replace(payload->>'explanation', 'Aveygon', 'Aveyron')))
  where payload->>'explanation' like '%Aveygon%';

commit;
