"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { MonEcu } from "@/components/Icons";

// En-tête commun : logo + navigation + état de connexion.
// Le joueur connecté a un bouton à son nom, qui ouvre son profil (la déconnexion
// est en bas de cette page) ; un visiteur a le bouton Connexion.
export default function Header() {
  const supabase = getSupabaseBrowserClient();
  const [pseudo, setPseudo] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);
  const [admin, setAdmin] = useState(false);

  // Qui est connecté ? (écoute aussi les changements de session)
  useEffect(() => {
    async function verifier() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data: profil } = await supabase
          .from("profiles")
          .select("pseudo, is_admin")
          .eq("id", user.id)
          .single();
        setPseudo(profil?.pseudo ?? "Joueur");
        setAdmin(profil?.is_admin === true);
      } else {
        setPseudo(null);
        setAdmin(false);
      }
      setChargement(false);
    }
    verifier();
    // Réagit aux connexions/déconnexions
    const { data: listener } = supabase.auth.onAuthStateChange(verifier);
    return () => listener.subscription.unsubscribe();
  }, []);

  return (
    <header className="bg-parchemin relative z-40">
      {/* Filtres « trait de plume » : la frise, les bannières et les drôleries semblent tracées à la main */}
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <filter id="mq-tremble">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="3.5" />
        </filter>
        <filter id="plume">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="3" />
          <feDisplacementMap in="SourceGraphic" scale="3" />
        </filter>
      </svg>
      {/* Frise enluminée sous l'en-tête, comme la bordure du logo */}
      <div aria-hidden="true" className="frise-enluminee absolute left-0 right-0 top-full">
        <svg viewBox="0 0 40 40" className="absolute left-1/2 top-1/2 w-13 h-13 -translate-x-1/2 -translate-y-1/2">
          <path d="M20 1 39 20 20 39 1 20Z" fill="#1d4e89" stroke="#2b2118" strokeWidth="1.5" />
          <path d="M20 6 34 20 20 34 6 20Z" fill="none" stroke="#e8b33d" strokeWidth="1.5" />
          {[0, 90, 180, 270].map((a) => (
            <circle key={a} cx="20" cy="14.5" r="4.2" transform={`rotate(${a} 20 20)`} fill="#c8102e" stroke="#e8b33d" strokeWidth="1" />
          ))}
          <circle cx="20" cy="20" r="3.2" fill="#e8b33d" stroke="#2b2118" strokeWidth="0.8" />
        </svg>
      </div>
      {/* Téléphone : logo et compte sur une ligne, menu en dessous sur toute la
          largeur. À partir de md : tout sur une ligne. */}
      <div className="mx-auto max-w-5xl px-4 py-2 flex flex-wrap md:flex-nowrap items-center gap-x-2 md:gap-x-4 gap-y-1 font-bold font-cinzel text-base">
        <Link href="/" aria-label="Interter — retour à l'accueil" className="shrink-0">
          <Image
            src="/logo/logo-officiel.webp"
            alt="Interter — le Tournoi des Villes de France"
            width={1672}
            height={941}
            className="h-28 md:h-[200px] w-auto drop-shadow"
            priority
          />
        </Link>
        <nav className="order-last md:order-none w-full md:w-auto md:ml-auto flex items-center justify-around md:justify-end gap-1 md:gap-4 text-[15px] md:text-base whitespace-nowrap">
          <Link href="/defi-du-jour" className="px-1.5 py-2 hover:text-gueules transition-colors">
            Quête du Jour
          </Link>
          {/* Connecté : les défis entre amis ; visiteur : l'essai sans compte */}
          {pseudo ? (
            <Link href="/duel" className="px-1.5 py-2 hover:text-gueules transition-colors">
              Défis
            </Link>
          ) : (
            <Link href="/essai" className="px-1.5 py-2 hover:text-gueules transition-colors">
              Essai
            </Link>
          )}
          {admin && (
            <Link href="/atelier" className="px-1.5 py-2 text-gueules hover:underline">
              Atelier
            </Link>
          )}
        </nav>

        {/* État de connexion */}
        {!chargement && pseudo && (
          <Link
            href="/mon-profil"
            className="ml-auto md:ml-0 min-w-0 max-w-[calc(100%-13rem)] md:max-w-64 flex items-center gap-1.5 text-[15px] md:text-base bg-parchemin-2 px-2 md:px-3 py-1.5 rounded-lg border-2 border-sable shadow-enchere active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-transform"
          >
            <MonEcu taille={22} className="shrink-0 max-[359px]:hidden" />
            <span className="sr-only">Mon profil :</span>
            <span className="truncate">{pseudo}</span>
          </Link>
        )}
        {!chargement && !pseudo && (
          <Link
            href="/connexion"
            className="ml-auto md:ml-0 bg-gueules text-white px-3 py-1.5 rounded-lg border-2 border-sable shadow-enchere active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-transform"
          >
            Connexion
          </Link>
        )}
      </div>
    </header>
  );
}
