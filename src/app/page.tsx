"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { Bouton } from "@/components/Bouton";
import { Carte, Lettrine, Titre } from "@/components/Carte";
import { Chevalier } from "@/components/Chevalier";
import { Epees } from "@/components/Icons";

// Un défi où c'est à moi de jouer (list_my_duels). Un même lien peut opposer son
// créateur à plusieurs amis : une ligne par rival.
type DefiOuvert = {
  code: string;
  createur: string;
  je_suis_createur: boolean;
  adversaire?: string;
  a_toi: boolean;
};

// Ce que dit l'accueil, pour toutes les lignes d'un même lien
function appel(lignes: DefiOuvert[]): string {
  const { createur, je_suis_createur, adversaire } = lignes[0];
  if (!je_suis_createur) return `${createur} te défie\u00a0!`;
  if (lignes.length > 1) return `${lignes.length} rivaux t'attendent\u00a0!`;
  return adversaire ? `À toi de jouer contre ${adversaire}\u00a0!` : "Ton défi t'attend\u00a0!";
}

export default function Accueil() {
  const supabase = getSupabaseBrowserClient();
  const [defis, setDefis] = useState<DefiOuvert[][]>([]);

  // Les défis où c'est à moi de jouer, un paquet par lien
  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.rpc("list_my_duels");
      const parLien = new Map<string, DefiOuvert[]>();
      for (const d of (data ?? []) as DefiOuvert[]) {
        if (d.a_toi) parLien.set(d.code, [...(parLien.get(d.code) ?? []), d]);
      }
      setDefis([...parLien.values()]);
    })();
  }, [supabase]);

  return (
    <main className="mx-auto max-w-lg px-4 pt-4 pb-10 space-y-6">
      {/* Bannière peinte, puis la miniature d'ouverture : la berge */}
      <header className="relative text-center space-y-4">
        <Chevalier nom="trompette-a-la-poule" place="marge" className="right-full mr-6 top-20" />
        <Chevalier nom="duel-contre-une-oie" place="marge" className="left-full ml-6 top-20 -scale-x-100" />
        <Titre>Le Tournoi des Villes de France</Titre>
        <figure className="mq-miniature">
          <Image
            src="/drolleries/berge.webp"
            alt="Sur la berge, une grenouille danse, un lièvre sonne la trompette et un escargot en armure monte la garde."
            width={1400}
            height={423}
            priority
            className="w-full h-auto block"
          />
        </figure>
        <p className="text-xl leading-snug">
          Chaque jour, une Quête pour faire briller ta ville face à toute la France.
        </p>
      </header>

      {/* La Conteuse dans son médaillon : c'est elle qui ouvre le grand livre */}
      <section>
        <div className="mq-medaillon float-right ml-3 mb-1">
          <Image
            src="/personnages/conteuse-salue.webp"
            alt="La Conteuse, qui te salue"
            width={320}
            height={320}
            unoptimized
            className="w-24 h-24 rounded-full bg-parchemin-2 anim-reverence"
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

      {/* C'est à moi de jouer : avant tout le reste */}
      {defis.map((lignes) => (
        <Carte key={lignes[0].code} className="flex items-center gap-3 border-gueules anim-reverence">
          <Epees className="w-9 h-9 shrink-0 text-gueules" />
          <p className="flex-1 text-lg font-bold">{appel(lignes)}</p>
          <Bouton
            variante="primaire"
            className="!min-h-[48px] !px-4 shrink-0"
            onClick={() => (window.location.href = `/duel/${lignes[0].code}`)}
          >
            {lignes[0].je_suis_createur ? "Jouer" : "Relever"}
          </Bouton>
        </Carte>
      ))}

      {/* La grenouille ménestrelle danse au bout du filet */}
      <div className="flex items-end gap-2 !mt-3 !mb-9" aria-hidden="true">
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
      <nav className="relative grid gap-4" aria-label="Que veux-tu faire ?">
        <Chevalier nom="pousse-le-mur" place="marge" className="right-full bottom-0" />
        <Chevalier nom="charge-au-poireau" place="marge" className="left-full ml-6 bottom-0 -scale-x-100" />
        <div className="relative">
          <Image
            src="/drolleries/lievre.webp"
            alt=""
            width={309}
            height={420}
            className="mq-drolerie absolute -top-[4.25rem] -right-1 w-16 h-auto z-10 -scale-x-100"
          />
          <Bouton variante="primaire" pleineLargeur onClick={() => (window.location.href = "/defi-du-jour")}>
            La Quête du Jour
          </Bouton>
        </div>
        <Bouton variante="succes" pleineLargeur onClick={() => (window.location.href = "/epreuves-locales")}>
          Les épreuves de ta ville
        </Bouton>
        {/* Un adversaire se cache derrière le bouton du défi */}
        <div className="relative mt-6">
          <Chevalier nom="guette-par-dessus" className="absolute left-5 -top-[2.1rem] w-20 h-auto z-10" />
          <Bouton variante="enigme" pleineLargeur onClick={() => (window.location.href = "/duel")}>
            Défie tes amis
          </Bouton>
        </div>
        <Bouton variante="ocre" pleineLargeur onClick={() => (window.location.href = "/classement")}>
          Voir le classement
        </Bouton>
        <Bouton variante="succes" pleineLargeur onClick={() => (window.location.href = "/essai")}>
          Essayer sans compte
        </Bouton>
      </nav>

      <aside className="mq-glose !mt-9">
        <p className="text-base leading-snug">
          Reviens chaque jour pour garder ta série et faire monter ta ville au
          classement.
        </p>
      </aside>

      <Chevalier nom="duo-qui-chante" place="pied" />
    </main>
  );
}
