"use client";

import { useEffect, useState, useCallback } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { Bouton } from "@/components/Bouton";
import { Carte, Titre } from "@/components/Carte";
import { Chevalier } from "@/components/Chevalier";
import { Epreuve, type Item } from "@/components/Epreuves";
import { Verdict } from "@/components/Jeu";
import { Compteur, Eclats, Feuillets, Sceau } from "@/components/Fioritures";
import { Etoile, Trophee } from "@/components/Icons";

export default function PageEssai() {
  const supabase = getSupabaseBrowserClient();
  const [items, setItems] = useState<Item[]>([]);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [enCours, setEnCours] = useState(false);
  const [reponseDonnee, setReponseDonnee] = useState(false);
  const [bonneReponse, setBonneReponse] = useState<boolean | null>(null);
  const [explication, setExplication] = useState<string | null>(null);
  const [fini, setFini] = useState(false);
  const [chargement, setChargement] = useState(true);

  useEffect(() => {
    (async () => {
      // Un QCM, une devinette et un intrus, tirés au hasard par la base
      const { data } = await supabase.rpc("tirage_essai");
      let liste = (data as Item[] | null) ?? [];
      if (liste.length === 0) {
        // Base sans la migration 0033 : la première épreuve de chaque format
        const res = await Promise.all(
          ["qcm", "riddle", "intruder"].map((format) =>
            supabase
              .from("game_items_public")
              .select("id, game_type, theme, payload")
              .eq("game_type", format)
              .is("department_code", null)
              .limit(1)
          )
        );
        liste = res.flatMap((r) => (r.data as Item[] | null) ?? []);
      }
      setItems(liste);
      setChargement(false);
    })();
  }, []);

  // Validation TOUJOURS côté serveur (RPC check_practice_item) :
  // le navigateur ne connaît jamais la réponse → anti-triche par construction.
  const valider = useCallback(
    async (answer: any) => {
      if (enCours || reponseDonnee) return;
      setEnCours(true);
      const { data, error } = await supabase.rpc("check_practice_item", {
        p_item_id: items[index]?.id,
        p_answer: answer,
        p_dernier: true, // une seule réponse par épreuve, ici
      });
      if (error) {
        alert("Erreur de validation : " + error.message);
        setEnCours(false);
        return;
      }
      const ok = (data as any)?.is_correct === true;
      setBonneReponse(ok);
      setExplication((data as any)?.explanation ?? null);
      setReponseDonnee(true);
      if (ok) setScore((s) => s + 10);
      setEnCours(false);
    },
    [supabase, items, index, enCours, reponseDonnee]
  );

  function suivant() {
    if (index + 1 >= items.length) setFini(true);
    else {
      setIndex((i) => i + 1);
      setReponseDonnee(false);
      setBonneReponse(null);
    }
  }

  // ---------- Écran final : conversion ----------
  if (fini) {
    return (
      <main className="mx-auto max-w-lg px-4 py-8 space-y-6 text-center">
        <div className="relative w-fit mx-auto">
          <Trophee taille={64} className="text-or anim-saut" />
          <Eclats className="left-1/2 top-1/2" nombre={20} portee={140} />
        </div>
        <Titre>
          Tu as marqué <Compteur valeur={score} /> points !
        </Titre>
        <Carte className="space-y-4">
          <Sceau className="absolute -top-7 -right-5 w-20 h-20 anim-sceau" />
          <p className="text-xl">
            Ton score <strong>compterait pour ta ville</strong> si tu avais un
            compte !
          </p>
          <p>
            Chaque jour, un nouveau Défi du Jour fait monter ta commune dans le
            classement national.
          </p>
          <Bouton
            variante="primaire"
            pleineLargeur
            onClick={() => (window.location.href = "/connexion")}
          >
            <Etoile className="w-6 h-6" /> Crée mon compte, c&apos;est gratuit
          </Bouton>
          <button
            className="underline font-bold"
            onClick={() => (window.location.href = "/")}
          >
            Retour à l&apos;accueil
          </button>
        </Carte>
        <Chevalier nom="boueux-et-digne" place="pied" />
      </main>
    );
  }

  if (chargement) {
    return (
      <main className="mx-auto max-w-lg px-4 py-8 text-center">
        <p className="text-lg">Chargement des mini-jeux…</p>
      </main>
    );
  }

  if (items.length === 0) {
    return (
      <main className="mx-auto max-w-lg px-4 py-8 text-center space-y-4">
        <p>Aucun mini-jeu disponible pour le moment.</p>
        <Chevalier nom="vautre-avec-chat" className="mx-auto w-60 h-auto" />
      </main>
    );
  }

  const item = items[index];

  return (
    <main className="mx-auto max-w-lg px-4 py-8 space-y-6">
      {/* Les feuillets de l'essai */}
      <div className="flex items-center gap-2">
        <Feuillets total={items.length} courant={index} />
        <span className="font-cinzel font-bold ml-2">{score} pts</span>
      </div>

      <Titre niveau={2}>
        Feuillet {index + 1} sur {items.length}
      </Titre>

      {/* Chaque épreuve arrive comme une page qu'on tourne */}
      <div key={item.id} className="anim-page relative">
      <Chevalier nom="nid-sur-le-casque" place="marge" className="left-full ml-8 top-24 !w-32" />
      <Carte
        className={`space-y-4 ${
          reponseDonnee
            ? bonneReponse
              ? "anim-halo border-sinople"
              : "anim-secousse border-gueules"
            : ""
        }`}
      >
        <Epreuve
          item={item}
          onValider={valider}
          desactive={reponseDonnee || enCours}
          verdict={reponseDonnee ? bonneReponse : null}
        />

        {reponseDonnee && (
          <>
            <Verdict juste={bonneReponse === true} rang={index} />
            {/* Explication pédagogique : on apprend toujours quelque chose */}
            {explication && (
              <div className="chronique glose">
                <strong className="font-cinzel"><span className="rubrique" aria-hidden="true">¶ </span>Selon la Chronique…</strong> {explication}
              </div>
            )}
          </>
        )}

        {reponseDonnee && (
          <Bouton variante="primaire" pleineLargeur onClick={suivant}>
            {index + 1 >= items.length ? "Voir mon score" : "Tourner la page"}
          </Bouton>
        )}
      </Carte>
      </div>
    </main>
  );
}
