"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { messageErreur } from "@/lib/duel";
import type { Item } from "@/components/Epreuves";
import type { VerdictReponse } from "@/components/Jeu";

// Une question de défi, telle que get_duel la donne : sans la réponse, avec le
// terter d'où elle vient, et ce qui a déjà été tenté avant un rechargement.
export type ItemDuel = Item & {
  hote: string | null; // le joueur dont c'est le terter (vide : défi national)
  chez_moi: boolean | null;
  ville: string | null;
  rang: number;
  sur: number;
  rate: number | null;
  eliminees: number[];
};

type Correction = { fini: boolean; is_correct: boolean; points: number; explanation: string | null };

// Correction d'un défi : chaque réponse est enregistrée et corrigée par la base
// (repondre_duel), qui tient aussi le compte des essais et du joker. Recharger
// la page reprend donc la partie, sans la recommencer.
export function useCorrectionDuel(supabase: SupabaseClient, code: string) {
  const [verdict, setVerdict] = useState<VerdictReponse>(null);
  const [points, setPoints] = useState(0);
  const [explication, setExplication] = useState<string | null>(null);
  const [rate, setRate] = useState<number | null>(null);
  const [eliminees, setEliminees] = useState<number[]>([]);
  const [jokerPris, setJokerPris] = useState(false);
  const [enCours, setEnCours] = useState(false);
  // Envoi raté (réseau coupé) : la réponse à renvoyer
  const [echec, setEchec] = useState<{ message: string; answer: unknown } | null>(null);

  // Passe à une question, dans l'état où elle a été laissée
  function poser(item: ItemDuel | undefined) {
    setVerdict(null);
    setPoints(0);
    setExplication(null);
    setRate(item?.rate ?? null);
    setEliminees(item?.eliminees ?? []);
    setEchec(null);
  }

  // Renvoie vrai ou faux, ou null si la question n'est pas finie
  async function noter(item: ItemDuel, answer: unknown): Promise<boolean | null> {
    setEnCours(true);
    setEchec(null);
    const { data, error } = await supabase.rpc("repondre_duel", {
      p_code: code,
      p_item_id: item.id,
      p_answer: answer,
    });
    setEnCours(false);
    if (error) {
      setEchec({ message: messageErreur(error), answer });
      return null;
    }
    const c = data as Correction;
    if (!c.fini) {
      setRate((answer as { choice: number }).choice);
      return null;
    }
    setPoints(c.points);
    setExplication(c.explanation);
    setVerdict(c.is_correct);
    return c.is_correct;
  }

  async function joker(item: ItemDuel) {
    if (jokerPris || enCours) return;
    setEnCours(true);
    const { data, error } = await supabase.rpc("joker_duel", { p_code: code, p_item_id: item.id });
    setEnCours(false);
    if (error) return;
    setJokerPris(true);
    setEliminees((data as number[]) ?? []);
  }

  return { verdict, points, explication, rate, eliminees, jokerPris, setJokerPris, enCours, echec, poser, noter, joker };
}
