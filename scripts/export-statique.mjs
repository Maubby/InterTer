// Version statique d'InterTer, pour un essai sur un hébergement qui ne sert que
// des fichiers (l'intégration GeoGaming, par exemple). Le code du site n'est pas
// modifié : on travaille sur une copie, où l'on adapte les adresses.
//
//   node scripts/export-statique.mjs [--base /interter] [--sortie dossier]
//
// Les deux valeurs Supabase publiques sont lues dans .env.local.
// Différences avec le vrai site :
//   - chaque page a une adresse en .html ;
//   - /duel/CODE et /veillee/CODE deviennent partie.html?code=CODE ;
//   - les moteurs de recherche sont priés de ne pas indexer.

import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const projet = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const option = (nom, defaut) => {
  const i = process.argv.indexOf(`--${nom}`);
  return i > 0 ? process.argv[i + 1] : defaut;
};
// Git Bash transforme « /interter » en chemin Windows : on accepte aussi « interter »
const BASE = "/" + option("base", "interter").replace(/^\/+|\/+$/g, "");
if (!/^(\/[a-z0-9-]+)+$/.test(BASE)) throw new Error(`Adresse de base invalide : ${BASE}`);
const copie = join(tmpdir(), "interter-statique");
const sortie = resolve(option("sortie", join(copie, "out")));

// ---------- Valeurs Supabase ----------
const fichierEnv = join(projet, ".env.local");
const env = { ...(existsSync(fichierEnv) ? parseEnv(readFileSync(fichierEnv, "utf8")) : {}), ...process.env };
const url = env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const cle = env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
if (!/^https?:\/\//.test(url) || url.includes("TON-PROJET") || !cle || cle === "ta-cle-anon-ici") {
  console.error("Il manque NEXT_PUBLIC_SUPABASE_URL ou NEXT_PUBLIC_SUPABASE_ANON_KEY dans .env.local.");
  process.exit(1);
}
// Cette clé finit dans les fichiers publics : on refuse une clé secrète.
function roleDeLaCle() {
  if (cle.startsWith("sb_secret_")) return "secret";
  try {
    return JSON.parse(Buffer.from(cle.split(".")[1], "base64url").toString()).role ?? "";
  } catch {
    return "";
  }
}
if (["secret", "service_role"].includes(roleDeLaCle())) {
  console.error("La clé fournie est la clé SECRÈTE de Supabase. Il faut la clé publique (anon). Rien n'a été construit.");
  process.exit(1);
}

// ---------- Copie ----------
mkdirSync(copie, { recursive: true });
for (const d of ["src", "public", "out", ".next"]) rmSync(join(copie, d), { recursive: true, force: true });
for (const d of ["src", "public", "package.json", "tsconfig.json"]) cpSync(join(projet, d), join(copie, d), { recursive: true });
const verrou = readFileSync(join(projet, "package-lock.json"), "utf8");
const verrouCopie = join(copie, "package-lock.json");
const installe = join(copie, "node_modules", ".package-lock.json");
if (!existsSync(installe) || !existsSync(verrouCopie) || readFileSync(verrouCopie, "utf8") !== verrou) {
  writeFileSync(verrouCopie, verrou);
  execSync("npm ci --no-audit --no-fund", { cwd: copie, stdio: "inherit" });
}

// ---------- Adaptation des adresses ----------
const app = join(copie, "src", "app");
writeFileSync(
  join(copie, "src", "lib", "lien.tsx"),
  `import type { ComponentProps } from "react";

export const BASE = ${JSON.stringify(BASE)};

// Adresse du site d'origine -> fichier de la version statique
export function lien(p: string): string {
  if (!p.startsWith("/") || p === BASE || p.startsWith(BASE + "/")) return p;
  const partie = p.match(/^\\/(duel|veillee)\\/([^/?#]+)$/);
  if (partie) return \`\${BASE}/partie.html?code=\${partie[2]}\${partie[1] === "veillee" ? "&genre=veillee" : ""}\`;
  const [, page, suite] = p.match(/^\\/([^?#]*)(.*)$/)!;
  return \`\${BASE}/\${page || "index"}.html\${suite}\`;
}

export const fichier = (p: string) => (p.startsWith("/") && !p.startsWith("//") ? BASE + p : p);

export default function Lien({ href, ...reste }: Omit<ComponentProps<"a">, "href"> & { href: string }) {
  return <a href={lien(href)} {...reste} />;
}
`
);

// Remplacement obligatoire : si le code du site a changé, on s'arrête au lieu
// de publier une version à moitié adaptée.
function remplacer(chemin, paires) {
  const f = join(copie, "src", chemin);
  let t = readFileSync(f, "utf8");
  for (const [avant, apres] of paires) {
    const suivant = t.replace(avant, apres);
    if (suivant === t) throw new Error(`${chemin} a changé, passage introuvable : ${avant}`);
    t = suivant;
  }
  writeFileSync(f, t);
}

remplacer("app/duel/[code]/Duel.tsx", [
  [/import \{ useParams, usePathname \} from "next\/navigation";/, 'import { useSearchParams } from "next/navigation";'],
  [/const \{ code \} = useParams<\{ code: string \}>\(\);/, 'const parametres = useSearchParams();\n  const code = parametres.get("code") ?? "";'],
  [/const chemin = usePathname\(\);/, 'const chemin = `/${parametres.get("genre") === "veillee" ? "veillee" : "duel"}/${code}`;'],
  [/memoriserRetour\(chemin \|\| `\/duel\/\$\{code\}`\)/, "memoriserRetour(lien(chemin))"],
]);
remplacer("components/Epreuves.tsx", [
  [/src=\{p\.image\}/, "src={fichier(p.image)}"],
  [/fetch\(`\/mini-jeux\//, `fetch(\`${BASE}/mini-jeux/`],
]);
remplacer("lib/duel.ts", [
  [/`\$\{window\.location\.origin\}\/\$\{(genre === "veillee" \? "veillee" : "duel")\}\/\$\{code\}`/, "`${window.location.origin}${lien(`/${$1}/${code}`)}`"],
]);
remplacer("app/manifest.json", [
  [/"start_url": "\/"/, `"start_url": "${BASE}/index.html"`],
  [/"\/logo\//g, `"${BASE}/logo/`],
]);
remplacer("app/layout.tsx", [[/applicationName: "Interter",/, 'applicationName: "Interter",\n  robots: { index: false, follow: false },']]);

mkdirSync(join(app, "partie"));
writeFileSync(join(app, "partie", "page.tsx"), readFileSync(join(app, "duel", "[code]", "page.tsx"), "utf8").replace('"./Duel"', '"../duel/[code]/Duel"'));
rmSync(join(app, "duel", "[code]", "page.tsx"));
rmSync(join(app, "veillee"), { recursive: true });

const dossiers = readdirSync(join(projet, "public")).filter((n) => statSync(join(projet, "public", n)).isDirectory()).join("|");
for (const entree of readdirSync(join(copie, "src"), { recursive: true })) {
  if (!/\.(tsx?|css)$/.test(entree) || /lien\.tsx$/.test(entree)) continue;
  const f = join(copie, "src", entree);
  const origine = readFileSync(f, "utf8");
  let t = origine
    .replace(new RegExp(`(["'])/(${dossiers})/`, "g"), `$1${BASE}/$2/`)
    .replace(/window\.location\.href = ([^;)]+)/g, "window.location.href = lien($1)")
    .replace(/window\.location\.replace\((.+)\);/g, "window.location.replace(lien($1));")
    .replace(/\$\{window\.location\.origin\}\/([a-z-]+)`/g, '${window.location.origin}${lien("/$1")}`')
    .replace(/import Link from "next\/link";/, 'import Link from "@/lib/lien";');
  const noms = ["lien", "fichier"].filter((n) => new RegExp(`\\b${n}\\(`).test(t));
  if (noms.length) {
    const directive = t.match(/^\s*"use client";/)?.[0] ?? "";
    t = `${directive}\nimport { ${noms.join(", ")} } from "@/lib/lien";${t.slice(directive.length)}`;
  }
  if (t !== origine) writeFileSync(f, t);
}

writeFileSync(
  join(copie, "next.config.ts"),
  `import type { NextConfig } from "next";
const config: NextConfig = {
  output: "export",
  basePath: ${JSON.stringify(BASE)},
  images: { unoptimized: true },
  turbopack: { root: __dirname, rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};
export default config;
`
);

// ---------- Construction ----------
execSync("npx next build", {
  cwd: copie,
  stdio: "inherit",
  env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: cle, NEXT_TELEMETRY_DISABLED: "1" },
});
const construit = join(copie, "out");
if (sortie !== construit) {
  // On ne vide que le résultat d'un export précédent
  if (existsSync(sortie) && readdirSync(sortie).length && !existsSync(join(sortie, "partie.html"))) {
    throw new Error(`${sortie} contient autre chose qu'un export d'InterTer : rien n'a été copié.`);
  }
  rmSync(sortie, { recursive: true, force: true });
  cpSync(construit, sortie, { recursive: true });
}
console.log(`\nExport prêt : ${relative(process.cwd(), sortie) || sortie}\nÀ servir sous ${BASE}/index.html`);
