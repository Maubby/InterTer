<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# InterTer : la fiche du projet

À lire avant le code : elle dit où chercher, sans relire toutes les migrations. `README.md` ne sert qu'à l'installation.

## Le jeu

Chaque joueur choisit sa commune, son **terter**, et marque des points pour elle dans un classement des villes de France. Public visé : 40 à 70 ans, sur téléphone. Gros boutons, peu de texte, mots simples, style de manuscrit enluminé.

| Mode | Écran | Règle |
|---|---|---|
| Quête du Jour | `/defi-du-jour` | 5 épreuves, les mêmes pour toute la France, une partie par jour. 10 points l'épreuve, 5 au second essai d'un QCM, le tout multiplié par 5 pour la ville. |
| Épreuves de ta ville | `/epreuves-locales` | 2 QCM par jour sur la commune et ses environs. 10 points pour la ville, 5 au second essai. |
| Défi entre amis | `/duel`, `/duel/CODE` | 5 questions sur le terter de chacun, les mêmes dix pour les deux joueurs. Le lien vaut 7 jours et sert à plusieurs amis, un face-à-face par ami. 0 point pour la ville. Le « Défi France » garde 10 épreuves nationales. `/veillee/CODE` ne sert plus qu'aux anciens liens de Noël. |
| Essai | `/essai` | Trois épreuves nationales tirées au hasard (QCM, devinette, intrus), sans compte et sans points. |

Le classement des villes se lit en liste (`/classement`) ou sur une carte de France (`/classement#carte`).

## Comment c'est fait

- Next.js 16 (App Router), React 19, Tailwind 4, Supabase. Pas de serveur à nous : les écrans sont en `"use client"` et appellent la base avec `getSupabaseBrowserClient()` (`src/lib/supabase.ts`).
- Les règles du jeu (tirage, correction, points) sont des fonctions SQL `security definer`, appelées par `supabase.rpc(…)`.
- Ce que le navigateur reçoit, un joueur peut le lire : une nouvelle fonction n'envoie ni la réponse ni l'explication avant d'avoir enregistré le coup. `sans_reponse(payload)` retire les deux.

**Le site de test est un export statique**, fait par `scripts/export-statique.mjs` sur une copie du code. Un écran n'y marche que si :

- il n'ajoute ni route dynamique (`[code]`) ni code serveur. Les valeurs passent par `?param=`, lues avec `useSearchParams` sous un `<Suspense>` ;
- il navigue avec `Link` de `next/link` ou `window.location.href = …`, jamais avec `useRouter` ;
- ses images sont dans un sous-dossier de `public/`, avec leur adresse écrite en entier entre guillemets (`"/carte/france.svg"`), jamais assemblée dans un gabarit `${…}`.

Si le script s'arrête sur « passage introuvable », un fichier qu'il réécrit a changé : l'adapter en même temps.

## Quelle migration fait foi

Une fonction réécrite reste dans plusieurs migrations, seule la dernière compte. Pour vérifier : `grep -lE "^create.* function public\.NOM\(" supabase/migrations/* | tail -1`.

| Fonctions en service | Migration |
|---|---|
| `list_friends`, `add_friend`, `remove_friend`, `search_players` | 0014 |
| `play_daily_challenge`, `joker_qcm` | 0016 |
| `rejoindre_invite` | 0021 |
| `check_answer` (corrige tous les formats) | 0024 |
| `compose_daily_challenge` (tire la Quête, lancée chaque nuit par pg_cron) | 0026 |
| `record_practice_answer`, `signaler_epreuve`, `zone_locale`, `generer_defis_locaux` | 0028 |
| `create_duel`, `create_duel_terter`, `relever_duel`, `get_duel`, `repondre_duel`, `joker_duel`, `list_my_duels`, `tirer_terter` | 0029 |
| `check_practice_item` (juste ou faux et l'explication, n'enregistre rien), `epreuves_locales`, `sans_reponse`, la vue `game_items_public` | 0032 |
| `tirage_essai` | 0033 |

La 0029 a supprimé `play_duel` et `challenge_friend`, qu'on trouve encore dans d'anciennes migrations.

## Les tables

- `cities` : 34 868 communes. `id` est le code INSEE ; population, latitude, longitude, département, région.
- `profiles` : un joueur, sa ville (`city_id`), sa série de jours (`streak`).
- `game_items` : la banque d'épreuves. `collection` vide veut dire nationale, sinon `noel` ou `locale` : tout tirage national filtre `collection is null`. Les écrans lisent la vue `game_items_public`, sans les réponses, les explications ni les épreuves de ville.
- `city_scores` : une ligne par ville qui a des points, cumulés depuis le début.
- `daily_challenges` et `daily_plays` (Quête) ; `duels`, `duel_plays`, `duel_invites` (défis), avec `duel_adversaires` (l'ami et ses 5 questions) et `duel_coups` (les réponses, une par une) ; `practice_plays` (épreuves de ville) ; `friendships` (amis).
- `faits_locaux` : 18 387 monuments et personnalités, importés de `supabase/seed/faits_locaux.csv`. `generer_defis_locaux(ville)` en tire des QCM la première fois qu'un joueur choisit une ville du coin.
- `badges` et `user_badges` existent, mais rien n'attribue encore de badge.

## Les formats d'épreuves

Contenu de `payload`, puis réponse attendue par `check_answer`. Au 24 décembre 2026, la banque compte 325 épreuves, Noël compris, dont 120 mini-jeux et 110 QCM.

- `qcm` : `question`, `choices`, `image` → `{choice: rang}`, à partir de 0
- `true_false` : `statement` → `{value: true}`
- `riddle` : `riddle`, `hints` → `{text}`
- `intruder` : `items` → `{intruder_index}`
- `order_dates` : `events` → `{order: […]}`
- `carte` : `question`, `cible`, `ville`, `tolerance_km` → `{lat, lon}`
- `mini_jeu` : `jeu`, `config` → `{ratio}`, juste à partir de 0,5. Les 5 jeux sont dans `public/mini-jeux/`.
- `emoji_riddle` : `emojis`, `choices` → `{city_id: rang}`, à partir de 0 (le rang dans `choices`, pas un code INSEE). Une seule épreuve en base.

## L'habillage

- `Bouton` (`primaire`, `succes`, `enigme`, `ocre`, `secondaire`), `Titre`, `Lettrine`, `Fioritures`, `Icons`. `Carte` est une page de parchemin, pas une carte de géographie.
- Une épreuve s'affiche avec `HoteEpreuve`, `Epreuve` et `useCorrection` (`src/components/Epreuves.tsx`), ou `useCorrectionDuel` dans un défi. Un personnage par thème : `src/lib/guilde.ts`.
- Couleurs et animations : `src/app/globals.css`. Titres en `font-cinzel`.
- Carte de France : `public/carte/france.svg` et `versCarte(lat, lon)` (`src/lib/projection.ts`), métropole seulement. Avec l'outre-mer : `placer` (`src/lib/territoires.ts`).
- Le modèle d'écran de jeu le plus court : `src/app/epreuves-locales/page.tsx`.

## Écrire une migration

- Numéro suivant, rejouable, `set search_path = public`.
- Par défaut, tout le monde peut lire une nouvelle table et appeler une nouvelle fonction. Sur la table : `enable row level security`. Sur la fonction : `revoke execute … from public, anon, authenticated`, puis `grant` seulement à qui l'appelle.
- Le jour se compte à l'heure de Paris : `(now() at time zone 'Europe/Paris')::date`. La Quête du Jour compte encore en UTC.

## Avant de rendre

- `npx tsc --noEmit` et `npm run lint`. Il n'y a pas de tests automatiques.
- Essayer à 375 px de large, puis sur ordinateur.
- Un worktree n'a ni `node_modules` ni `.env.local`. Ne jamais afficher les clés.
- Rien ne part sans accord : ni push, ni mise en ligne, ni migration sur la vraie base.
