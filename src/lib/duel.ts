"use client";

// Outils des duels entre amis : partage du lien, et retour au duel après la
// connexion (un ami invité qui n'a pas de compte doit retomber sur son duel).

const CLE_RETOUR = "interter_retour";

// Genre de partie : terter contre terter, le Défi France (les mêmes épreuves
// nationales pour tous), ou une ancienne Veillée de Noël en famille
export type Genre = "terter" | "duel" | "veillee";
export type Contexte = { genre?: Genre; ville?: string | null };

// « à Versailles », « au Havre », « aux Abymes »
export function aVille(nom: string): string {
  if (nom.startsWith("Le ")) return `au ${nom.slice(3)}`;
  if (nom.startsWith("Les ")) return `aux ${nom.slice(4)}`;
  return `à ${nom}`;
}

// Les règles du jeu répondent en français (code P0001) ; tout le reste est une
// panne, le plus souvent le réseau du téléphone
export function messageErreur(erreur: { code?: string; message: string }): string {
  return erreur.code === "P0001" ? erreur.message : "La connexion a coupé. Vérifie ton réseau et réessaie.";
}

export function lienDuel(code: string, genre: Genre = "duel"): string {
  return `${window.location.origin}/${genre === "veillee" ? "veillee" : "duel"}/${code}`;
}

// Score du joueur qui invite, pour piquer l'ami au vif
export type ScoreInvitation = { score: number; total: number } | null;

export function messageInvitation(
  code: string,
  score: ScoreInvitation = null,
  contexte: Contexte = {}
): string {
  if (contexte.genre === "veillee") {
    const camp = contexte.ville ? `Je défends ${contexte.ville}` : "Je défends ma ville";
    const defi = score ? ` (${score.score}/${score.total}, qui fait mieux ?)` : "";
    return `🎄 Veillée de Noël sur Interter ! ${camp}${defi}. 10 questions sur les Noëls de nos régions, chacun sur son téléphone, sans créer de compte : ${lienDuel(code, "veillee")}`;
  }
  if (contexte.genre === "terter") {
    const chezMoi = contexte.ville ? `, ${contexte.ville}` : "";
    const fait = score ? ` (j'ai fait ${score.score}/${score.total})` : "";
    return `Je te défie sur Interter, terter contre terter ! 5 questions sur le mien${chezMoi}${fait}, et 5 sur le tien. Relève le défi : ${lienDuel(code, "terter")}`;
  }
  const defi = score
    ? `J'ai fait ${score.score}/${score.total} au défi Interter, fais mieux que moi !`
    : "Je te défie sur Interter !";
  return `${defi} 10 défis sur nos villes de France, une seule chance chacun : ${lienDuel(code)}`;
}

// Le téléphone sait-il partager (feuille WhatsApp, SMS, Messenger…) ?
export function partageNatifDisponible(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

// Partage natif (téléphone) si disponible, sinon copie dans le presse-papiers.
// Renvoie « partage », « annule », « copie » ou « echec ».
export async function partagerDuel(
  code: string,
  score: ScoreInvitation = null,
  contexte: Contexte = {}
): Promise<"partage" | "annule" | "copie" | "echec"> {
  const texte = messageInvitation(code, score, contexte);
  if (partageNatifDisponible()) {
    try {
      await navigator.share({
        title: contexte.genre === "veillee" ? "Veillée de Noël Interter" : "Défi Interter",
        text: texte,
      });
      return "partage";
    } catch {
      return "annule"; // le joueur a refermé la feuille de partage
    }
  }
  try {
    await navigator.clipboard.writeText(texte);
    return "copie";
  } catch {
    return "echec";
  }
}

export function lienWhatsApp(code: string, score: ScoreInvitation = null, contexte: Contexte = {}): string {
  return `https://wa.me/?text=${encodeURIComponent(messageInvitation(code, score, contexte))}`;
}

export function lienSms(code: string, score: ScoreInvitation = null, contexte: Contexte = {}): string {
  return `sms:?&body=${encodeURIComponent(messageInvitation(code, score, contexte))}`;
}

// ---------- Contacts du téléphone ----------
// Le sélecteur de contacts n'existe que dans Chrome sur Android : sur iPhone,
// Apple ne le permet pas aux sites (le partage natif propose alors les
// contacts récents de WhatsApp et Messages).

type Contact = { nom: string; tel: string };
type ContactsManager = {
  select: (
    proprietes: string[],
    options?: { multiple?: boolean }
  ) => Promise<{ name?: string[]; tel?: string[] }[]>;
};

export function contactsDisponibles(): boolean {
  return typeof navigator !== "undefined" && "contacts" in navigator && "ContactsManager" in window;
}

// Ouvre le carnet d'adresses ; renvoie le contact choisi, ou null
export async function choisirContact(): Promise<Contact | null> {
  const contacts = (navigator as Navigator & { contacts?: ContactsManager }).contacts;
  if (!contacts) return null;
  try {
    const [choix] = await contacts.select(["name", "tel"], { multiple: false });
    const tel = choix?.tel?.[0];
    if (!tel) return null;
    return { nom: choix.name?.[0] ?? tel, tel };
  } catch {
    return null; // sélection annulée
  }
}

// Numéro au format international sans « + » (06 12… → 336 12…), pour wa.me
export function telInternational(tel: string): string {
  let chiffres = tel.replace(/[^\d+]/g, "");
  if (chiffres.startsWith("+")) return chiffres.slice(1);
  if (chiffres.startsWith("00")) return chiffres.slice(2);
  if (chiffres.startsWith("0") && chiffres.length === 10) chiffres = "33" + chiffres.slice(1);
  return chiffres;
}

export function lienWhatsAppVers(tel: string, code: string, contexte: Contexte = {}): string {
  return `https://wa.me/${telInternational(tel)}?text=${encodeURIComponent(messageInvitation(code, null, contexte))}`;
}

export function lienSmsVers(tel: string, code: string, contexte: Contexte = {}): string {
  return `sms:${tel.replace(/[^\d+]/g, "")}?&body=${encodeURIComponent(messageInvitation(code, null, contexte))}`;
}

// Page où revenir après la connexion (seulement une adresse interne)
export function memoriserRetour(chemin: string) {
  try {
    if (chemin.startsWith("/")) localStorage.setItem(CLE_RETOUR, chemin);
  } catch {
    // stockage indisponible : le joueur retrouvera son lien
  }
}

export function reprendreRetour(): string | null {
  try {
    const chemin = localStorage.getItem(CLE_RETOUR);
    localStorage.removeItem(CLE_RETOUR);
    return chemin && chemin.startsWith("/") && !chemin.startsWith("//") ? chemin : null;
  } catch {
    return null;
  }
}
