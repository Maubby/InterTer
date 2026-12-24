-- ============================================================
-- INTERTER : la vue publique des épreuves, complète et sans fuite
-- La Quête du Jour lit la colonne theme (le personnage qui présente
-- l'épreuve), mais aucune migration ne l'ajoutait à la vue : une base
-- recréée depuis ce dossier ne pouvait pas lancer la Quête. La vue
-- laissait aussi lire accepted_answers, donc la réponse de certaines
-- devinettes.
-- On supprime puis on recrée : « create or replace view » refuse de
-- changer l'ordre des colonnes, qui peut différer en production.
-- Déjà appliquée sur Supabase le 24 décembre 2026. Rejouable.
-- ============================================================
begin;

drop view if exists public.game_items_public;

create view public.game_items_public as
  select id, game_type, theme,
         payload - 'answer' - 'answers' - 'accepted_answers'
                 - 'correct_order' - 'intruder' - 'solution' as payload,
         difficulty, department_code
  from public.game_items
  where is_active = true;

-- Lecture seule : la vue lit la table avec les droits de son propriétaire
revoke all on public.game_items_public from anon, authenticated;
grant select on public.game_items_public to anon, authenticated;

commit;
