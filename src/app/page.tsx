"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { Bouton } from "@/components/Bouton";
import { Carte, Lettrine, Titre } from "@/components/Carte";
import { Epees, Etoile } from "@/components/Icons";

// La Veillée de Noël est mise en avant jusqu'au 4 janvier inclus
const FIN_VEILLEE = new Date("2027-01-05T00:00:00+01:00").getTime();

// Défi reçu d'un ami, pas encore relevé (list_my_duels)
type DefiRecu = { code: string; createur: string };

export default function Accueil() {
  const supabase = getSupabaseBrowserClient();
  const [defis, setDefis] = useState<DefiRecu[]>([]);
  // Affichée par défaut (page pré-rendue) ; masquée après les fêtes
  const [veillee, setVeillee] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setVeillee(Date.now() < FIN_VEILLEE), 0);
    return () => clearTimeout(t);
  }, []);

  // Les défis que les amis m'ont lancés et que je n'ai pas encore joués
  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.rpc("list_my_duels");
      const duels = (data ?? []) as {
        code: string;
        createur: string;
        je_suis_createur: boolean;
        expire: boolean;
        mon_score: number | null;
      }[];
      setDefis(duels.filter((d) => !d.je_suis_createur && !d.expire && d.mon_score === null));
    })();
  }, [supabase]);

  return (
    <main className="mx-auto max-w-lg px-4 pt-4 pb-10 space-y-6">
      {/* Bannière peinte, puis la miniature d'ouverture : la berge */}
      <header className="text-center space-y-4">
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

      {/* Pendant les fêtes : la Veillée de Noël, à jouer en famille */}
      {veillee && (
        <Carte className="space-y-3 text-center border-gueules">
          <p className="font-cinzel font-bold text-2xl text-gueules">La Veillée de Noël</p>
          <p className="text-lg">
            Toute la famille joue sur son téléphone, chacun défend sa ville&nbsp;:
            spécialités, légendes et traditions de Noël. Sans créer de compte.
          </p>
          <Bouton
            variante="primaire"
            pleineLargeur
            className="anim-respire"
            onClick={() => (window.location.href = "/veillee")}
          >
            <Etoile className="w-6 h-6" /> Lancer une veillée
          </Bouton>
        </Carte>
      )}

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

      {/* Un ami m'a défié : à relever en premier */}
      {defis.map((d) => (
        <Carte key={d.code} className="flex items-center gap-3 border-gueules anim-reverence">
          <Epees className="w-9 h-9 shrink-0 text-gueules" />
          <p className="flex-1 text-lg font-bold">{d.createur} te défie&nbsp;!</p>
          <Bouton
            variante="primaire"
            className="!min-h-[48px] !px-4 shrink-0"
            onClick={() => (window.location.href = `/duel/${d.code}`)}
          >
            Relever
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
      <nav className="grid gap-4" aria-label="Que veux-tu faire ?">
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
        <Bouton variante="enigme" pleineLargeur onClick={() => (window.location.href = "/duel")}>
          Défier mes amis
        </Bouton>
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
    </main>
  );
}
