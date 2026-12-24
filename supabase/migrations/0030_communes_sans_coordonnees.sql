-- ============================================================
-- INTERTER : cinq communes sans latitude ni longitude
-- Le fichier d'import de l'INSEE ne donne pas la position de ces communes
-- nouvelles. Sans elle, leur terter n'a pas de repère sur la carte de France
-- (/classement#carte), même quand il a des points.
-- Position du bourg principal, à 1 ou 2 km près, ce qui suffit pour la carte.
-- Ne touche que les lignes encore vides : rejouable.
-- PROPOSÉE, pas encore appliquée sur Supabase.
-- ============================================================

update public.cities c
set latitude = p.lat, longitude = p.lon
from (values
  ('12218', 44.60,  2.40),   -- Conques-en-Rouergue (Aveyron)
  ('14581', 49.10, -0.71),   -- Aurseulles (Calvados)
  ('15171', 45.13,  2.98),   -- Neussargues en Pinatelle (Cantal)
  ('49126', 47.34, -1.27),   -- Orée d'Anjou (Maine-et-Loire)
  ('69114', 45.96,  4.65)    -- Porte des Pierres Dorées (Rhône)
) as p(id, lat, lon)
where c.id = p.id
  and (c.latitude is null or c.longitude is null);
