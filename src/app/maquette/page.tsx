import Image from "next/image";
import Link from "next/link";
import { Lettrine } from "@/components/Carte";

// MAQUETTE — piste « enluminure peinte » pour l'accueil.
// Moins d'interface de jeu, plus de manuscrit : une miniature peinte en
// ouverture, des drôleries dans les marges, des filets tracés à la main
// (léger tremblé SVG) au lieu des bordures noires et des ombres décalées.
// Page à part : l'accueil actuel (/) n'est pas touché.

export const metadata = { title: "Maquette — accueil enluminé" };

function Appel({
  href,
  pigment,
  children,
}: {
  href: string;
  pigment: "vermillon" | "outremer" | "vert-de-gris" | "ocre";
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={`mq-appel mq-${pigment}`}>
      <span className="relative">{children}</span>
    </Link>
  );
}

export default function Maquette() {
  return (
    <main className="mq-page mx-auto max-w-lg px-4 pt-4 pb-10">
      {/* Banderole peinte : fond tremblé et nuancé, texte net */}
      <header className="text-center">
        <h1 className="mq-banniere">
          <span>Le Tournoi des Villes de France</span>
        </h1>
      </header>

      {/* Miniature d'ouverture : la berge, cadre d'or tremblé */}
      <figure className="mq-miniature mt-4">
        <Image
          src="/drolleries/berge.webp"
          alt="Sur la berge, une grenouille danse, un lièvre sonne la trompette et un escargot en armure monte la garde."
          width={1400}
          height={423}
          priority
          className="w-full h-auto block"
        />
      </figure>

      <p className="mt-4 text-center text-xl leading-snug">
        Chaque jour, une Quête pour faire briller ta ville face à toute la France.
      </p>

      {/* La Conteuse dans son médaillon, comme sur l'accueil */}
      <section className="mq-texte mt-6 relative">
        {/* Médaillon : même filet d'or que les boutons */}
        <div className="mq-medaillon float-right ml-3 mb-1">
          <Image
            src="/personnages/conteuse-salue.webp"
            alt="La Conteuse, qui te salue"
            width={320}
            height={320}
            unoptimized
            className="w-24 h-24 rounded-full bg-parchemin-2"
          />
        </div>
        <p className="text-lg leading-relaxed">
          <Lettrine lettre="B" />
          ienvenue dans le grand tournoi&nbsp;! Je suis la Conteuse&nbsp;: chaque
          matin, j&apos;ouvre mon grand livre sur une nouvelle Quête. À toi de
          faire briller ton terter&nbsp;!
        </p>
        <div className="clear-both" />
      </section>

      {/* La grenouille ménestrelle danse au bout du filet */}
      <div className="flex items-end gap-2 mt-3 mb-9" aria-hidden="true">
        <Image
          src="/drolleries/grenouille.webp"
          alt=""
          width={280}
          height={420}
          className="mq-drolerie w-14 h-auto -rotate-6 shrink-0"
        />
        <div className="mq-filet flex-1 mb-4 mr-20" />
      </div>

      {/* Les appels : le lièvre sonne celui de la Quête du Jour */}
      <nav className="grid gap-4" aria-label="Que veux-tu faire ?">
        <div className="relative">
          <Image
            src="/drolleries/lievre.webp"
            alt=""
            width={309}
            height={420}
            className="mq-drolerie absolute -top-[4.25rem] -right-1 w-16 h-auto z-10 -scale-x-100"
          />
          <Appel href="/defi-du-jour" pigment="vermillon">
            La Quête du Jour
          </Appel>
        </div>
        <Appel href="/duel" pigment="outremer">
          Défier mes amis
        </Appel>
        <Appel href="/classement" pigment="ocre">
          Voir le classement
        </Appel>
        <Appel href="/essai" pigment="vert-de-gris">
          Essayer sans compte
        </Appel>
      </nav>

      <aside className="mq-glose mt-9">
        <p className="text-base leading-snug">
          Reviens chaque jour pour garder ta série et faire monter ta ville au
          classement.
        </p>
      </aside>
    </main>
  );
}
