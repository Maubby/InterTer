import { redirect } from "next/navigation";

// La Veillée de Noël est devenue « Défie tes amis » (option Spécial Noël).
// Les anciens liens de veillée (/veillee/CODE) restent jouables.
export default function Veillee() {
  redirect("/duel");
}
