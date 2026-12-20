"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { Bouton } from "@/components/Bouton";
import { Carte } from "@/components/Carte";

// Rejoindre une partie sans créer de compte : un prénom et une ville
// suffisent. On ouvre une session anonyme Supabase, puis rejoindre_invite
// crée le profil (pseudo unique : « Marie », sinon « Marie de Lyon »).
// Un joueur déjà connecté mais sans ville ne voit que le choix de la ville.

type Ville = {
  id: string;
  name: string;
  department_name: string;
  postal_code: string | null;
};

export function RejoindreInvite({
  avecPrenom = true,
  libelle = "C'est parti !",
  onRejoint,
}: {
  avecPrenom?: boolean;
  libelle?: string;
  onRejoint: (ville: string) => void | Promise<void>;
}) {
  const supabase = getSupabaseBrowserClient();
  const [prenom, setPrenom] = useState("");
  const [recherche, setRecherche] = useState("");
  const [villes, setVilles] = useState<Ville[]>([]);
  const [choisie, setChoisie] = useState<Ville | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  // Autocomplétion : un nom (« Lyon ») ou un code postal (« 69 »)
  useEffect(() => {
    const q = recherche.trim();
    if (q.length < 2 || choisie) return;
    const t = setTimeout(async () => {
      let requete = supabase
        .from("cities")
        .select("id, name, department_name, postal_code")
        .order("population", { ascending: false, nullsFirst: false })
        .limit(6);
      requete = /^\d+$/.test(q) ? requete.like("postal_code", `${q}%`) : requete.ilike("name", `${q}%`);
      const { data } = await requete;
      setVilles((data as Ville[]) ?? []);
    }, 200);
    return () => clearTimeout(t);
  }, [recherche, choisie, supabase]);

  const pret = (!avecPrenom || prenom.trim().length >= 2) && choisie !== null;

  async function valider() {
    if (!pret || !choisie) return;
    setEnCours(true);
    setErreur(null);
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      const { error } = await supabase.auth.signInAnonymously();
      if (error) {
        setErreur(
          "Impossible de jouer sans compte pour l'instant. Connecte-toi avec Google ou ton email, puis rouvre le lien."
        );
        setEnCours(false);
        return;
      }
    }
    const { error } = await supabase.rpc("rejoindre_invite", {
      p_prenom: prenom,
      p_city_id: choisie.id,
    });
    if (error) {
      setErreur(error.message);
      setEnCours(false);
      return;
    }
    await onRejoint(choisie.name);
  }

  return (
    <Carte className="space-y-4 text-left">
      {avecPrenom && (
        <div>
          <label htmlFor="prenom" className="block font-bold text-lg mb-1">
            Ton prénom
          </label>
          <input
            id="prenom"
            type="text"
            value={prenom}
            onChange={(e) => setPrenom(e.target.value)}
            placeholder="Par exemple : Mamie Jeanne"
            autoComplete="given-name"
            maxLength={20}
            className="w-full min-h-[56px] px-4 border-2 border-sable rounded-[4px] bg-parchemin-2 text-lg"
          />
        </div>
      )}

      <div>
        <label htmlFor="ville" className="block font-bold text-lg mb-1">
          La ville que tu défends
        </label>
        {choisie ? (
          <div className="flex items-center justify-between gap-3 min-h-[56px] px-4 rounded-lg border-4 border-sinople bg-parchemin-2">
            <span>
              <span className="font-bold text-lg">{choisie.name}</span>
              <span className="block text-sm text-sable/60">{choisie.department_name}</span>
            </span>
            <button
              type="button"
              className="text-gueules font-bold underline"
              onClick={() => {
                setChoisie(null);
                setRecherche("");
              }}
            >
              Changer
            </button>
          </div>
        ) : (
          <>
            <input
              id="ville"
              type="text"
              value={recherche}
              onChange={(e) => {
                setRecherche(e.target.value);
                if (e.target.value.trim().length < 2) setVilles([]);
              }}
              placeholder="Nom de ta ville ou code postal"
              className="w-full min-h-[56px] px-4 border-2 border-sable rounded-[4px] bg-parchemin-2 text-lg"
            />
            {recherche.trim().length >= 2 && (
              <ul className="mt-2 border-2 border-sable rounded-[4px] bg-white overflow-hidden">
                {villes.length === 0 && <li className="p-3 text-sable/70">Aucune ville trouvée pour l&apos;instant…</li>}
                {villes.map((v) => (
                  <li key={v.id}>
                    <button
                      type="button"
                      onClick={() => setChoisie(v)}
                      className="w-full text-left px-4 py-3 hover:bg-or/30 border-b-2 border-sable/10 last:border-b-0"
                    >
                      <span className="font-bold text-lg">{v.name}</span>
                      <span className="block text-sm text-sable/60">
                        {v.postal_code ? `${v.postal_code} · ` : ""}
                        {v.department_name}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {erreur && <p className="text-gueules font-bold">{erreur}</p>}

      <Bouton variante="succes" pleineLargeur onClick={valider} disabled={!pret || enCours}>
        {enCours ? "Un instant…" : choisie ? `${libelle} Je défends ${choisie.name}` : libelle}
      </Bouton>
      {avecPrenom && (
        <p className="text-sm text-sable/70 text-center">Pas besoin de compte ni d&apos;email.</p>
      )}
    </Carte>
  );
}
