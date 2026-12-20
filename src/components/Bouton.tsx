// Boutons officiels Interter, à la manière de l'enluminure peinte : gros
// (cible senior), fond de pigment, trait d'encre et filet d'or intérieur
// (.mq-appel, globals.css). Texte clair sur pigment — jamais d'or sur rouge.

type Variante = "primaire" | "succes" | "enigme" | "ocre" | "secondaire";

const pigments: Record<Variante, string> = {
  primaire: "mq-vermillon",
  succes: "mq-vert-de-gris",
  enigme: "mq-outremer",
  ocre: "mq-ocre",
  secondaire: "mq-velin",
};

export function Bouton({
  variante = "primaire",
  pleineLargeur = false,
  className = "",
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: Variante;
  pleineLargeur?: boolean;
}) {
  return (
    <button
      className={`
        mq-appel gap-2 min-h-[56px] px-6 py-3
        touch-manipulation select-none
        disabled:opacity-50 disabled:pointer-events-none
        ${pigments[variante]} ${pleineLargeur ? "w-full" : ""} ${className}
      `}
      {...props}
    >
      {children}
    </button>
  );
}
