"use client";

import type { ReactNode } from "react";
import { aVille } from "@/lib/duel";
import { Bouton } from "@/components/Bouton";
import { Carte } from "@/components/Carte";
import { Eclats, Sceau } from "@/components/Fioritures";
import { Epees } from "@/components/Icons";
import type { ItemDuel } from "./useCorrectionDuel";

// Un face-à-face, vu du joueur (get_duel). lui reste vide tant que le joueur
// n'a pas fini : il ne connaît pas le score à battre.
export type Face = {
  pseudo: string;
  ville: string;
  ma_ville: string;
  derby: boolean;
  expire: boolean;
  verdict: "victoire" | "defaite" | "egalite" | "attente";
  departage: boolean;
  moi_fini: boolean;
  lui_fini: boolean;
  moi: { chez_moi: number; dehors: number };
  lui: { chez_lui: number; dehors: number } | null;
};

const VERDICTS = {
  victoire: { texte: "Victoire !", banderole: "banderole-sinople" },
  defaite: { texte: "Défaite…", banderole: "" },
  egalite: { texte: "Égalité !", banderole: "banderole-azur" },
  attente: { texte: "En attente", banderole: "banderole-azur" },
};

// L'écran des scores d'un défi terter contre terter. aJouer est la première
// question qui reste au créateur sur le terter d'un ami.
export function TableauTerters({
  faces,
  scoreChezMoi,
  expire,
  participe,
  aJouer,
  onJouer,
  vientDeJouer,
  partage,
}: {
  faces: Face[];
  scoreChezMoi: number | null;
  expire: boolean;
  participe: boolean;
  aJouer: ItemDuel | undefined;
  onJouer: () => void;
  vientDeJouer: boolean;
  partage: ReactNode;
}) {
  const seule = faces.length === 1 ? faces[0] : null;
  const titre = aJouer
    ? { texte: "À toi de jouer !", banderole: "banderole-azur" }
    : seule
      ? VERDICTS[seule.verdict]
      : faces.length > 1
        ? { texte: "Tes rivaux", banderole: "banderole-azur" }
        : participe && !expire
          ? { texte: "Défi lancé !", banderole: "banderole-azur" }
          : { texte: "Défi terminé", banderole: "" };

  return (
    <main className="mx-auto max-w-lg overflow-x-clip px-4 py-8 space-y-6 text-center">
      <div className="relative">
        {vientDeJouer && !aJouer && seule?.verdict === "victoire" && (
          <Eclats className="left-1/2 top-1/2" nombre={20} portee={150} />
        )}
        <h1 className="font-cinzel font-bold text-3xl md:text-4xl">
          <span className={`banderole ${titre.banderole}`}>{titre.texte}</span>
        </h1>
      </div>

      {aJouer && (
        <Carte className="space-y-4">
          <p className="text-lg">
            Il te reste {aJouer.sur - aJouer.rang + 1} question{aJouer.sur > aJouer.rang ? "s" : ""} sur
            le terter de <strong>{aJouer.hote}</strong>.
          </p>
          <Bouton variante="succes" pleineLargeur className="anim-respire" onClick={onJouer}>
            <Epees className="w-6 h-6" /> Jouer {aVille(aJouer.ville ?? "")}
          </Bouton>
        </Carte>
      )}

      {!participe && (
        <p className="text-lg text-gueules font-bold">Il fallait relever ce défi dans les 7 jours.</p>
      )}

      {/* Le créateur a joué chez lui, personne n'a encore relevé */}
      {faces.length === 0 && scoreChezMoi !== null && (
        <Carte className="space-y-2">
          <p className="text-xl">
            Sur ton terter :{" "}
            <strong className="font-cinzel text-3xl text-sinople">{scoreChezMoi}</strong> / 50
          </p>
          <p className="text-lg">
            {expire
              ? "Personne n'a relevé ce défi à temps."
              : "Envoie le lien à un ami. Quand il aura relevé le défi, tu joueras 5 questions sur son terter."}
          </p>
        </Carte>
      )}

      {/* Les résultats connus d'abord, puis les amis qui n'ont pas fini */}
      {[...faces.filter((f) => f.verdict !== "attente"), ...faces.filter((f) => f.verdict === "attente")].map((f, i) => (
        <FaceAFace key={`${f.pseudo}-${i}`} face={f} avecVerdict={!seule || !!aJouer} />
      ))}

      {partage}

      <Bouton variante="secondaire" pleineLargeur onClick={() => (window.location.href = "/duel")}>
        Mes défis
      </Bouton>
    </main>
  );
}

function FaceAFace({ face: f, avecVerdict }: { face: Face; avecVerdict: boolean }) {
  const moi = f.moi.chez_moi + f.moi.dehors;
  const lui = f.lui ? f.lui.chez_lui + f.lui.dehors : null;
  // Tant que l'autre joue, ni total ni zéro qui ferait croire à un score final
  const joueEncore = f.verdict === "attente" && !f.lui_fini;
  const sonScore = (n: number | null) => (n === null ? "?" : joueEncore && n === 0 ? "…" : n);
  const lignes: [string, number, number | null][] = [
    [`Ton terter, ${f.ma_ville}`, f.moi.chez_moi, f.lui?.dehors ?? null],
    [`Son terter, ${f.ville}`, f.moi.dehors, f.lui?.chez_lui ?? null],
  ];
  const note =
    f.verdict === "attente"
      ? f.moi_fini
        ? `${f.pseudo} n'a pas encore fini : le résultat arrivera ici.`
        : f.lui_fini
          ? `${f.pseudo} a fini. Tu verras son score après tes dernières questions.`
          : null
      : f.departage
        ? `Égalité à ${moi} : le meilleur score à l'extérieur l'emporte, ${f.moi.dehors} contre ${f.lui?.dehors}.`
        : f.expire && !(f.moi_fini && f.lui_fini)
          ? "Les 7 jours sont passés : une question sans réponse vaut zéro."
          : null;

  return (
    <Carte className="space-y-3 text-left">
      {f.verdict === "victoire" && !avecVerdict && (
        <Sceau className="absolute -top-7 -right-3 w-20 h-20 anim-sceau" />
      )}
      <p className="font-cinzel font-bold text-lg">
        <span className="rubrique" aria-hidden="true">¶ </span>
        {f.derby ? `Derby ${aVille(f.ville)}, contre ${f.pseudo}` : `Toi contre ${f.pseudo}`}
        {avecVerdict && f.verdict !== "attente" && ` : ${VERDICTS[f.verdict].texte.toLowerCase()}`}
      </p>
      <table className="w-full text-base">
        <thead>
          <tr className="border-b-2 border-sable/20 text-sm">
            <th scope="col"><span className="sr-only">Terter</span></th>
            <th scope="col" className="w-16 pb-1 text-right font-bold">Toi</th>
            <th scope="col" className="w-24 max-w-24 truncate pb-1 pl-2 text-right font-bold">{f.pseudo}</th>
          </tr>
        </thead>
        <tbody>
          {!f.derby &&
            lignes.map(([nom, a, b]) => (
              <tr key={nom} className="border-b border-sable/10">
                <th scope="row" className="py-2 pr-2 text-left font-normal">{nom}</th>
                <td className="py-2 text-right font-cinzel font-bold text-lg">{f.verdict === "attente" && !f.moi_fini && a === 0 ? "…" : a}</td>
                <td className="py-2 text-right font-cinzel font-bold text-lg">{sonScore(b)}</td>
              </tr>
            ))}
          <tr>
            <th scope="row" className="pt-2 text-left font-bold">Total</th>
            <td className="pt-2 text-right font-cinzel font-black text-2xl text-sinople">{moi}</td>
            <td className="pt-2 text-right font-cinzel font-black text-2xl">{joueEncore ? "…" : (lui ?? "?")}</td>
          </tr>
        </tbody>
      </table>
      {note && <p className="text-base text-sable/70">{note}</p>}
    </Carte>
  );
}
