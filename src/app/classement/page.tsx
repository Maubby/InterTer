"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { Carte, Titre } from "@/components/Carte";
import CarteTerters, { medaille } from "@/components/CarteTerters";
import { RoseDesVents, Separateur } from "@/components/Fioritures";
import { Bouclier } from "@/components/Icons";

// ---------- Types ----------
type LigneVille = {
  city_id: string;
  total_points: number;
  play_count: number;
  name: string;
  department_name: string;
  region_name: string;
};

type Portee = "national" | "departement" | "region";
type LigneScore = Pick<LigneVille, "city_id" | "total_points" | "play_count"> & {
  cities: Pick<LigneVille, "name" | "department_name" | "region_name">;
};

// Liste ou carte : le choix s'écrit dans l'adresse (/classement#carte), pour
// qu'on puisse partager la carte ou la retrouver en rechargeant la page.
const CHANGEMENT = "changement-de-vue";
function suivreAdresse(prevenir: () => void) {
  window.addEventListener("hashchange", prevenir);
  window.addEventListener(CHANGEMENT, prevenir);
  return () => {
    window.removeEventListener("hashchange", prevenir);
    window.removeEventListener(CHANGEMENT, prevenir);
  };
}
function montrer(carte: boolean) {
  window.history.replaceState(null, "", carte ? "#carte" : window.location.pathname);
  window.dispatchEvent(new Event(CHANGEMENT));
}

export default function PageClassement() {
  const supabase = getSupabaseBrowserClient();
  const surCarte = useSyncExternalStore(
    suivreAdresse,
    () => window.location.hash === "#carte",
    () => false
  );
  const [vue, setVue] = useState<Portee>("national");
  const [lignes, setLignes] = useState<LigneVille[]>([]);
  const [chargement, setChargement] = useState(true);
  const [maVille, setMaVille] = useState<string | null>(null);

  // La ville du joueur connecté (pour la surligner)
  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data: profil } = await supabase
        .from("profiles")
        .select("city_id")
        .eq("id", user.id)
        .single();
      if (profil?.city_id) setMaVille(profil.city_id);
    })();
  }, [supabase]);

  // Chargement du classement selon la vue
  useEffect(() => {
    (async () => {
      setChargement(true);
      // cities!inner : jointure stricte. Sans elle, le filtre département /
      // région ne fait que vider les infos des villes qui ne correspondent
      // pas, et elles restent au classement sans nom (« — »).
      let requete = supabase
        .from("city_scores")
        .select(
          "city_id, total_points, play_count, cities!inner(name, department_name, region_name)"
        )
        .order("total_points", { ascending: false })
        .order("city_id") // à égalité, le même rang que sur la carte
        .limit(50);

      // Filtre département / région : selon la ville du joueur
      if (vue !== "national" && maVille) {
        const { data: maVilleData } = await supabase
          .from("cities")
          .select("department_name, region_name")
          .eq("id", maVille)
          .single();
        if (maVilleData) {
          const champ = vue === "departement" ? "department_name" : "region_name";
          requete = requete.filter(`cities.${champ}`, "eq", maVilleData[champ]);
        }
      }

      const { data, error } = await requete;
      if (error) {
        console.error(error);
        setChargement(false);
        return;
      }
      // Aplatir les données des villes
      const resultat = ((data ?? []) as unknown as LigneScore[]).map((r) => ({
        city_id: r.city_id,
        total_points: r.total_points,
        play_count: r.play_count,
        name: r.cities?.name ?? "—",
        department_name: r.cities?.department_name ?? "",
        region_name: r.cities?.region_name ?? "",
      }));
      setLignes(resultat);
      setChargement(false);
    })();
  }, [vue, maVille, supabase]);

  const onglets = (
    <div className="flex justify-center gap-2" role="group" aria-label="Affichage du classement">
      {[false, true].map((carte) => (
        <button
          key={String(carte)}
          onClick={() => montrer(carte)}
          aria-pressed={carte === surCarte}
          className={`min-h-[48px] px-6 font-cinzel font-bold text-lg border-b-4 ${
            carte === surCarte
              ? "border-gueules text-gueules"
              : "border-transparent text-sable/70 hover:text-gueules"
          }`}
        >
          {carte ? "Carte" : "Liste"}
        </button>
      ))}
    </div>
  );

  if (surCarte) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-6 space-y-3">
        <Titre className="text-center">La Carte des Terters</Titre>
        {onglets}
        <Carte className="p-3">
          <CarteTerters maVille={maVille} />
        </Carte>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      <header className="text-center space-y-2">
        <RoseDesVents taille={56} className="mx-auto text-or" />
        <Titre>Le Classement des Villes</Titre>
        <p className="text-lg">
          Chaque bonne réponse fait monter une commune. Où en est ta ville ?
        </p>
      </header>

      {onglets}

      {/* Sélecteur de vue */}
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ["national", "Toute la France"],
            ["departement", "Mon département"],
            ["region", "Ma région"],
          ] as [Portee, string][]
        ).map(([val, label]) => (
          <button
            key={val}
            onClick={() => setVue(val)}
            className={`min-h-[48px] rounded-lg border-4 text-sm font-bold transition-colors ${
              vue === val
                ? "bg-or border-sable"
                : "bg-parchemin-2 border-sable hover:bg-or/20"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <Separateur />

      <Carte className="p-3">
        {chargement ? (
          <p className="text-center py-8">Les hérauts comptent les points…</p>
        ) : lignes.length === 0 ? (
          <div className="text-center py-8 space-y-3">
            <Bouclier className="w-12 h-12 mx-auto text-sable/40" />
            <p className="font-bold">
              Aucune ville n&apos;est encore inscrite au tournoi !
            </p>
            <p className="text-sable/70">
              Les premiers points tomberont dès la prochaine Quête du Jour.
            </p>
          </div>
        ) : (
          <ul className="divide-y-2 divide-sable/10">
            {lignes.map((l, i) => (
              <li
                key={l.city_id}
                className={`flex items-center gap-3 py-3 px-2 rounded-lg ${
                  l.city_id === maVille ? "bg-or/20 border-2 border-or" : ""
                }`}
              >
                <span
                  className={`font-cinzel font-black text-sm w-12 h-9 flex items-center justify-center rounded-md shrink-0 ${medaille(i + 1).coul}`}
                >
                  {medaille(i + 1).txt}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-lg truncate">{l.name}</p>
                  <p className="text-sm text-sable/60 truncate">
                    {l.department_name} — {l.region_name}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-cinzel font-black text-xl text-sinople">
                    {l.total_points.toLocaleString("fr-FR")}
                  </p>
                  <p className="text-xs text-sable/50">
                    {l.play_count} quête{l.play_count > 1 ? "s" : ""}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Carte>

      {lignes.length > 0 && (
        <p className="text-center text-sm text-sable/60">
          Le classement compte tous les points gagnés en Quête du Jour (×5) et
          en épreuves locales.
        </p>
      )}
    </main>
  );
}
