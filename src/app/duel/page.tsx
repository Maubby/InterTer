"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { memoriserRetour } from "@/lib/duel";
import { Bouton } from "@/components/Bouton";
import { Carte, Lettrine, Titre } from "@/components/Carte";
import { Separateur } from "@/components/Fioritures";
import { Epees } from "@/components/Icons";
import { MesAmis } from "@/components/MesAmis";

// Une ligne de « Mes défis » (list_my_duels) : un défi national, ou un
// face-à-face terter contre terter
type DuelResume = {
  code: string;
  genre: "terter" | "duel" | "veillee";
  createur: string;
  je_suis_createur: boolean;
  cree_le: string;
  expire: boolean;
  nb_joueurs: number;
  mon_score: number | null;
  meilleur_adverse: number | null;
  adresse_a: string[] | null;
  a_toi: boolean;
  adversaire?: string;
  ville_adversaire?: string;
  verdict?: "victoire" | "defaite" | "egalite" | "attente";
};

// Le contenu de Noël est proposé jusqu'au 4 janvier inclus
const FIN_NOEL = new Date("2027-01-05T00:00:00+01:00").getTime();

// Où en est le défi, du point de vue du joueur
function etat(d: DuelResume): { texte: string; couleur: string } {
  if (d.a_toi) return { texte: "À toi de jouer", couleur: "bg-or text-sable" };
  const verdict =
    d.verdict ??
    (d.mon_score === null || d.meilleur_adverse === null
      ? "attente"
      : d.mon_score > d.meilleur_adverse
        ? "victoire"
        : d.mon_score < d.meilleur_adverse
          ? "defaite"
          : "egalite");
  if (verdict === "victoire") return { texte: "Victoire", couleur: "bg-sinople text-white" };
  if (verdict === "defaite") return { texte: "Défaite", couleur: "bg-gueules text-white" };
  if (verdict === "egalite") return { texte: "Égalité", couleur: "bg-azur text-white" };
  return { texte: d.expire ? "Terminé" : "En attente", couleur: "bg-parchemin-2 text-sable" };
}

// Le nom du défi, et la ligne du dessous
function resume(d: DuelResume): { titre: string; detail: string } {
  if (d.adversaire) {
    return {
      titre: `Contre ${d.adversaire}`,
      detail:
        d.meilleur_adverse !== null
          ? `${d.ville_adversaire} · ${d.mon_score} à ${d.meilleur_adverse}`
          : (d.ville_adversaire ?? ""),
    };
  }
  const titre = !d.je_suis_createur
    ? `Défi de ${d.createur}`
    : d.adresse_a?.length
      ? `Défi à ${d.adresse_a.join(", ")}`
      : d.genre === "terter"
        ? "Mon terter attend un rival"
        : "Mon Défi France";
  const joueurs = `${d.nb_joueurs} joueur${d.nb_joueurs > 1 ? "s" : ""}`;
  const score = d.mon_score !== null ? `ton score : ${d.mon_score}` : "";
  return { titre, detail: (d.genre === "terter" ? [score] : [joueurs, score]).filter(Boolean).join(" · ") };
}

export default function PageDuels() {
  const supabase = getSupabaseBrowserClient();
  const [phase, setPhase] = useState<"chargement" | "connecte-toi" | "sans-ville" | "pret">("chargement");
  const [duels, setDuels] = useState<DuelResume[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      // Un vrai compte : ceux qui relèvent tes défis deviennent tes amis
      if (!user || user.is_anonymous) {
        setPhase("connecte-toi");
        return;
      }
      const { data: profil } = await supabase
        .from("profiles")
        .select("city_id")
        .eq("id", user.id)
        .maybeSingle();
      if (!profil?.city_id) {
        setPhase("sans-ville");
        return;
      }
      const { data } = await supabase.rpc("list_my_duels");
      setDuels((data as DuelResume[]) ?? []);
      setPhase("pret");
    })();
  }, [supabase]);

  const [noel, setNoel] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setNoel(Date.now() < FIN_NOEL), 0);
    return () => clearTimeout(t);
  }, []);

  async function lancer(sorte: "terter" | "france" | "noel") {
    setEnCours(true);
    setErreur(null);
    const { data, error } =
      sorte === "terter"
        ? await supabase.rpc("create_duel_terter")
        : await supabase.rpc("create_duel", { p_noel: sorte === "noel" });
    if (error || !data) {
      setErreur(error?.message ?? "Impossible de lancer le défi");
      setEnCours(false);
      return;
    }
    window.location.href = `/duel/${data}`;
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-8 space-y-6">
      <header className="text-center space-y-3">
        <Titre>Défie tes amis</Titre>
      </header>

      <Carte className="flex flex-col sm:flex-row items-center gap-5">
        <Image
          src="/personnages/aaron-question.webp"
          alt="Aaron le Forgeron, marteau sur l'épaule"
          width={128}
          height={128}
          unoptimized
          priority
          className="w-32 h-32 shrink-0 rounded-full border-4 border-or outline-2 outline-sable bg-parchemin-2 anim-reverence"
        />
        <p className="text-lg">
          <Lettrine lettre="T" couleur="azur" />
          erter contre terter&nbsp;: 5 questions sur ta ville et ses environs, 5 sur
          ceux de ton ami. Vous répondez aux dix, chacun quand il veut. Le
          meilleur total l&apos;emporte&nbsp;!
        </p>
      </Carte>

      {phase === "chargement" && <p className="text-center">Chargement…</p>}

      {phase === "connecte-toi" && (
        <Bouton
          variante="primaire"
          pleineLargeur
          onClick={() => {
            memoriserRetour("/duel");
            window.location.href = "/connexion";
          }}
        >
          <Epees className="w-6 h-6" /> Je crée mon compte ou je me connecte
        </Bouton>
      )}

      {phase === "sans-ville" && (
        <Bouton
          variante="primaire"
          pleineLargeur
          onClick={() => {
            memoriserRetour("/duel");
            window.location.href = "/choisir-ma-ville";
          }}
        >
          Choisis d&apos;abord ta ville
        </Bouton>
      )}

      {phase === "pret" && (
        <>
          {erreur && <p className="text-gueules font-bold text-center">{erreur}</p>}
          <section className="space-y-3">
            <Bouton variante="primaire" pleineLargeur className="anim-respire" onClick={() => lancer("terter")} disabled={enCours}>
              <Epees className="w-6 h-6" /> {enCours ? "Préparation…" : "Lancer un défi"}
            </Bouton>
            <p className="text-center text-sable/70">
              Tu joues sur ton terter, puis tu envoies le lien à qui tu veux, par
              WhatsApp, SMS ou Messenger.
            </p>
          </section>

          <section className="space-y-3">
            <Titre niveau={2}>À plusieurs</Titre>
            <Bouton variante="secondaire" pleineLargeur onClick={() => lancer("france")} disabled={enCours}>
              Défi France
            </Bouton>
            {noel && (
              <Bouton variante="succes" pleineLargeur onClick={() => lancer("noel")} disabled={enCours}>
                Spécial Noël : traditions de nos régions
              </Bouton>
            )}
            <p className="text-center text-sable/70">
              Les 10 mêmes épreuves pour tout un groupe, et un seul classement.
            </p>
          </section>

          <Separateur />

          <section className="space-y-3">
            <Titre niveau={2}>Mes amis</Titre>
            <MesAmis />
          </section>

          <Separateur />

          <section className="space-y-3">
            <Titre niveau={2}>Mes défis</Titre>
            {duels.length === 0 ? (
              <p className="text-sable/70">
                Aucun défi pour l&apos;instant. Lance le premier et envoie le lien
                à tes amis !
              </p>
            ) : (
              <ul className="space-y-3">
                {duels.map((d) => {
                  const e = etat(d);
                  const { titre, detail } = resume(d);
                  return (
                    <li key={`${d.code}-${d.adversaire ?? ""}`}>
                      <Link
                        href={`/duel/${d.code}`}
                        className="choix flex items-center justify-between gap-3 no-underline"
                        style={{ animation: "none" }}
                      >
                        <span className="min-w-0">
                          <span className="block font-cinzel font-bold">{titre}</span>
                          {detail && <span className="block text-sm font-normal text-sable/70">{detail}</span>}
                        </span>
                        <span className={`shrink-0 rounded-md border-2 border-sable px-2 py-1 text-sm font-bold ${e.couleur}`}>
                          {e.texte}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}
