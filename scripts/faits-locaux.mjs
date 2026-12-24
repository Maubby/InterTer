// Fabrique supabase/seed/faits_locaux.csv, à importer une fois dans la table
// faits_locaux (migration 0028) : monuments et personnalités de toute la France.
//
// Usage : node scripts/faits-locaux.mjs   (environ 2 minutes, 110 Mo téléchargés)
//
// Sources, gratuites et sans clé :
//  - ministère de la Culture, base Mérimée (Licence Ouverte 2.0) : la commune et
//    le siècle de chaque monument protégé ;
//  - Wikidata (CC0) : le nom lisible des monuments, leur notoriété, les
//    personnalités et leur lieu de naissance ;
//  - la table cities du projet, lue avec la clé publique de .env.local.
// Les téléchargements restent dans le dossier temporaire interter-faits :
// le supprimer force une mise à jour.
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { parseEnv } from "node:util";

const CACHE = join(tmpdir(), "interter-faits");
const SORTIE = "supabase/seed/faits_locaux.csv";
const AGENT = { "User-Agent": "faits-locaux/1.0" };
const MERIMEE = "https://ministere-culture.s3.sbg.io.cloud.ovh.net/POP/merimee.csv";
// Au plus tant de faits par commune et par genre, les plus connus d'abord
const MAX = { monument: 20, siecle: 10, personne: 20 };
mkdirSync(CACHE, { recursive: true });

// ---------- Téléchargements ----------
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function enCache(nom, telecharger) {
  const f = join(CACHE, nom);
  if (!existsSync(f)) {
    await telecharger(f + ".partiel");
    renameSync(f + ".partiel", f);
    console.log("téléchargé :", nom);
  }
  return f;
}

async function wikidata(requete) {
  for (let essai = 1; ; essai++) {
    try {
      const r = await fetch("https://query.wikidata.org/sparql", {
        method: "POST",
        headers: { ...AGENT, Accept: "application/sparql-results+json", "content-type": "application/x-www-form-urlencoded" },
        body: "query=" + encodeURIComponent(requete),
        signal: AbortSignal.timeout(65000),
      });
      if (!r.ok) throw new Error("Wikidata " + r.status);
      return (await r.json()).results.bindings.map((b) =>
        Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value.replace("http://www.wikidata.org/entity/", "")])));
    } catch (e) {
      if (essai === 5) throw e;
      await pause(3000 * essai);
    }
  }
}
const lireJson = (f) => JSON.parse(readFileSync(f, "utf8"));
const requeteEnCache = async (nom, requete) =>
  lireJson(await enCache(nom, async (f) => writeFileSync(f, JSON.stringify(await wikidata(requete)))));

async function lireCommunes() {
  const env = parseEnv(readFileSync(".env.local", "utf8"));
  const villes = new Map();
  // Page par page : l'API rend 1 000 lignes au plus
  for (let page; !page || page.length === 1000; ) {
    const r = await fetch(
      `${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/cities?select=id,name&order=id&offset=${villes.size}&limit=1000`,
      { headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY } });
    if (!r.ok) throw new Error("table cities : " + r.status);
    page = await r.json();
    for (const c of page) villes.set(c.id, c);
  }
  return villes;
}

// ---------- Lecture du fichier du ministère (barres verticales, guillemets) ----------
async function* lignesCsv(fichier) {
  let ligne = [], champ = "", cite = false;
  for await (const bloc of createReadStream(fichier, { encoding: "utf8", highWaterMark: 1 << 20 })) {
    for (const c of bloc) {
      // Un guillemet doublé ferme puis rouvre la citation : on le garde alors
      if (c === '"') { if (!cite && champ && lignesCsv.dernier === '"') champ += '"'; cite = !cite; }
      else if (cite) champ += c;
      else if (c === "|") { ligne.push(champ); champ = ""; }
      else if (c === "\n") { ligne.push(champ.replace(/\r$/, "")); yield ligne; ligne = []; champ = ""; }
      else champ += c;
      lignesCsv.dernier = c;
    }
  }
  if (champ || ligne.length) { ligne.push(champ); yield ligne; }
}

// ---------- Tri ----------
const simple = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/[^a-z0-9]+/g, " ").trim();
// Le nom contient-il un mot du nom de la commune ? La réponse serait donnée.
const VIDES = new Set(["les", "sur", "sous", "saint", "sainte", "sts", "des", "aux", "mont", "ville", "bourg", "port", "pont", "villers", "val", "grand", "petit", "haut", "bas", "bois", "notre", "dame"]);
function nomme(texte, commune) {
  const mots = simple(texte).split(" ");
  const utiles = simple(commune).split(" ").filter((m) => m.length > 2 && !VIDES.has(m));
  // Cinq premières lettres : « château de Verna » trahit Vernas
  return utiles.length
    ? utiles.some((u) => mots.some((m) => m === u || (m.length > 4 && u.length > 4 && m.slice(0, 5) === u.slice(0, 5))))
    : simple(texte).includes(simple(commune));
}
// Des bâtiments qu'on peut situer ou dater, pas des objets, des rues ou des maisons sans nom
const BATIMENT = /^(anciens?|anciennes?|vieux|vieille|grande?|petite?)? ?(abbatiale|abbaye|amphithéâtre|aqueduc|arènes|basilique|beffroi|calvaire|cathédrale|chapelle|chartreuse|château|cirque|citadelle|cloître|collégiale|commanderie|couvent|dolmen|donjon|église|enceinte|fontaine|fort|forteresse|gare|grotte|halles?|hôpital|hôtel|jardins?|lavoir|logis|manoir|menhir|monastère|moulin|musée|opéra|oppidum|palais|parc|phare|pont|porte|prieuré|remparts?|sanctuaire|synagogue|temple|théâtre|thermes|tour|viaduc|villa)\b/i;
const VAGUE = /\d|\brue\b|\bavenue\b|\bboulevard\b|\bquai\b|\bplace\b|\broute\b|aux morts|\(|"|\bdit\b|\bdite\b|immeuble|maison/i;
// « église Saint-Martin » : il y en a partout, la question n'aurait pas de réponse sûre
const racine = (nom) => simple(nom.replace(/ (de |du |des |d['’]|à |en |sur ).*$/i, ""));

const METIER_OK = /^[a-zàâçéèêëîïôûùüœ][^0-9()[\]:;"]{3,69}$/;
const SENSIBLE = /tueu|crimin|assassin|meurtr|terroris|djihad|pornograph|nazi|\bss\b|collabora(teur|tionn)|violeur|escroc|négationn|proxén|bourreau|gangster|victime|assassiné|sex/i;

// Arrondissements de Paris, Lyon et Marseille : la commune entière
const commune = (code) =>
  /^751\d\d$/.test(code) ? "75056" : /^132(0\d|1[0-6])$/.test(code) ? "13055" : /^6938\d$/.test(code) ? "69123" : code;

async function monuments(villes) {
  const fichier = await enCache("merimee.csv", async (f) => {
    const r = await fetch(MERIMEE, { headers: AGENT });
    if (!r.ok) throw new Error("base Mérimée : " + r.status);
    await pipeline(Readable.fromWeb(r.body), createWriteStream(f));
  });
  const [liens, noms] = await Promise.all([
    requeteEnCache("monuments-liens.json", "SELECT ?ref ?i ?n WHERE { ?i wdt:P380 ?ref; wikibase:sitelinks ?n. }"),
    requeteEnCache("monuments-noms.json", 'SELECT ?i ?nom WHERE { ?i wdt:P380 ?ref; rdfs:label ?nom. FILTER(lang(?nom)="fr") }'),
  ]);
  const nomDe = new Map(noms.map((x) => [x.i, x.nom.replace(/\s+/g, " ").trim()]));
  const ficheDe = new Map(liens.map((x) => [x.ref, x]));
  const combien = new Map();
  for (const nom of new Set(noms.map((x) => x.i + "|" + x.nom))) {
    const r = racine(nom.slice(nom.indexOf("|") + 1));
    combien.set(r, (combien.get(r) ?? 0) + 1);
  }

  const faits = [], vus = new Set();
  let entete;
  for await (const l of lignesCsv(fichier)) {
    if (!entete) { entete = Object.fromEntries(l.map((x, i) => [x, i])); continue; }
    const champ = (n) => l[entete[n]] ?? "";
    const fiche = ficheDe.get(champ("Reference"));
    const nom = fiche && nomDe.get(fiche.i);
    const v = villes.get(commune(champ("COG_Insee_lors_de_la_protection").trim()));
    if (!nom || !v || vus.has(fiche.i)) continue;
    // Le ministère doit nommer la même commune que notre table (communes fusionnées exclues)
    if (v.id.length === 5 && simple(champ("Commune_forme_editoriale").replace(/ \d+e.*$/, "")) !== simple(v.name)) continue;
    if (nom.length > 90 || !BATIMENT.test(nom) || VAGUE.test(nom)) continue;
    vus.add(fiche.i);
    const base = { cle: "mh:" + champ("Reference"), city_id: v.id, nom, rang: Number(fiche.n) };
    if (!nomme(nom, v.name) && simple(nom).includes(" ") && !(racine(nom) === simple(nom) && combien.get(racine(nom)) > 1)) {
      faits.push({ ...base, genre: "monument" });
      continue;
    }
    const siecles = [...new Set([...champ("Siecle_de_la_campagne_principale_de_construction").matchAll(/(\d+)e siècle/g)].map((m) => m[1]))];
    if (siecles.length === 1 && siecles[0] >= 10 && siecles[0] <= 20) faits.push({ ...base, genre: "siecle", detail: siecles[0] });
  }
  return faits;
}

async function personnes(villes) {
  const nees = await requeteEnCache("personnes.json",
    "SELECT ?p ?in ?n WHERE { ?c wdt:P374 ?in. ?p wdt:P19 ?c; wikibase:sitelinks ?n. FILTER(?n>=8) }");
  const parId = new Map(nees.filter((x) => villes.has(commune(x.in))).map((x) => [x.p, x]));
  const ids = [...parId.keys()];
  const lots = [];
  for (let i = 0; i < ids.length; i += 400) lots.push([i / 400, ids.slice(i, i + 400)]);
  const details = [];
  await Promise.all([1, 2, 3, 4].map(async () => {
    for (let lot; (lot = lots.shift()); ) {
      details.push(...await requeteEnCache(`personnes-${lot[0]}.json`, `
        SELECT ?p (SAMPLE(?l) AS ?nom) (SAMPLE(?ds) AS ?qui) (MIN(?y) AS ?an)
               (COUNT(DISTINCT ?st) AS ?lieux) (COUNT(DISTINCT ?ref) AS ?refs) (COUNT(DISTINCT ?bon) AS ?bons)
        WHERE { VALUES ?p {${lot[1].map((x) => "wd:" + x).join(" ")}}
          ?p wdt:P31 wd:Q5; rdfs:label ?l. FILTER(lang(?l)="fr")
          OPTIONAL { ?p schema:description ?ds. FILTER(lang(?ds)="fr") }
          OPTIONAL { ?p wdt:P569 ?d. BIND(YEAR(?d) AS ?y) }
          ?p p:P19 ?st.
          OPTIONAL { ?st prov:wasDerivedFrom ?ref. OPTIONAL { ?ref ?pp ?v. FILTER(?pp IN (pr:P248, pr:P854)) BIND(?ref AS ?bon) } }
        } GROUP BY ?p`));
    }
  }));
  return details.flatMap((x) => {
    const v = villes.get(commune(parId.get(x.p).in));
    const qui = x.qui ?? "";
    // Wikidata se trompe parfois : un seul lieu de naissance, et deux sources dont une vraie référence
    const sur = Number(x.lieux) === 1 && Number(x.refs) >= 2 && Number(x.bons) >= 1;
    if (!sur || !METIER_OK.test(qui) || SENSIBLE.test(qui) || nomme(x.nom + " " + qui, v.name)) return [];
    return [{ cle: "pers:" + x.p, genre: "personne", city_id: v.id, nom: x.nom, detail: qui, annee: x.an, rang: Number(parId.get(x.p).n) }];
  });
}

// ---------- Écriture ----------
const villes = await lireCommunes();
const tous = (await Promise.all([monuments(villes), personnes(villes)])).flat();
const compte = new Map(), gardes = [];
for (const f of tous.sort((a, b) => b.rang - a.rang || (a.cle < b.cle ? -1 : 1))) {
  const k = f.genre + f.city_id;
  compte.set(k, (compte.get(k) ?? 0) + 1);
  if (compte.get(k) <= MAX[f.genre]) gardes.push(f);
}
const COLONNES = ["cle", "genre", "city_id", "nom", "detail", "annee"];
const cellule = (x) => (/[",\n]/.test(x ?? "") ? `"${x.replace(/"/g, '""')}"` : x ?? "");
const texte = [COLONNES, ...gardes.map((f) => COLONNES.map((c) => cellule(f[c])))].map((l) => l.join(",")).join("\n") + "\n";
writeFileSync(SORTIE, texte);
const total = (g) => gardes.filter((f) => f.genre === g).length;
console.log(`${SORTIE} : ${gardes.length} faits, ${(Buffer.byteLength(texte) / 1e6).toFixed(1)} Mo`);
console.log(`${total("monument")} monuments à situer, ${total("siecle")} à dater, ${total("personne")} personnalités, ${new Set(gardes.map((f) => f.city_id)).size} communes`);
