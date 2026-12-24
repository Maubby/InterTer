import type { Metadata, Viewport } from "next";
import { Cinzel, Nunito, Texturina } from "next/font/google";
import Header from "@/components/Header";
import "./globals.css";

// Typographies officielles, self-hostées par next/font (aucune requête Google au runtime)
const cinzel = Cinzel({
  subsets: ["latin"],
  weight: ["400", "700", "900"],
  variable: "--cinzel-font",
});

const nunito = Nunito({
  subsets: ["latin"],
  weight: ["400", "700", "900"],
  variable: "--nunito-font",
});

// Gothique lisible pour les titres de la maquette « enluminure peinte »
const texturina = Texturina({
  subsets: ["latin"],
  weight: ["500", "700", "900"],
  style: ["normal", "italic"],
  variable: "--texturina-font",
});

export const metadata: Metadata = {
  title: {
    default: "Interter — Fais briller ton terter",
    template: "%s — Interter",
  },
  description:
    "Chaque jour, une Quête du Jour pour défendre ta ville face à toute la France. Quiz, devinettes et énigmes : fais briller ton terroir !",
  applicationName: "Interter",
};

export const viewport: Viewport = {
  themeColor: "#c8102e",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" className={`${cinzel.variable} ${nunito.variable} ${texturina.variable}`}>
      {/* suppressHydrationWarning : les extensions navigateur (ex. ColorZilla)
          modifient le <body> avant React ; on ignore ces différences cosmétiques. */}
      <body className="font-sans antialiased min-h-dvh" suppressHydrationWarning>
        <Header />
        {/* pt-10 : place pour la frise enluminée qui borde l'en-tête.
            overflow-x-clip : les éclats d'une victoire ne doivent pas élargir la page. */}
        <div className="pt-10 overflow-x-clip">{children}</div>
      </body>
    </html>
  );
}
