"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { Bouton } from "@/components/Bouton";
import { Carte, Lettrine, Titre } from "@/components/Carte";
import { Separateur } from "@/components/Fioritures";
import { RejoindreInvite } from "@/components/RejoindreInvite";

// La Veillée de Noël : une partie de famille. On la lance ici, puis on
// envoie le lien à la tablée ; chacun joue sur son téléphone, sans compte.
type Etat = "chargement" | "visiteur" | "sans-ville" | "pret";

const ETAPES = [
  ["Lance la veillée", "Un prénom et ta ville suffisent, pas besoin de compte."],
  ["Envoie le lien à la tablée", "Sur le groupe WhatsApp de la famille, ou par SMS."],
  ["Chacun joue de son côté", "Dix questions sur les Noëls de nos régions, sur son propre téléphone."],
  ["Comparez vos villes", "Le tableau se remplit en direct : quelle ville l'emporte ?"],
];

export default function Veillee() {
  const supabase = getSupabaseBrowserClient();
  const [etat, setEtat] = useState<Etat>("chargement");
  const [aUnProfil, setAUnProfil] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setEtat("visiteur");
        return;
      }
      const { data: profil } = await supabase
        .from("profiles")
        .select("city_id")
        .eq("id", user.id)
        .maybeSingle();
      setAUnProfil(profil !== null);
      setEtat(profil?.city_id ? "pret" : "sans-ville");
    })();
  }, [supabase]);

  async function lancer() {
    setEnCours(true);
    setErreur(null);
    const { data, error } = await supabase.rpc("create_veillee");
    if (error || !data) {
      setErreur(error?.message ?? "La veillée n'a pas pu être lancée, réessaie.");
      setEnCours(false);
      return;
    }
    window.location.href = `/veillee/${data as string}`;
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-8 space-y-6">
      <header className="text-center space-y-3">
        <Titre>La Veillée de Noël</Titre>
        <p className="text-xl">
          Un petit jeu à faire en famille pendant les fêtes : chacun défend sa
          ville sur les spécialités, les légendes et les traditions de Noël.
        </p>
      </header>

      <Carte className="space-y-4">
        <p className="text-lg">
          <Lettrine lettre="Q" />
          uand la famille est réunie, on se connaît par cœur… mais sait-on
          combien il y a de desserts en Provence, ou qui suit saint Nicolas en
          Lorraine ? À vos téléphones !
        </p>
        <ol className="space-y-3 clear-both pt-1">
          {ETAPES.map(([titre, detail], i) => (
            <li key={titre} className="flex gap-3">
              <span className="lettre-choix shrink-0" aria-hidden="true">
                {i + 1}
              </span>
              <span>
                <span className="block font-bold text-lg">{titre}</span>
                <span className="block text-sable/70">{detail}</span>
              </span>
            </li>
          ))}
        </ol>
      </Carte>

      <Separateur />

      {etat === "chargement" && <p className="text-center text-lg">Un instant…</p>}

      {etat === "pret" && (
        <Bouton variante="primaire" pleineLargeur className="anim-respire" onClick={lancer} disabled={enCours}>
          {enCours ? "La veillée se prépare…" : "Lancer la veillée"}
        </Bouton>
      )}

      {(etat === "visiteur" || etat === "sans-ville") && (
        <RejoindreInvite
          avecPrenom={etat === "visiteur" || !aUnProfil}
          libelle={"Lancer la veillée\u00a0!"}
          onRejoint={lancer}
        />
      )}

      {erreur && <p className="text-gueules font-bold text-center">{erreur}</p>}
    </main>
  );
}
