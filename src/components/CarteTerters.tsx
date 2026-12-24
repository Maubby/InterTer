"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { HAUTEUR, LARGEUR, METROPOLE, OUTRE_MER, TRACES, placer } from "@/lib/territoires";
import { Bouton } from "@/components/Bouton";
import { Bouclier } from "@/components/Icons";

// ---------- Types ----------
type Terter = {
  id: string;
  nom: string;
  departement: string;
  points: number;
  rang: number | null; // null : la ville du joueur, tant qu'elle n'a rien marqué
  position: { lieu: string; fx: number; fy: number } | null;
};
type LigneVille = {
  name: string;
  department_name: string;
  region_name: string;
  latitude: number | null;
  longitude: number | null;
};
type LigneScore = { city_id: string; total_points: number; cities: LigneVille };

// Ce que montre le cadre : l'agrandissement et le point visé (fractions 0..1)
type Vue = { k: number; x: number; y: number };
const VUE_ENTIERE: Vue = { k: 1, x: 0.5, y: 0.5 };

// ---------- Données ----------
const CHAMPS_VILLE = "name, department_name, region_name, latitude, longitude";
const PAR_PAGE = 1000; // Supabase ne rend jamais plus de 1000 lignes à la fois

function versTerter(id: string, points: number, rang: number | null, v: LigneVille): Terter {
  return {
    id,
    nom: v.name,
    departement: v.department_name,
    points,
    rang,
    position: placer(v.region_name, v.latitude, v.longitude),
  };
}

async function chargerTerters(): Promise<Terter[]> {
  const lignes: LigneScore[] = [];
  let page: LigneScore[];
  do {
    const { data, error } = await getSupabaseBrowserClient()
      .from("city_scores")
      .select(`city_id, total_points, cities!inner(${CHAMPS_VILLE})`)
      .order("total_points", { ascending: false })
      .order("city_id")
      .range(lignes.length, lignes.length + PAR_PAGE - 1);
    if (error) throw error;
    page = (data ?? []) as unknown as LigneScore[];
    lignes.push(...page);
  } while (page.length === PAR_PAGE);
  return lignes.map((l, i) => versTerter(l.city_id, l.total_points, i + 1, l.cities));
}

// Médailles : or, argent, bronze, puis simple vélin
export function medaille(rang: number): { txt: string; coul: string } {
  if (rang === 1) return { txt: "1er", coul: "bg-or text-sable" };
  if (rang === 2) return { txt: "2e", coul: "bg-sable/70 text-parchemin" };
  if (rang === 3) return { txt: "3e", coul: "bg-gueules/60 text-white" };
  return { txt: `${rang}e`, coul: "bg-parchemin-2 text-sable" };
}

// ---------- Écus ----------
const ECU = "M-9 -11H9V1C9 7 4.5 10.5 0 12C-4.5 10.5 -9 7 -9 1Z"; // 24 unités de haut
const ETOILE = "M0 -7L1.9 -2.4L6.7 -2.1L3 1L4.2 5.7L0 3.1L-4.2 5.7L-3 1L-6.7 -2.1L-1.9 -2.4Z";

// Hauteur d'un écu à l'écran, en pixels : elle suit la racine des points. En
// foule, tous rapetissent pour ne couvrir qu'un tiers des terres ; ils
// regrossissent quand on s'approche, puisque la place revient.
type Echelle = { taille: (t: Terter) => number; croissance: (k: number) => number };
const TERRES = 0.43; // part du cadre occupée par la France, le reste est en mer

function faireEchelle(tous: Terter[], duLieu: Terter[], maVille: string | null, largeur: number): Echelle {
  const loupe = largeur >= 520 ? 1.25 : 1;
  const petit = duLieu.length > 40 ? 12 : 22;
  const max = Math.max(1, ...tous.map((t) => t.points));
  const pleine = (t: Terter) => (petit + (42 - petit) * Math.sqrt(t.points / max)) * loupe;
  const place = (largeur * largeur * HAUTEUR * TERRES) / LARGEUR / 3;
  const couvert = duLieu.reduce((somme, t) => somme + 0.64 * pleine(t) ** 2, 0);
  const facteur = Math.min(1, Math.sqrt(place / Math.max(1, couvert)));
  return {
    taille: (t) => Math.max(pleine(t) * facteur, t.id === maVille ? 26 * loupe : 5),
    croissance: (k) => Math.min(1.3 / facteur, k ** 0.3),
  };
}

// Deux écus qui se marchent dessus s'écartent juste assez pour se voir : les
// petits s'effacent devant les grands. L'écart, en pixels, fond quand on
// s'approche, et chacun retrouve alors sa vraie place.
type Ecarts = Map<string, [number, number]>;
function ecarter(terters: Terter[], k: number, largeur: number, { taille, croissance }: Echelle): Ecarts {
  const monde = largeur * k;
  const p = terters
    .map((t) => {
      const [x, y] = [t.position!.fx * monde, (t.position!.fy * monde * HAUTEUR) / LARGEUR];
      return { id: t.id, r: (taille(t) * croissance(k)) / 2, x, y, x0: x, y0: y };
    })
    .sort((a, b) => a.x0 - b.x0);
  const rMax = Math.max(0, ...p.map((a) => a.r));
  for (let tour = 0; tour < 14; tour++) {
    for (let i = 0; i < p.length; i++) {
      const a = p[i];
      // Les écus sont rangés d'ouest en est : au-delà, plus personne ne touche
      for (let j = i + 1; j < p.length && p[j].x0 - a.x0 < 4 * rMax; j++) {
        const b = p[j];
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const loin = Math.hypot(dx, dy);
        const manque = 0.82 * (a.r + b.r) - loin;
        if (manque <= 0) continue;
        const [ux, uy] = loin > 0.1 ? [dx / loin, dy / loin] : [Math.cos(i), Math.sin(i)];
        const part = b.r ** 2 / (a.r ** 2 + b.r ** 2);
        a.x -= ux * manque * part;
        a.y -= uy * manque * part;
        b.x += ux * manque * (1 - part);
        b.y += uy * manque * (1 - part);
      }
    }
    for (const a of p) {
      const loin = Math.hypot(a.x - a.x0, a.y - a.y0);
      const trop = loin / (1.2 * a.r + 6);
      if (trop > 1) {
        a.x = a.x0 + (a.x - a.x0) / trop;
        a.y = a.y0 + (a.y - a.y0) / trop;
      }
    }
  }
  return new Map(p.map((a) => [a.id, [a.x - a.x0, a.y - a.y0]]));
}

// Place d'un écu à l'écran, en pixels depuis le coin du cadre
function aLEcran(t: Terter, vue: Vue, largeur: number, ecarts: Ecarts) {
  const [dx, dy] = ecarts.get(t.id) ?? [0, 0];
  return {
    x: ((t.position!.fx - vue.x) * vue.k + 0.5) * largeur + dx,
    y: (((t.position!.fy - vue.y) * vue.k + 0.5) * largeur * HAUTEUR) / LARGEUR + dy,
  };
}

const Ecus = memo(function Ecus({
  terters,
  maVille,
  actif,
  taille,
  ecarts,
  grossi,
}: {
  terters: Terter[];
  maVille: string | null;
  actif: string | undefined;
  taille: (t: Terter) => number;
  ecarts: Ecarts;
  grossi: number; // la croissance des écus au moment où les écarts ont été mesurés
}) {
  // Les petits par-dessus les grands, puis ma ville, puis celle qu'on regarde
  const dessus = (t: Terter) => (t.id === actif ? 2 : t.id === maVille ? 1 : 0);
  return (
    <svg viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`} className="absolute inset-0 w-full h-full overflow-visible" aria-hidden="true">
      {[...terters]
        .sort((a, b) => dessus(a) - dessus(b) || taille(b) - taille(a))
        .map((t) => {
          const h = taille(t);
          const mien = t.id === maVille;
          const [dx, dy] = ecarts.get(t.id) ?? [0, 0];
          const place = (f: number, taille: number, ecart: number) => `calc(${f * taille}px + var(--ecu) * ${ecart / grossi}px)`;
          return (
            <g
              key={t.id}
              className="cursor-pointer"
              style={{
                transform: `translate(${place(t.position!.fx, LARGEUR, dx)}, ${place(t.position!.fy, HAUTEUR, dy)}) scale(calc(var(--ecu) * ${h / 24}))`,
              }}
            >
              {t.id === actif && (
                <path d={ECU} transform={`scale(${1 + 11 / h})`} fill="#fffaf0" stroke="#2b2118" strokeWidth={36 / (h + 11)} />
              )}
              <path d={ECU} fill={mien ? "#1d4e89" : "#c8102e"} stroke="#2b2118" strokeWidth={h < 14 ? 1.8 : 2.4} />
              {mien ? (
                <path d={ETOILE} fill="#e8b33d" />
              ) : (
                h > 17 && <path d={ECU} transform="scale(0.72)" fill="none" stroke="#e8b33d" strokeWidth="2" />
              )}
            </g>
          );
        })}
    </svg>
  );
});

// ---------- Étiquettes ----------
type Boite = { g: number; h: number; d: number; b: number }; // gauche, haut, droite, bas
type Etiquette = { t: Terter; dx: number; dy: number; ecart: number; cote: "droite" | "gauche" | "dessus" | "dessous" };
const HAUT_ETIQUETTE = 26;
const LARGE_MAX = 176;

const croise = (a: Boite, b: Boite) => a.g < b.d && b.g < a.d && a.h < b.b && b.h < a.b;

// Nom et points s'écrivent sur la carte là où il y a la place : d'abord le
// terter regardé et celui du joueur, puis les mieux classés.
function poserEtiquettes(
  terters: Terter[],
  vue: Vue,
  largeur: number,
  { taille, croissance }: Echelle,
  ecarts: Ecarts,
  maVille: string | null,
  actif: string | undefined
): Etiquette[] {
  if (!largeur) return [];
  const hauteur = (largeur * HAUTEUR) / LARGEUR;
  const visibles = terters
    .map((t) => {
      const r = (taille(t) * croissance(vue.k)) / 2;
      const { x, y } = aLEcran(t, vue, largeur, ecarts);
      return { t, x, y, r, boite: { g: x - r, h: y - r, d: x + r, b: y + r } };
    })
    .filter((v) => v.x > 0 && v.x < largeur && v.y > 0 && v.y < hauteur);
  const rangDe = (t: Terter) => (t.id === actif ? -2 : t.id === maVille ? -1 : (t.rang ?? 0));
  visibles.sort((a, b) => rangDe(a.t) - rangDe(b.t));

  // Places déjà prises : les boutons posés sur la carte
  const prises: Boite[] = [{ g: 0, h: hauteur - 112, d: 60, b: hauteur }];
  if (vue.k > 1) prises.push({ g: 0, h: 0, d: 130, b: 58 });

  const etiquettes: Etiquette[] = [];
  const maximum = largeur < 520 ? 7 : 14;
  for (const v of visibles) {
    if (etiquettes.length >= maximum) break;
    const texte = v.t.nom.length + v.t.points.toLocaleString("fr-FR").length;
    const large = Math.min(LARGE_MAX, texte * 8 + 22);
    const demi = HAUT_ETIQUETTE / 2;
    const ecart = v.r + 3;
    const places: [Etiquette["cote"], Boite][] = [
      ["droite", { g: v.x + ecart, h: v.y - demi, d: v.x + ecart + large, b: v.y + demi }],
      ["gauche", { g: v.x - ecart - large, h: v.y - demi, d: v.x - ecart, b: v.y + demi }],
      ["dessus", { g: v.x - large / 2, h: v.y - ecart - HAUT_ETIQUETTE, d: v.x + large / 2, b: v.y - ecart }],
      ["dessous", { g: v.x - large / 2, h: v.y + ecart, d: v.x + large / 2, b: v.y + ecart + HAUT_ETIQUETTE }],
    ];
    // Cacher quelques voisins, passe encore pour le podium ; pas pour les autres
    let meilleure: { cote: Etiquette["cote"]; boite: Boite; caches: number } | null = null;
    for (const [cote, boite] of places) {
      if (boite.g < 2 || boite.h < 2 || boite.d > largeur - 2 || boite.b > hauteur - 2) continue;
      if (prises.some((p) => croise(p, boite))) continue;
      const caches = visibles.filter((w) => w !== v && croise(w.boite, boite)).length;
      if (!meilleure || caches < meilleure.caches) meilleure = { cote, boite, caches };
    }
    if (!meilleure || meilleure.caches > (rangDe(v.t) <= 1 ? Infinity : rangDe(v.t) <= 3 ? 3 : 0)) continue;
    prises.push(meilleure.boite);
    const [dx, dy] = ecarts.get(v.t.id) ?? [0, 0];
    etiquettes.push({ t: v.t, dx, dy, ecart, cote: meilleure.cote });
  }
  return etiquettes;
}

const COTES: Record<Etiquette["cote"], (ecart: number) => React.CSSProperties> = {
  droite: (e) => ({ left: e, transform: "translateY(-50%)" }),
  gauche: (e) => ({ right: e, transform: "translateY(-50%)" }),
  dessus: (e) => ({ bottom: e, transform: "translateX(-50%)" }),
  dessous: (e) => ({ top: e, transform: "translateX(-50%)" }),
};

// ---------- Déplacement et zoom ----------
const borner = (v: Vue, kMax: number): Vue => {
  const k = Math.min(kMax, Math.max(1, v.k));
  const m = 0.5 / k;
  return { k, x: Math.min(1 - m, Math.max(m, v.x)), y: Math.min(1 - m, Math.max(m, v.y)) };
};

const styleDuMonde = (v: Vue, largeur: number, { croissance }: Echelle) => ({
  transform: `translate(${(0.5 - v.x * v.k) * 100}%, ${(0.5 - v.y * v.k) * 100}%) scale(${v.k})`,
  "--k": String(v.k),
  // Un pixel d'écran, en unités de la carte
  "--ecu": String((croissance(v.k) * LARGEUR) / (Math.max(1, largeur) * v.k)),
});

// ---------- La carte ----------
export default function CarteTerters({ maVille }: { maVille: string | null }) {
  const [terters, setTerters] = useState<Terter[] | null>(null);
  const [panne, setPanne] = useState(false);
  const [essai, setEssai] = useState(0);
  const [sansPoints, setSansPoints] = useState<Terter | null>(null);
  const [choisi, setChoisi] = useState<string | null>(null);
  const [lieu, setLieu] = useState(METROPOLE);
  const [vue, setVue] = useState(VUE_ENTIERE);
  const [largeur, setLargeur] = useState(0);

  const cadre = useRef<HTMLDivElement>(null);
  const monde = useRef<HTMLDivElement>(null);
  // La vue à l'instant même, pendant un geste ou un mouvement : elle s'écrit
  // droit dans la page, et l'état React ne suit qu'à la fin.
  const enCours = useRef(VUE_ENTIERE);
  const mouvement = useRef(0);
  const cible = useRef<Vue | null>(null); // où mène le mouvement en cours
  const doigts = useRef(new Map<number, { x: number; y: number }>());
  const geste = useRef({ parcours: 0, plusieurs: false });
  const dernier = useRef({ quand: 0, x: 0, y: 0 });

  useEffect(() => {
    let present = true;
    chargerTerters().then(
      (t) => present && setTerters(t),
      (e) => {
        console.error(e);
        if (present) setPanne(true);
      }
    );
    return () => {
      present = false;
    };
  }, [essai]);

  // La ville du joueur figure sur la carte même sans un seul point
  useEffect(() => {
    if (!maVille || !terters || terters.some((t) => t.id === maVille)) return;
    let present = true;
    getSupabaseBrowserClient()
      .from("cities")
      .select(CHAMPS_VILLE)
      .eq("id", maVille)
      .single()
      .then(({ data }) => {
        if (present && data) setSansPoints(versTerter(maVille, 0, null, data as LigneVille));
      });
    return () => {
      present = false;
    };
  }, [maVille, terters]);

  const tous = useMemo(() => {
    if (!terters) return [];
    const manque = sansPoints?.id === maVille && !terters.some((t) => t.id === maVille);
    return manque && sansPoints ? [...terters, sansPoints] : terters;
  }, [terters, sansPoints, maVille]);
  const actif = tous.find((t) => t.id === choisi) ?? tous.find((t) => t.id === maVille) ?? tous[0];
  const duLieu = useMemo(() => tous.filter((t) => t.position?.lieu === lieu), [tous, lieu]);
  const iles = OUTRE_MER.filter((o) => tous.some((t) => t.position?.lieu === o));
  const echelle = useMemo(() => faireEchelle(tous, duLieu, maVille, largeur), [tous, duLieu, maVille, largeur]);
  const ecarts = useMemo(() => ecarter(duLieu, vue.k, largeur, echelle), [duLieu, vue.k, largeur, echelle]);
  const etiquettes = useMemo(
    () => poserEtiquettes(duLieu, vue, largeur, echelle, ecarts, maVille, actif?.id),
    [duLieu, vue, largeur, echelle, ecarts, maVille, actif?.id]
  );
  // En métropole, il faut s'approcher beaucoup pour séparer deux banlieues voisines
  const kMax = lieu === METROPOLE ? 40 : 6;

  const dessiner = useCallback(
    (v: Vue) => {
      enCours.current = v;
      if (!monde.current) return;
      for (const [cle, valeur] of Object.entries(styleDuMonde(v, cadre.current?.clientWidth ?? 0, echelle))) {
        monde.current.style.setProperty(cle, valeur);
      }
    },
    [echelle]
  );

  const arreter = useCallback(() => {
    cancelAnimationFrame(mouvement.current);
    cible.current = null;
  }, []);
  useEffect(() => arreter, [arreter]);

  // Glisse vers une vue : le point visé avance avec l'agrandissement
  function allerVers(vers: Vue) {
    arreter();
    const a = enCours.current;
    const b = borner(vers, kMax);
    cible.current = b;
    const duree = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 380;
    let debut = 0;
    const pas = (t: number) => {
      debut ||= t;
      const brut = duree ? Math.min(1, (t - debut) / duree) : 1;
      if (brut === 1) {
        cible.current = null;
        dessiner(b);
        setVue(b);
        return;
      }
      const p = 1 - (1 - brut) ** 3;
      const k = a.k * (b.k / a.k) ** p;
      const part = Math.abs(b.k / a.k - 1) < 0.01 ? p : (1 / k - 1 / a.k) / (1 / b.k - 1 / a.k);
      dessiner(borner({ k, x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part }, kMax));
      mouvement.current = requestAnimationFrame(pas);
    };
    mouvement.current = requestAnimationFrame(pas);
  }

  // Largeur du cadre : elle règle la taille des écus et la place des étiquettes
  useEffect(() => {
    if (!cadre.current) return;
    const guet = new ResizeObserver(([e]) => setLargeur(e.contentRect.width));
    guet.observe(cadre.current);
    return () => guet.disconnect();
  }, [panne]);

  // Pincer sur un pavé tactile (ou Ctrl + molette) ; la molette seule fait
  // défiler la page comme d'habitude.
  useEffect(() => {
    const el = cadre.current;
    if (!el) return;
    let pause = 0;
    const molette = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      arreter();
      const r = el.getBoundingClientRect();
      dessiner(zoomer(enCours.current, Math.exp(-e.deltaY / 120), e.clientX - r.left, e.clientY - r.top, r, kMax));
      clearTimeout(pause);
      pause = window.setTimeout(() => setVue(enCours.current), 140);
    };
    el.addEventListener("wheel", molette, { passive: false });
    return () => {
      clearTimeout(pause);
      el.removeEventListener("wheel", molette);
    };
  }, [arreter, dessiner, kMax, panne]);

  function poserDoigt(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    arreter();
    if (doigts.current.size === 0) geste.current = { parcours: 0, plusieurs: false };
    else geste.current.plusieurs = true;
    doigts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function bougerDoigt(e: React.PointerEvent<HTMLDivElement>) {
    const avant = doigts.current.get(e.pointerId);
    if (!avant) return;
    const ici = { x: e.clientX, y: e.clientY };
    const r = e.currentTarget.getBoundingClientRect();
    const [dx, dy] = [ici.x - avant.x, ici.y - avant.y];
    geste.current.parcours += Math.hypot(dx, dy);
    const v = enCours.current;
    const autre = [...doigts.current].find(([id]) => id !== e.pointerId)?.[1];
    doigts.current.set(e.pointerId, ici);
    if (autre) {
      const ecart = (p: { x: number; y: number }) => Math.hypot(p.x - autre.x, p.y - autre.y) || 1;
      const milieu = { x: (ici.x + autre.x) / 2 - r.left, y: (ici.y + autre.y) / 2 - r.top };
      const suivi = { ...v, x: v.x - dx / 2 / (r.width * v.k), y: v.y - dy / 2 / (r.height * v.k) };
      dessiner(zoomer(suivi, ecart(ici) / ecart(avant), milieu.x, milieu.y, r, kMax));
    } else if (v.k > 1 && geste.current.parcours > 6) {
      dessiner(borner({ ...v, x: v.x - dx / (r.width * v.k), y: v.y - dy / (r.height * v.k) }, kMax));
    }
  }

  function leverDoigt(e: React.PointerEvent<HTMLDivElement>) {
    if (!doigts.current.delete(e.pointerId) || doigts.current.size > 0) return;
    setVue(enCours.current);
    if (e.type === "pointerup" && geste.current.parcours < 10 && !geste.current.plusieurs) {
      const r = e.currentTarget.getBoundingClientRect();
      const [x, y] = [e.clientX - r.left, e.clientY - r.top];
      const avant = dernier.current;
      dernier.current = { quand: e.timeStamp, x, y };
      // Deux touchers de suite au même endroit : on s'approche
      if (e.timeStamp - avant.quand < 320 && Math.hypot(x - avant.x, y - avant.y) < 30) {
        dernier.current.quand = 0;
        allerVers(zoomer(enCours.current, 2.5, x, y, r, kMax));
      } else {
        toucher(x, y, r, e.pointerType !== "mouse");
      }
    }
  }

  // Le terter le plus proche du doigt. Si un voisin est trop collé pour être
  // visé, la carte s'approche en même temps, et le prochain toucher sera sûr.
  function toucher(px: number, py: number, r: DOMRect, doigt: boolean) {
    const v = enCours.current;
    const proches = duLieu
      .map((t) => {
        const { x, y } = aLEcran(t, v, r.width, ecarts);
        const loin = Math.hypot(x - px, y - py);
        return { t, x, y, loin, bord: loin - (echelle.taille(t) * echelle.croissance(v.k)) / 2 };
      })
      .filter((c) => c.bord <= (doigt ? 14 : 3))
      .sort((a, b) => a.loin - b.loin);
    const elu = proches[0];
    if (!elu) return;
    setChoisi(elu.t.id);
    const serre = Math.min(...proches.slice(1).map((c) => Math.hypot(c.x - elu.x, c.y - elu.y)));
    if (serre < (doigt ? 24 : 9) && v.k < kMax) {
      const k = v.k * Math.min(5, Math.max(1.7, 34 / Math.max(1, serre)));
      allerVers({ k, x: elu.t.position!.fx, y: elu.t.position!.fy });
    }
  }

  // Les boutons + et − : on s'approche du terter regardé s'il est sous les yeux
  function approcher(facteur: number) {
    const v = cible.current ?? enCours.current;
    const p = actif?.position;
    const visible =
      p?.lieu === lieu && Math.abs(p.fx - v.x) * v.k < 0.5 && Math.abs(p.fy - v.y) * v.k < 0.5;
    const k = v.k * facteur < 1.2 ? 1 : v.k * facteur;
    allerVers({ k, x: visible && facteur > 1 ? p.fx : v.x, y: visible && facteur > 1 ? p.fy : v.y });
  }

  function ouvrir(nom: string) {
    arreter();
    enCours.current = VUE_ENTIERE;
    setVue(VUE_ENTIERE);
    setLieu(nom);
    // Sur une île, on regarde d'abord sa propre ville, sinon la mieux classée
    const la = tous.filter((t) => t.position?.lieu === nom);
    setChoisi(nom === METROPOLE ? null : (la.find((t) => t.id === maVille) ?? la[0])?.id ?? null);
  }

  if (panne) {
    return (
      <div className="text-center py-8 px-4 space-y-4">
        <p className="font-bold">La carte s&apos;est perdue en route.</p>
        <Bouton
          variante="secondaire"
          onClick={() => {
            setPanne(false);
            setEssai(essai + 1);
          }}
        >
          Réessayer
        </Bouton>
      </div>
    );
  }

  const bouton =
    "w-12 h-12 rounded-lg border-2 border-sable bg-parchemin font-black text-2xl leading-none hover:bg-or/40 disabled:text-sable/30 disabled:hover:bg-parchemin";

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden border-2 border-sable rounded-[4px] bg-[#cfe3f2]" style={{ aspectRatio: `${LARGEUR} / ${HAUTEUR}` }}>
        <div
          ref={cadre}
          className={`absolute inset-0 select-none ${vue.k > 1 ? "cursor-grab active:cursor-grabbing" : ""}`}
          // Vue entière : le doigt fait défiler la page. De près : il déplace la carte.
          style={{ touchAction: vue.k > 1 ? "none" : "pan-y" }}
          onPointerDown={poserDoigt}
          onPointerMove={bougerDoigt}
          onPointerUp={leverDoigt}
          onPointerCancel={leverDoigt}
          role="img"
          aria-label={`Carte des terters : ${lieu}`}
        >
          <div ref={monde} className="absolute inset-0 origin-top-left" style={styleDuMonde(vue, largeur, echelle) as React.CSSProperties}>
            {lieu === METROPOLE ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/carte/france.svg" alt="" className="absolute inset-0 w-full h-full" draggable={false} />
            ) : (
              <svg viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`} className="absolute inset-0 w-full h-full" aria-hidden="true">
                <path d={TRACES[lieu]} fill="#f2d675" />
              </svg>
            )}
            {largeur > 0 && <Ecus terters={duLieu} maVille={maVille} actif={actif?.id} taille={echelle.taille} ecarts={ecarts} grossi={echelle.croissance(vue.k)} />}
            {etiquettes.map(({ t, dx, dy, ecart, cote }) => (
              <div
                key={t.id}
                className="absolute w-0 h-0 pointer-events-none"
                style={{ left: `${t.position!.fx * 100}%`, top: `${t.position!.fy * 100}%`, transform: `scale(calc(1 / var(--k))) translate(${dx}px, ${dy}px)`, transformOrigin: "0 0" }}
              >
                <div
                  className={`absolute flex gap-1.5 items-center h-[26px] px-1.5 w-max max-w-[176px] rounded-[3px] border border-sable text-sm font-bold leading-none ${
                    t.id === maVille ? "bg-or" : "bg-[#fffaf0]"
                  }`}
                  style={COTES[cote](ecart)}
                >
                  <span className="truncate leading-5">{t.nom}</span>
                  <span className={`font-black ${t.id === maVille ? "" : "text-sinople"}`}>{t.points.toLocaleString("fr-FR")}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {vue.k > 1 && (
          <button
            onClick={() => allerVers(VUE_ENTIERE)}
            className="absolute left-2 top-2 h-12 px-3 rounded-lg border-2 border-sable bg-parchemin font-bold text-base hover:bg-or/40"
          >
            Vue entière
          </button>
        )}
        <div className="absolute left-2 bottom-2 flex flex-col gap-1.5">
          <button className={bouton} aria-label="S'approcher" disabled={vue.k >= kMax} onClick={() => approcher(2.5)}>
            +
          </button>
          <button className={bouton} aria-label="S'éloigner" disabled={vue.k <= 1} onClick={() => approcher(1 / 2.5)}>
            −
          </button>
        </div>
      </div>

      <div aria-live="polite" className="min-h-[80px] flex items-center justify-center">
        {!terters ? (
          <p>Les hérauts déroulent la carte…</p>
        ) : !actif ? (
          <p className="text-center font-bold">Aucun terter n&apos;a encore de points. À toi de jouer !</p>
        ) : (
          <Fiche terter={actif} mien={actif.id === maVille} />
        )}
      </div>

      {iles.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2">
          {[METROPOLE, ...iles].map((o) => (
            <button
              key={o}
              onClick={() => ouvrir(o)}
              aria-pressed={o === lieu}
              className={`flex-1 min-w-[92px] max-w-[130px] rounded-lg border-2 border-sable py-1 text-sm font-bold ${
                o === lieu ? "bg-or" : "bg-parchemin-2 hover:bg-or/20"
              }`}
            >
              <svg viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`} className="w-11 h-11 mx-auto" aria-hidden="true">
                {o === METROPOLE ? (
                  <image href="/carte/france.svg" width={LARGEUR} height={HAUTEUR} />
                ) : (
                  <path d={TRACES[o]} fill="#f2d675" stroke="#3a2a1c" strokeWidth="14" paintOrder="stroke" />
                )}
                {tous
                  .filter((t) => t.position?.lieu === o && (o !== METROPOLE || t.id === maVille))
                  .map((t) => (
                    <circle
                      key={t.id}
                      cx={t.position!.fx * LARGEUR}
                      cy={t.position!.fy * HAUTEUR}
                      r={t.id === maVille ? 42 : 26}
                      fill={t.id === maVille ? "#1d4e89" : "#c8102e"}
                    />
                  ))}
              </svg>
              {o}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Zoom autour d'un point du cadre, qui reste sous le doigt
function zoomer(v: Vue, facteur: number, px: number, py: number, r: DOMRect, kMax: number): Vue {
  const k = Math.min(kMax, Math.max(1, v.k * facteur));
  const [ex, ey] = [px / r.width - 0.5, py / r.height - 0.5];
  return borner({ k, x: v.x + ex / v.k - ex / k, y: v.y + ey / v.k - ey / k }, kMax);
}

// Le terter regardé : rang, nom, points
function Fiche({ terter: t, mien }: { terter: Terter; mien: boolean }) {
  const m = t.rang === null ? null : medaille(t.rang);
  return (
    <div className={`w-full flex items-center gap-3 py-2 px-3 rounded-lg border-2 ${mien ? "bg-or/20 border-or" : "border-transparent"}`}>
      {m ? (
        <span className={`font-cinzel font-black text-sm min-w-12 px-1.5 h-9 flex items-center justify-center rounded-md shrink-0 ${m.coul}`}>
          {m.txt}
        </span>
      ) : (
        <Bouclier taille={32} className="shrink-0 text-azur" />
      )}
      <div className="flex-1 min-w-0">
        <p className="font-bold text-lg leading-tight break-words">{t.nom}</p>
        <p className="text-sm text-sable/70 truncate">
          {mien ? "Ton terter" : t.departement}
          {t.points === 0 && ", pas encore de points"}
        </p>
      </div>
      {t.points > 0 && (
        <p className="shrink-0 text-right font-cinzel font-black text-xl leading-tight text-sinople">
          {t.points.toLocaleString("fr-FR")}
          <span className="block font-sans font-normal text-sm text-sable/70">points</span>
        </p>
      )}
    </div>
  );
}
