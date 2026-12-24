// Les chevaliers loufoques des marges (public/drolleries/chevaliers) : de purs
// décors, muets pour les lecteurs d'écran et transparents au doigt.
// Les adresses sont écrites en entier : l'export statique les réécrit une à une.

import Image from "next/image";

const CHEVALIERS = {
  "amoureux-du-tonneau": { src: "/drolleries/chevaliers/amoureux-du-tonneau.webp", width: 349, height: 360 },
  "ane-epuise": { src: "/drolleries/chevaliers/ane-epuise.webp", width: 324, height: 360 },
  "bain-au-canard": { src: "/drolleries/chevaliers/bain-au-canard.webp", width: 231, height: 360 },
  "boueux-et-digne": { src: "/drolleries/chevaliers/boueux-et-digne.webp", width: 275, height: 360 },
  "carte-a-l-envers": { src: "/drolleries/chevaliers/carte-a-l-envers.webp", width: 263, height: 360 },
  "charge-au-poireau": { src: "/drolleries/chevaliers/charge-au-poireau.webp", width: 400, height: 354 },
  "cheval-a-l-envers": { src: "/drolleries/chevaliers/cheval-a-l-envers.webp", width: 383, height: 360 },
  "duel-contre-une-oie": { src: "/drolleries/chevaliers/duel-contre-une-oie.webp", width: 341, height: 360 },
  "duo-qui-chante": { src: "/drolleries/chevaliers/duo-qui-chante.webp", width: 377, height: 360 },
  "endormi-dans-la-soupe": { src: "/drolleries/chevaliers/endormi-dans-la-soupe.webp", width: 360, height: 360 },
  "guette-par-dessus": { src: "/drolleries/chevaliers/guette-par-dessus.webp", width: 374, height: 172 },
  "ivre-epee-molle": { src: "/drolleries/chevaliers/ivre-epee-molle.webp", width: 271, height: 360 },
  "marmite-sur-la-tete": { src: "/drolleries/chevaliers/marmite-sur-la-tete.webp", width: 302, height: 360 },
  "nid-sur-le-casque": { src: "/drolleries/chevaliers/nid-sur-le-casque.webp", width: 202, height: 360 },
  "peur-de-la-souris": { src: "/drolleries/chevaliers/peur-de-la-souris.webp", width: 224, height: 360 },
  "poule-sur-armure": { src: "/drolleries/chevaliers/poule-sur-armure.webp", width: 236, height: 360 },
  "pousse-le-mur": { src: "/drolleries/chevaliers/pousse-le-mur.webp", width: 362, height: 360 },
  "tonneau-tete-en-bas": { src: "/drolleries/chevaliers/tonneau-tete-en-bas.webp", width: 281, height: 360 },
  "trompette-a-la-poule": { src: "/drolleries/chevaliers/trompette-a-la-poule.webp", width: 400, height: 336 },
  "vautre-avec-chat": { src: "/drolleries/chevaliers/vautre-avec-chat.webp", width: 400, height: 171 },
} as const;

export type NomChevalier = keyof typeof CHEVALIERS;

// place « pied » : planté sous la carte, au milieu de la page.
// place « marge » : dans la marge, sur ordinateur seulement ; un téléphone ne
// télécharge pas l'image. Le parent doit être en position relative.
const PLACES = {
  libre: "",
  pied: "mx-auto h-44 w-auto",
  marge: "absolute hidden lg:block w-44 h-auto",
};

export function Chevalier({
  nom,
  place = "libre",
  className = "",
}: {
  nom: NomChevalier;
  place?: keyof typeof PLACES;
  className?: string;
}) {
  return (
    <Image
      {...CHEVALIERS[nom]}
      alt=""
      aria-hidden="true"
      unoptimized
      className={`mq-chevalier ${PLACES[place]} ${className}`}
    />
  );
}
