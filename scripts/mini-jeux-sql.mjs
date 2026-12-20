// Génère supabase/migrations/0024_mini_jeux.sql depuis supabase/seed/mini_jeux/*.json
// et les fonctions existantes (0017 pour check_answer, 0021 pour les tirages).
// Usage : node scripts/mini-jeux-sql.mjs
import fs from "node:fs";

const lire = (f) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const fonction = (sql, nom) => {
  const m = sql.match(new RegExp(`create or replace function public\\.${nom}\\([\\s\\S]*?\\n\\$\\$;\\n`));
  if (!m) throw new Error(`fonction ${nom} introuvable`);
  return m[0];
};
const remplacer = (texte, avant, apres) => {
  if (texte.split(avant).length < 2) throw new Error(`motif introuvable : ${avant.slice(0, 60)}`);
  return texte.split(avant).join(apres);
};

const TYPES = "('qcm', 'true_false', 'riddle', 'intruder', 'order_dates'";
let check = fonction(lire("supabase/migrations/0017_carte.sql"), "check_answer");
check = remplacer(check, "\n  else\n    return false;\n  end if;\nend;",
`
  -- shortcut: le mini-jeu tourne sur le téléphone, qui annonce lui-même sa part
  -- des points (ratio) ; un joueur malin peut tricher. À revoir si les mini-jeux
  -- pèsent lourd dans le classement des villes.
  elsif item.game_type = 'mini_jeu' then
    return jsonb_typeof(answer->'ratio') = 'number' and (answer->>'ratio')::numeric >= 0.5;

  else
    return false;
  end if;
end;`);

const veillee = lire("supabase/migrations/0021_veillee.sql");
const createVeillee = remplacer(fonction(veillee, "create_veillee"), TYPES + ", 'carte')", TYPES + ", 'carte', 'mini_jeu')");
const createDuel = remplacer(fonction(veillee, "create_duel"), TYPES + ")", TYPES + ", 'mini_jeu')");

// Réglages communs : le Motus sans l'emblème de GeoGaming City
const DEFAUTS = { "mot-mystere": { GG_AVATAR: null } };
const JEUX = ["qui-suis-je", "duel-chiffres", "tri", "tranche", "mot-mystere"];
const q = (v) => "$j$" + JSON.stringify(v) + "$j$::jsonb";
let inserts = "";
let total = 0;
for (const jeu of JEUX) {
  const defis = JSON.parse(lire(`supabase/seed/mini_jeux/${jeu}.json`));
  for (const d of defis) {
    if (d.payload.jeu !== jeu) throw new Error(`${jeu} : payload.jeu = ${d.payload.jeu}`);
    const payload = { ...d.payload, config: { ...DEFAUTS[jeu], ...d.payload.config } };
    const coll = d.collection ? `'${d.collection}'` : "null";
    inserts += `insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'mini_jeu', '${d.theme}', ${coll}, ${d.difficulty ?? 1}, ${q(payload)}
where not exists (select 1 from public.game_items where game_type = 'mini_jeu' and payload->'config' = ${q(payload.config)});

`;
    total++;
  }
}

fs.writeFileSync("supabase/migrations/0024_mini_jeux.sql", `-- ============================================================
-- INTERTER — Les mini-jeux du catalogue GeoGaming (${total} défis)
-- Nouveau format « mini_jeu » : un jeu HTML du catalogue GeoGaming
-- (public/mini-jeux/<jeu>.html) joué avec les réglages GG_ du défi
-- (payload.config). Le jeu annonce sa part des points ; juste à partir
-- de la moitié. Mécaniques : ${JEUX.join(", ")}.
-- Généré par scripts/mini-jeux-sql.mjs depuis supabase/seed/mini_jeux/.
-- Rejouable.
-- ============================================================

alter table public.game_items drop constraint if exists game_items_game_type_check;
alter table public.game_items add constraint game_items_game_type_check check (game_type in
  ('qcm','true_false','riddle','emoji_riddle','intruder','order_dates','carte','mini_jeu'));

${check}
-- Les tirages de la veillée et des duels prennent aussi les mini-jeux
${createVeillee}
${createDuel}
${inserts}`);
console.log(`0024_mini_jeux.sql : ${total} défis`);
