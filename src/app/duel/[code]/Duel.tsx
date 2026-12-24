"use client";

import { useEffect, useState } from "react";
import { useParams, usePathname } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { GUILDE } from "@/lib/guilde";
import {
  aVille,
  lienSms,
  lienWhatsApp,
  memoriserRetour,
  messageErreur,
  partagerDuel,
  type Contexte,
  type Genre,
  type ScoreInvitation,
} from "@/lib/duel";
import { Bouton } from "@/components/Bouton";
import { Carte, Lettrine, Titre } from "@/components/Carte";
import { Epreuve, HoteEpreuve } from "@/components/Epreuves";
import { Compteur, Eclats, Feuillets, Sceau, chiffreRomain } from "@/components/Fioritures";
import { Tresor, Verdict } from "@/components/Jeu";
import { Epees } from "@/components/Icons";
import { RejoindreInvite } from "@/components/RejoindreInvite";
import { TableauTerters, type Face } from "./TableauTerters";
import { useCorrectionDuel, type ItemDuel } from "./useCorrectionDuel";

// Le duel tel que le renvoie get_duel
type Joueur = {
  pseudo: string;
  ville: string | null;
  score: number | null;
  correct_count: number | null;
  moi: boolean;
  createur: boolean;
};
type InfosDuel = {
  code: string;
  genre: Genre;
  createur: string;
  ville_createur: string | null;
  je_suis_createur: boolean;
  participe: boolean; // terters : je suis le créateur, ou j'ai relevé le défi
  expire_le: string;
  expire: boolean;
  a_joue: boolean;
  mon_score: number | null;
  total: number;
  joues: number;
  joker_pris: boolean;
  items: ItemDuel[] | null; // ce qui me reste à jouer
  joueurs: Joueur[];
  chez_moi: number | null; // terters : mon score sur mon terter (créateur)
  faces: Face[] | null; // terters : mes face-à-face
};

type Phase =
  | "chargement"
  | "introuvable"
  | "invite"
  | "sans-ville"
  | "lancement"
  | "accueil"
  | "question"
  | "scores";

export default function Duel() {
  const { code } = useParams<{ code: string }>();
  const chemin = usePathname();
  const supabase = getSupabaseBrowserClient();

  const [phase, setPhase] = useState<Phase>("chargement");
  const [duel, setDuel] = useState<InfosDuel | null>(null);
  const [index, setIndex] = useState(0);
  const [enCours, setEnCours] = useState(false);
  // Les objets confiés par les personnages : le trésor du duel
  const [tresor, setTresor] = useState<string[]>([]);
  const correction = useCorrectionDuel(supabase, code);
  const reponseDonnee = correction.verdict !== null;
  const bonneReponse = correction.verdict;
  const [erreur, setErreur] = useState<string | null>(null);
  const [vientDeJouer, setVientDeJouer] = useState(false);
  // Joueur connecté sans ville : a-t-il déjà un profil (donc un pseudo) ?
  const [aUnProfil, setAUnProfil] = useState(false);

  // Passe aux questions qui restent, dans l'état où elles ont été laissées
  function commencer(infos: InfosDuel) {
    setIndex(0);
    correction.poser(infos.items?.[0]);
    correction.setJokerPris(infos.joker_pris);
    setPhase("question");
  }

  // jouer : le joueur vient d'appuyer sur « Jouer », on passe aux questions
  async function charger(jouer = false) {
    const { data, error } = await supabase.rpc("get_duel", { p_code: code });
    if (error) {
      setErreur(messageErreur(error));
      return;
    }
    const infos = data as InfosDuel | null;
    if (!infos) {
      setPhase("introuvable");
      return;
    }
    setDuel(infos);
    setErreur(null);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    // Il faut un vrai compte pour relever un défi (le joueur devient l'ami du
    // créateur) ; les invités sans compte ne restent admis que sur les anciennes veillées
    if (!user || (user.is_anonymous && infos.genre !== "veillee")) {
      setPhase("invite");
      return;
    }
    const { data: profil } = await supabase
      .from("profiles")
      .select("city_id")
      .eq("id", user.id)
      .maybeSingle();
    if (!profil?.city_id) {
      setAUnProfil(profil !== null);
      setPhase("sans-ville");
      return;
    }

    const reste = infos.items?.[0];
    if (infos.expire || !reste) {
      setPhase(infos.expire || infos.participe ? "scores" : "accueil");
      return;
    }
    // Une partie commencée reprend où elle en était. Sinon, le créateur joue
    // tout de suite (il invitera ses amis avec son score), sauf à la veillée,
    // où il invite d'abord la tablée. Avant d'aller sur le terter d'un ami, il
    // passe par le tableau, qui dit qui a relevé son défi.
    const chezUnAmi = infos.genre === "terter" && infos.je_suis_createur && !reste.chez_moi;
    const commencee = chezUnAmi ? reste.rang > 1 : infos.joues > 0;
    if (jouer || commencee) commencer(infos);
    else if (!infos.je_suis_createur) setPhase("accueil");
    else if (chezUnAmi) setPhase("scores");
    else if (infos.genre === "veillee") setPhase("lancement");
    else commencer(infos);
  }

  useEffect(() => {
    (async () => {
      await charger();
    })();
    // Une seule fois par défi ouvert
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  async function noterReponse(answer: unknown) {
    if (!duel?.items || reponseDonnee || correction.enCours) return;
    const item = duel.items[index];
    const juste = await correction.noter(item, answer);
    const hote = GUILDE[item.theme ?? item.game_type];
    if (juste && hote) setTresor((t) => (t.includes(hote.objet) ? t : [...t, hote.objet]));
  }

  // La question d'après, ou rien si une manche se termine sur un résultat : le
  // créateur défié par plusieurs amis voit chaque score avant de passer au
  // terter suivant
  function questionSuivante(): ItemDuel | undefined {
    const suivante = duel?.items?.[index + 1];
    const chezUnAmi = duel?.genre === "terter" && duel.je_suis_createur && !duel.items?.[index].chez_moi;
    return chezUnAmi && suivante?.rang === 1 ? undefined : suivante;
  }

  async function suivant() {
    const suivante = questionSuivante();
    if (suivante) {
      setIndex(index + 1);
      correction.poser(suivante);
      return;
    }
    setEnCours(true);
    setVientDeJouer(true);
    await charger();
    setEnCours(false);
  }

  // Relever le défi, ou jouer sa manche. Sur un défi de terters, c'est en le
  // relevant que l'ami fait tirer les questions sur sa ville.
  async function jouer() {
    setEnCours(true);
    setErreur(null);
    const { error } =
      duel?.genre === "terter" && !duel.participe
        ? await supabase.rpc("relever_duel", { p_code: code })
        : { error: null };
    if (error) setErreur(messageErreur(error));
    else await charger(true);
    setEnCours(false);
  }

  function seConnecter(vers: string) {
    memoriserRetour(chemin || `/duel/${code}`);
    window.location.href = vers;
  }

  // Tableau en direct : chacun joue à son rythme, les scores arrivent au fil de
  // l'eau. Une réponse qui revient après « Jouer » est ignorée (enDirect).
  const tableauOuvert = !!duel && !duel.expire && phase === "scores" && !enCours;
  useEffect(() => {
    if (!tableauOuvert) return;
    let enDirect = true;
    const t = setInterval(async () => {
      const { data } = await supabase.rpc("get_duel", { p_code: code });
      if (enDirect && data) setDuel(data as InfosDuel);
    }, 15000);
    return () => {
      enDirect = false;
      clearInterval(t);
    };
  }, [tableauOuvert, supabase, code]);

  // ---------- Duel inconnu ----------
  if (phase === "introuvable") {
    const surVeillee = chemin?.startsWith("/veillee");
    return (
      <main className="mx-auto max-w-lg px-4 py-8 space-y-6 text-center">
        <Titre>{surVeillee ? "Veillée introuvable" : "Défi introuvable"}</Titre>
        <Carte className="space-y-4">
          <p className="text-lg">
            {surVeillee
              ? "Ce lien ne mène à aucune veillée. Vérifie le message reçu, ou lance ta propre veillée !"
              : "Ce lien ne mène à aucun défi. Vérifie le message de ton ami, ou lance ton propre défi !"}
          </p>
          <Bouton
            variante="primaire"
            pleineLargeur
            onClick={() => (window.location.href = "/duel")}
          >
            <Epees className="w-6 h-6" /> Défie tes amis
          </Bouton>
        </Carte>
      </main>
    );
  }

  if (phase === "chargement" || !duel) {
    return (
      <main className="mx-auto max-w-lg px-4 py-8 text-center">
        {erreur ? <p className="text-gueules font-bold">{erreur}</p> : "Chargement du défi…"}
      </main>
    );
  }

  const veillee = duel.genre === "veillee";
  const terter = duel.genre === "terter";
  const titreInvitation = veillee
    ? `${duel.createur} t'invite à la veillée !`
    : `${duel.createur} te défie !`;
  const finie = veillee
    ? "Cette veillée est terminée."
    : "Ce défi est terminé : il durait 7 jours.";

  // ---------- Invitation (pas de compte, ou pas de ville) ----------
  // Un prénom et une ville suffisent : pas besoin de créer de compte
  if (phase === "invite" || phase === "sans-ville") {
    return (
      <main className="mx-auto max-w-lg px-4 py-8 space-y-6 text-center">
        <Titre>{titreInvitation}</Titre>
        <Invitation duel={duel} />
        {duel.expire ? (
          <p className="text-lg font-bold text-gueules">{finie}</p>
        ) : (
          <>
            {phase === "invite" && !veillee ? (
              <>
                <p className="text-lg">
                  Crée ton compte en un instant pour relever le défi. Une seule chance&nbsp;!{" "}
                  {duel.createur} rejoindra tes amis.
                </p>
                <Bouton variante="primaire" pleineLargeur onClick={() => seConnecter("/connexion")}>
                  <Epees className="w-6 h-6" /> Je crée mon compte et je joue
                </Bouton>
              </>
            ) : (
            <RejoindreInvite
              avecPrenom={phase === "invite" || !aUnProfil}
              libelle="À moi de jouer !"
              // Rechargement complet : l'en-tête affiche aussitôt le prénom
              onRejoint={() => window.location.reload()}
            />
            )}
            {phase === "invite" && veillee && (
              <p className="text-base text-sable/70">
                Tu as déjà un compte ?{" "}
                <button className="font-bold underline" onClick={() => seConnecter("/connexion")}>
                  Connecte-toi
                </button>
              </p>
            )}
          </>
        )}
      </main>
    );
  }

  // ---------- Veillée : son créateur invite d'abord la tablée ----------
  if (phase === "lancement") {
    return (
      <main className="mx-auto max-w-lg px-4 py-8 space-y-6 text-center">
        <Titre>Ta veillée est prête !</Titre>
        <Carte className="space-y-3 text-left">
          <p className="text-lg">
            <Lettrine lettre="E" couleur="azur" />
            nvoie le lien à toute la famille : chacun joue les mêmes dix
            questions sur son téléphone, sans créer de compte. Les scores et
            les villes s&apos;affichent ici au fur et à mesure.
          </p>
        </Carte>
        <Partage code={duel.code} score={null} contexte={{ genre: "veillee", ville: duel.ville_createur }} />
        <Bouton
          variante="succes"
          pleineLargeur
          disabled={enCours}
          onClick={jouer}
        >
          Je joue moi aussi
        </Bouton>
      </main>
    );
  }

  // ---------- Un ami invité, avant de jouer ----------
  if (phase === "accueil") {
    return (
      <main className="mx-auto max-w-lg px-4 py-8 space-y-6 text-center">
        <Titre>{titreInvitation}</Titre>
        <Invitation duel={duel} />
        <Bouton
          variante="succes"
          pleineLargeur
          className="anim-respire"
          disabled={enCours}
          onClick={jouer}
        >
          <Epees className="w-6 h-6" /> {enCours ? "Un instant…" : veillee ? "À moi de jouer !" : "Relever le défi"}
        </Bouton>
        {erreur && <p className="text-gueules font-bold">{erreur}</p>}
      </main>
    );
  }

  // ---------- Les questions ----------
  if (phase === "question" && duel.items?.[index]) {
    const item = duel.items[index];
    const hote = GUILDE[item.theme ?? item.game_type];
    return (
      <main className="mx-auto max-w-lg px-4 py-8 space-y-6">
        <Feuillets total={item.sur} courant={item.rang - 1} />
        <Titre niveau={2}>
          {terter
            ? `Chez ${item.chez_moi ? "toi" : item.hote}, ${aVille(item.ville ?? "")}`
            : `${veillee ? "Veillée" : "Défi"} · feuillet ${item.rang} sur ${item.sur}`}
        </Titre>
        <div key={item.id} className="anim-page">
          <Carte
            className={`space-y-4 ${
              reponseDonnee ? (bonneReponse ? "anim-halo border-sinople" : "anim-secousse border-gueules") : ""
            }`}
          >
            <HoteEpreuve key={item.id} hote={hote} reponseDonnee={reponseDonnee} bonneReponse={bonneReponse} />
            <Epreuve
              item={item}
              onValider={noterReponse}
              desactive={reponseDonnee || correction.enCours}
              verdict={correction.verdict}
              rate={correction.rate}
              eliminees={correction.eliminees}
              onJoker={correction.jokerPris ? undefined : () => correction.joker(item)}
            />
            {correction.echec && (
              <div className="space-y-2 text-center">
                <p className="text-gueules font-bold">{correction.echec.message}</p>
                <Bouton variante="secondaire" pleineLargeur onClick={() => noterReponse(correction.echec?.answer)}>
                  Renvoyer ma réponse
                </Bouton>
              </div>
            )}
            {reponseDonnee && (
              <>
                <Verdict
                  juste={bonneReponse === true}
                  points={correction.points}
                  recompense={hote ? `${hote.nom} te confie ${hote.objet}` : undefined}
                />
                {correction.explication && (
                  <div className="chronique glose">
                    <strong className="font-cinzel not-italic">
                      <span className="rubrique" aria-hidden="true">¶ </span>Selon la Chronique…
                    </strong>{" "}
                    {correction.explication}
                  </div>
                )}
                {erreur && <p className="text-gueules font-bold text-center">{erreur}</p>}
                <Bouton variante="primaire" pleineLargeur onClick={suivant} disabled={enCours}>
                  {questionSuivante()
                    ? "Tourner la page"
                    : enCours
                      ? "Le sceau se pose…"
                      : "Voir les scores"}
                </Bouton>
              </>
            )}
          </Carte>
        </div>
      </main>
    );
  }

  // ---------- Tableau des scores ----------
  if (terter) {
    // Le lien reste ouvert 7 jours : le créateur peut inviter d'autres amis
    const lienOuvert = duel.je_suis_createur && new Date(duel.expire_le) > new Date();
    return (
      <TableauTerters
        faces={duel.faces ?? []}
        scoreChezMoi={duel.chez_moi}
        expire={duel.expire}
        participe={duel.participe}
        aJouer={duel.items?.[0]}
        onJouer={jouer}
        vientDeJouer={vientDeJouer}
        partage={
          lienOuvert && (
            <Partage
              code={duel.code}
              score={{ score: duel.chez_moi ?? 0, total: duel.total }}
              contexte={{ genre: "terter", ville: duel.ville_createur }}
            />
          )
        }
      />
    );
  }
  return <TableauDuel duel={duel} vientDeJouer={vientDeJouer} tresor={tresor} />;
}

// Qui a lancé le duel, et qui a déjà joué (sans les scores, pour le suspense)
function Invitation({ duel }: { duel: InfosDuel }) {
  const autres = duel.joueurs.filter((j) => !j.moi);
  return (
    <Carte className="space-y-3 text-left">
      {duel.genre === "veillee" ? (
        <p className="text-lg">
          <Lettrine lettre="D" couleur="azur" />
          ix questions sur les Noëls de nos régions, les mêmes pour toute la
          tablée. Chacun joue sur son téléphone et défend sa ville
          {duel.ville_createur ? ` : ${duel.createur} défend ${duel.ville_createur}` : ""}.
          Quelle ville l&apos;emportera ?
        </p>
      ) : duel.genre === "terter" ? (
        <p className="text-lg">
          <Lettrine lettre="C" couleur="azur" />
          inq questions sur son terter, {duel.ville_createur}, puis cinq sur le
          tien. {duel.createur} répond aux mêmes&nbsp;: le meilleur total l&apos;emporte&nbsp;!
        </p>
      ) : (
        <p className="text-lg">
          <Lettrine lettre="D" couleur="azur" />
          ix épreuves sur la France, les mêmes pour tout le monde. Joue quand tu
          veux&nbsp;: le meilleur score l&apos;emporte&nbsp;!
        </p>
      )}
      {autres.length > 0 && (
        <p className="note-ancienne text-base text-sable/80 clear-both pt-1">
          Déjà joué : {autres.map((j) => j.pseudo).join(", ")}
        </p>
      )}
    </Carte>
  );
}

// Défier un ami : un seul bouton, qui ouvre le partage du téléphone (WhatsApp,
// SMS, Messenger…) avec un message prêt. Sans partage natif (ordinateur), le
// lien est copié et WhatsApp / SMS apparaissent en secours.
function Partage({ code, score, contexte = {} }: { code: string; score: ScoreInvitation; contexte?: Contexte }) {
  const veillee = contexte.genre === "veillee";
  const [message, setMessage] = useState<string | null>(null);
  const [secours, setSecours] = useState(false);
  return (
    <div className="space-y-3">
      <Bouton
        variante="primaire"
        pleineLargeur
        className="anim-respire"
        onClick={async () => {
          const r = await partagerDuel(code, score, contexte);
          if (r === "copie" || r === "echec") setSecours(true);
          setMessage(
            r === "copie"
              ? "Lien copié ! Colle-le dans un message, ou choisis :"
              : r === "echec"
                ? "Envoie le défi par :"
                : null
          );
        }}
      >
        <Epees className="w-6 h-6" /> {veillee ? "Inviter la famille" : "Défier mes amis"}
      </Bouton>
      <p className="text-base text-sable/70">
        {veillee
          ? "Envoie le lien sur le groupe WhatsApp de la famille, ou à chacun par SMS."
          : contexte.genre === "terter"
            ? "Un même lien sert à plusieurs amis : chacun t'affronte sur son terter."
            : "Ils recevront un lien pour jouer les mêmes défis, une seule fois chacun."}
      </p>
      {message && (
        <p className="font-bold text-sinople" role="status">
          {message}
        </p>
      )}
      {secours && (
        <div className="grid grid-cols-2 gap-3">
          <a href={lienWhatsApp(code, score, contexte)} target="_blank" rel="noopener noreferrer" className="choix justify-center" style={{ animation: "none" }}>
            WhatsApp
          </a>
          <a href={lienSms(code, score, contexte)} className="choix justify-center" style={{ animation: "none" }}>
            SMS
          </a>
        </div>
      )}
    </div>
  );
}

// Le classement du duel, une fois joué (ou terminé)
function TableauDuel({ duel, vientDeJouer, tresor }: { duel: InfosDuel; vientDeJouer: boolean; tresor: string[] }) {
  const moi = duel.joueurs.find((j) => j.moi);
  const veillee = duel.genre === "veillee";
  const meilleurAutre = Math.max(-1, ...duel.joueurs.filter((j) => !j.moi).map((j) => j.score ?? -1));
  const verdict = !moi
    ? { texte: "Défi terminé", classe: "" }
    : meilleurAutre < 0
      ? { texte: veillee ? "En attente de la famille" : "En attente de tes amis", classe: "banderole-azur" }
      : (moi.score ?? 0) > meilleurAutre
        ? { texte: "Victoire !", classe: "banderole-sinople" }
        : (moi.score ?? 0) < meilleurAutre
          ? { texte: "Défaite…", classe: "" }
          : { texte: "Égalité !", classe: "banderole-azur" };
  const victoire = verdict.classe === "banderole-sinople";

  return (
    <main className="mx-auto max-w-lg overflow-x-clip px-4 py-8 space-y-6 text-center">
      <div className="relative">
        {victoire && vientDeJouer && <Eclats className="left-1/2 top-1/2" nombre={20} portee={150} />}
        <h1 className="font-cinzel font-bold text-3xl md:text-4xl">
          <span className={`banderole ${verdict.classe}`}>{verdict.texte}</span>
        </h1>
      </div>

      {moi && (
        <p className="text-xl">
          Ton score :{" "}
          <strong className="font-cinzel text-3xl text-sinople">
            {vientDeJouer ? <Compteur valeur={moi.score ?? 0} /> : moi.score}
          </strong>{" "}
          / {duel.total}
        </p>
      )}
      {vientDeJouer && <Tresor objets={tresor} />}
      {vientDeJouer && !duel.je_suis_createur && (
        <p className="text-lg">
          <strong>{duel.createur}</strong> fait maintenant partie de tes amis.
        </p>
      )}
      {!moi && duel.expire && (
        <p className="text-lg text-gueules font-bold">
          {veillee ? "Cette veillée est terminée." : "Ce défi est terminé : il durait 7 jours."}
        </p>
      )}

      <Carte className="space-y-3 text-left">
        {victoire && <Sceau className="absolute -top-7 -right-3 w-20 h-20 anim-sceau" />}
        <p className="font-cinzel font-bold text-lg">
          <span className="rubrique" aria-hidden="true">¶ </span>
          {veillee
            ? duel.je_suis_createur
              ? "Ta veillée"
              : `La veillée de ${duel.createur}`
            : duel.je_suis_createur
              ? "Ton défi"
              : `Le défi de ${duel.createur}`}
        </p>
        <ol className="space-y-2">
          {duel.joueurs.map((j, i) => (
            <li
              key={`${j.pseudo}-${i}`}
              className={`flex items-center gap-3 rounded-lg border-2 px-3 py-2 ${
                j.moi ? "border-or bg-or/20" : "border-sable/20 bg-parchemin-2/60"
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border-2 border-sable font-cinzel font-black ${
                  i === 0 && j.score !== null ? "bg-or text-sable" : "bg-parchemin text-sable"
                }`}
                aria-label={`Rang ${i + 1}`}
              >
                {chiffreRomain(i + 1)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold truncate">
                  {j.pseudo}
                  {j.moi && " (toi)"}
                </span>
                {j.ville && <span className="block text-sm text-sable/60 truncate">{j.ville}</span>}
              </span>
              <span className="font-cinzel font-black text-xl text-sinople">
                {j.score ?? "?"}
              </span>
            </li>
          ))}
        </ol>
        {meilleurAutre < 0 && moi && (
          <p className="text-base text-sable/70">
            {veillee
              ? "Personne d'autre n'a encore joué : invite la famille, les scores arriveront ici tout seuls."
              : "Personne d'autre n'a encore joué : envoie le lien à tes amis, leurs scores arriveront ici tout seuls."}
          </p>
        )}
      </Carte>

      {veillee && <ObjectifCommun duel={duel} />}
      <ClassementVilles joueurs={duel.joueurs} />

      {!duel.expire && (
        <Partage
          code={duel.code}
          score={moi?.score != null ? { score: moi.score, total: duel.total } : null}
          contexte={{ genre: duel.genre, ville: moi?.ville }}
        />
      )}

      <Bouton
        variante="secondaire"
        pleineLargeur
        onClick={() => (window.location.href = "/duel")}
      >
        Mes défis
      </Bouton>
    </main>
  );
}

// La bataille des villes : chaque ville marque la moyenne de ses joueurs
// (une tablée de quatre Lyonnais ne gagne pas juste parce qu'ils sont
// plus nombreux). Affichée dès que deux villes s'affrontent.
function ClassementVilles({ joueurs }: { joueurs: Joueur[] }) {
  const parVille = new Map<string, { total: number; nb: number }>();
  for (const j of joueurs) {
    if (j.score === null || !j.ville) continue;
    const v = parVille.get(j.ville) ?? { total: 0, nb: 0 };
    v.total += j.score;
    v.nb += 1;
    parVille.set(j.ville, v);
  }
  if (parVille.size < 2) return null;
  const villes = [...parVille.entries()]
    .map(([nom, v]) => ({ nom, moyenne: Math.round(v.total / v.nb), nb: v.nb }))
    .sort((a, b) => b.moyenne - a.moyenne);
  const egalite = villes[0].moyenne === villes[1].moyenne;

  return (
    <Carte className="space-y-3 text-left">
      <p className="font-cinzel font-bold text-lg">
        <span className="rubrique" aria-hidden="true">¶ </span>
        La bataille des villes
      </p>
      <p className="text-lg font-bold text-center">
        {egalite ? "Égalité entre les villes en tête !" : `${villes[0].nom} l'emporte !`}
      </p>
      <ol className="space-y-2">
        {villes.map((v, i) => (
          <li
            key={v.nom}
            className={`flex items-center gap-3 rounded-lg border-2 px-3 py-2 ${
              i === 0 && !egalite ? "border-or bg-or/20" : "border-sable/20 bg-parchemin-2/60"
            }`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border-2 border-sable bg-parchemin font-cinzel font-black">
              {chiffreRomain(i + 1)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold truncate">{v.nom}</span>
              <span className="block text-sm text-sable/60">
                {v.nb} joueur{v.nb > 1 ? "s" : ""}
              </span>
            </span>
            <span className="font-cinzel font-black text-xl text-sinople">{v.moyenne}</span>
          </li>
        ))}
      </ol>
      <p className="text-sm text-sable/60">Points moyens par joueur de chaque ville.</p>
    </Carte>
  );
}

// Veillée : un objectif à atteindre tous ensemble, 70 % des points
// possibles de toute la tablée, pour que chacun joue aussi pour les autres
function ObjectifCommun({ duel }: { duel: InfosDuel }) {
  const joues = duel.joueurs.filter((j) => j.score !== null);
  if (joues.length === 0) return null;
  const cumul = joues.reduce((t, j) => t + (j.score ?? 0), 0);
  const objectif = Math.round((duel.total * joues.length * 0.7) / 10) * 10;
  return (
    <Carte className="space-y-3 text-left">
      <p className="font-cinzel font-bold text-lg">
        <span className="rubrique" aria-hidden="true">¶ </span>L&apos;objectif de la tablée
      </p>
      <p className="text-lg">
        Ensemble, vous avez <strong>{cumul}</strong> points sur les <strong>{objectif}</strong> visés.
      </p>
      <div
        className="h-5 rounded-full border-2 border-sable bg-parchemin-2 overflow-hidden"
        role="progressbar"
        aria-label="Objectif de la tablée"
        aria-valuemin={0}
        aria-valuemax={objectif}
        aria-valuenow={Math.min(cumul, objectif)}
      >
        <div className="h-full bg-sinople" style={{ width: `${Math.min(100, (cumul / Math.max(objectif, 1)) * 100)}%` }} />
      </div>
      <p className="font-bold">
        {cumul >= objectif
          ? "Objectif atteint : joyeux Noël à toute la tablée !"
          : "Pas encore : chaque joueur de plus vous en rapproche !"}
      </p>
    </Carte>
  );
}
