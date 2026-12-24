"use client";

// Les épreuves locales : 2 par jour sur la ville du joueur et ses environs.
// La base choisit les épreuves (epreuves_locales) et compte les points
// (record_practice_answer) : 10 pour la ville, 5 au second essai.

import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { Bouton } from "@/components/Bouton";
import { Carte, Titre } from "@/components/Carte";
import { Chevalier } from "@/components/Chevalier";
import { Verdict } from "@/components/Jeu";
import { Epreuve, HoteEpreuve, useCorrection, type Item } from "@/components/Epreuves";
import { GUILDE } from "@/lib/guilde";
import { Etoile } from "@/components/Icons";

type Tirage = { ville: string; jouees: number; epreuves: Item[] };

export default function PageEpreuvesLocales() {
  const supabase = getSupabaseBrowserClient();
  const [phase, setPhase] = useState<"chargement" | "connecte-toi" | "sans-ville" | "jeu">("chargement");
  const [tirage, setTirage] = useState<Tirage | null>(null);
  const [index, setIndex] = useState(0);
  const [gagnes, setGagnes] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [signalee, setSignalee] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const correction = useCorrection(supabase);
  const repondu = correction.verdict !== null;

  const charger = useCallback(async () => {
    const { data, error } = await supabase.rpc("epreuves_locales");
    if (error) {
      setErreur(error.message);
      return;
    }
    setTirage(data as Tirage);
    setIndex(0);
    setPhase("jeu");
  }, [supabase]);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return setPhase("connecte-toi");
      const { data: profil } = await supabase.from("profiles").select("city_id").eq("id", user.id).maybeSingle();
      if (!profil?.city_id) return setPhase("sans-ville");
      await charger();
    })();
  }, [supabase, charger]);

  async function repondre(item: Item, answer: unknown) {
    if (repondu || correction.enCours) return;
    const corrige = await correction.noter(item, answer);
    if (!corrige) return; // raté : il reste un essai
    const { data, error } = await supabase.rpc("record_practice_answer", {
      p_item_id: item.id,
      p_answer: corrige.envoi.answer,
      p_essai: corrige.envoi.essai ?? 1,
    });
    if (error) setErreur(error.message);
    else setGagnes((g) => g + (data as { points: number }).points);
  }

  async function suivante() {
    setErreur(null);
    setSignalee(false);
    // À la fin, la base dit s'il reste des épreuves aujourd'hui
    if (tirage && index + 1 >= tirage.epreuves.length) {
      setEnCours(true);
      await charger();
      setEnCours(false);
    } else {
      setIndex(index + 1);
    }
    correction.suivante();
  }

  async function signaler(item: Item) {
    setSignalee(true);
    const { error } = await supabase.rpc("signaler_epreuve", { p_item_id: item.id });
    if (error) {
      setSignalee(false);
      setErreur(error.message);
    }
  }

  if (phase === "chargement") {
    return (
      <main className="mx-auto max-w-lg px-4 py-8 text-center text-lg">
        {erreur ? <p className="text-gueules font-bold">{erreur}</p> : "Un instant…"}
      </main>
    );
  }

  if (phase !== "jeu" || !tirage) {
    const connecte = phase === "sans-ville";
    return (
      <main className="mx-auto max-w-lg px-4 py-8 space-y-6 text-center">
        <Titre>Les épreuves de ta ville</Titre>
        <Carte className="space-y-4">
          <p className="text-lg">
            Des questions sur ta commune et ses environs, pour lui rapporter des points.
          </p>
          <Bouton
            variante="primaire"
            pleineLargeur
            onClick={() => (window.location.href = connecte ? "/choisir-ma-ville" : "/connexion")}
          >
            {connecte ? "Choisir ma ville" : <><Etoile className="w-6 h-6" /> Connecte-toi pour jouer</>}
          </Bouton>
        </Carte>
        <Chevalier nom={connecte ? "carte-a-l-envers" : "amoureux-du-tonneau"} place="pied" />
      </main>
    );
  }

  const { ville, jouees, epreuves } = tirage;
  const item = epreuves[index];

  if (!item) {
    return (
      <main className="mx-auto max-w-lg px-4 py-8 space-y-6 text-center">
        <Titre>Les épreuves de ta ville</Titre>
        <Carte className="space-y-4">
          {gagnes > 0 && (
            <p className="text-2xl font-bold">
              +{gagnes} points pour {ville}&nbsp;!
            </p>
          )}
          <p className="text-lg">
            {jouees > 0
              ? "C'est tout pour aujourd'hui. Reviens demain pour deux nouvelles épreuves !"
              : `Les épreuves de ${ville} ne sont pas encore prêtes. Reviens bientôt !`}
          </p>
          <Bouton variante="secondaire" pleineLargeur onClick={() => (window.location.href = "/")}>
            Retour à l&apos;accueil
          </Bouton>
        </Carte>
        <Chevalier nom="endormi-dans-la-soupe" place="pied" />
      </main>
    );
  }

  const hote = GUILDE[item.theme ?? item.game_type];
  return (
    <main className="mx-auto max-w-lg px-4 py-8 space-y-6">
      <header className="text-center space-y-3">
        <Titre>Les épreuves de ta ville</Titre>
        <p className="text-lg">
          {ville} et ses environs
          <br />
          Épreuve {jouees + index + 1} sur {jouees + epreuves.length}
        </p>
      </header>
      <div key={item.id} className="anim-page relative">
        <Chevalier nom="nid-sur-le-casque" place="marge" className="left-full ml-8 top-24 !w-32" />
        <Carte
          className={`space-y-4 ${
            repondu ? (correction.verdict ? "anim-halo border-sinople" : "anim-secousse border-gueules") : ""
          }`}
        >
          <HoteEpreuve hote={hote} reponseDonnee={repondu} bonneReponse={correction.verdict} />
          <Epreuve
            item={item}
            onValider={(a) => repondre(item, a)}
            desactive={repondu || correction.enCours}
            verdict={correction.verdict}
            rate={correction.rate}
            eliminees={correction.eliminees}
            onJoker={correction.jokerDispo ? () => correction.joker(item) : undefined}
          />
          {repondu && (
            <>
              <Verdict juste={correction.verdict === true} points={correction.points} rang={jouees + index} />
              {item.payload.explanation && (
                <div className="chronique glose">
                  <strong className="font-cinzel not-italic">
                    <span className="rubrique" aria-hidden="true">¶ </span>Selon la Chronique…
                  </strong>{" "}
                  {item.payload.explanation}
                </div>
              )}
              {erreur && <p className="text-gueules font-bold">{erreur}</p>}
              <Bouton variante="primaire" pleineLargeur onClick={suivante} disabled={enCours}>
                Continuer
              </Bouton>
              <button
                onClick={() => signaler(item)}
                disabled={signalee}
                className="block mx-auto min-h-[44px] px-3 text-base text-sable/70 underline disabled:no-underline"
              >
                {signalee ? "Merci, c'est signalé" : "Signaler une erreur"}
              </button>
            </>
          )}
        </Carte>
      </div>
      <p className="text-center text-sm text-sable/60">
        Sources : ministère de la Culture (base Mérimée), Wikidata, Insee.
      </p>
    </main>
  );
}
