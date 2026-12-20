# Défis « mini-jeu » d'InterTer — consignes de rédaction

InterTer, « le Tournoi des Villes de France », est un jeu familial. Chaque joueur
défend sa ville, et les défis portent sur la France et ses régions : villes,
spécialités, légendes locales, histoire, traditions. Le public est familial, de
8 à 80 ans. Il faut des faits connus ou faciles à retenir, et jamais pointus
au point d'être injouables.

Chaque défi « mini-jeu » réutilise un jeu du catalogue GeoGaming. On n'en
réécrit que quelques constantes GG_ (voir la mécanique). Un défi se joue en 1 à
2 minutes, seul, sur son téléphone : il doit donc être plus court qu'une étape
GeoGaming.

## Thèmes (champ `theme`)

Il y a un personnage par thème :

- `quotidien` : objets et produits du quotidien nés en France, savoir-faire,
  marques et inventions locales (Laguiole, Opinel, porcelaine de Limoges…).
- `histoire` : l'histoire des villes, rois, batailles et personnages célèbres
  liés à une ville.
- `legendes` : légendes locales, créatures, saints et contes régionaux (Tarasque,
  Graoully, Mélusine, Bête du Gévaudan…).
- `armes` : blasons, devises de villes, châteaux forts, fortifications, chevaliers.
- `cuisine` : spécialités culinaires des villes et des régions, AOP, fromages, vins.
- `chroniques` : dates et événements marquants (fondations, inaugurations,
  records).
- `geographie` : villes, fleuves, montagnes, départements, régions, préfectures.
- `fetes` : fêtes locales, carnavals, danses, chansons, festivals.
- `nature` : faune, flore, parcs naturels, paysages.
- `sciences` : savants, inventions et découvertes liés à une ville.

## Ce qu'il faut produire

Un fichier JSON, un tableau d'objets :

```json
{
  "theme": "cuisine",
  "collection": null,
  "difficulty": 1,
  "payload": {
    "jeu": "<clé de la mécanique>",
    "question": "Une phrase courte affichée au-dessus du jeu (80 caractères au plus)",
    "explanation": "Une ou deux phrases montrées après le défi (200 caractères au plus)",
    "config": { "GG_TITLE": "…", "…": "…" }
  }
}
```

- `difficulty` vaut 1 (facile) ou 2 (moyen).
- `collection` vaut `null` pour la banque générale (Quête du Jour, duels) et
  `"noel"` pour les défis de Noël, réservés à la Veillée de Noël.
- `config` ne contient QUE les constantes listées pour la mécanique. Les valeurs
  respectent exactement le format et les longueurs maximales indiqués.
- Quantité : 2 défis par thème pour les 10 thèmes (20 défis, `collection: null`),
  plus 4 défis de Noël (`collection: "noel"`, thèmes au choix, sur les traditions
  de Noël des régions de France). Total : 24 défis.
- Varie les villes et les régions : toute la France métropolitaine, et un peu
  d'outre-mer. Pas plus de deux défis centrés sur Paris en tout.

## Exactitude (le plus important)

- Mets uniquement des faits dont tu es sûr. Dans le doute, choisis un autre
  sujet. Les dates, chiffres et attributions doivent être exacts.
- Pour une légende, présente-la comme une légende (« selon la légende… »).
- Pas d'image (laisse `image` à `""` quand le champ existe).
- Écris en français correct, avec les accents. Ne mets pas de guillemets droits
  `"` dans les textes : utilise « » ou des apostrophes typographiques ’.

## Rendu

Écris le fichier, puis vérifie-le avec node : il doit se lire avec `JSON.parse`,
contenir 24 entrées et respecter les longueurs maximales (écris un petit script
de vérification qui les contrôle). Réponds en 5 lignes au plus : le nombre de
défis et les sujets dont tu es le moins sûr. Ne touche à aucun autre fichier et
ne fais aucun commit.
