import { Suspense } from "react";
import Duel from "../../duel/[code]/Duel";

// Une veillée se joue comme un duel (même écran, réglé par get_duel.genre) ;
// seule l'adresse change, pour un lien plus parlant dans les messages.
export default function PageVeillee() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-lg px-4 py-8 text-center">Chargement de la veillée…</main>}>
      <Duel />
    </Suspense>
  );
}
