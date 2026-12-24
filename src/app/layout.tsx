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

const titre = "Interter : fais gagner ta ville !";
const description =
  "5 questions par jour, gratuit. Chaque bonne réponse fait grimper ta ville au classement des villes de France. Tu viens la défendre ?";

export const metadata: Metadata = {
  // shortcut: adresse du site de test, à changer quand InterTer aura son domaine
  metadataBase: new URL("https://integration.geo-gaming.com"),
  title: {
    default: titre,
    template: "%s — Interter",
  },
  description,
  applicationName: "Interter",
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "Interter",
    title: titre,
    description,
    images: [{ url: "/logo/partage.jpg", width: 1200, height: 630, alt: "Une grenouille joue du luth devant la carte de France, avec des chevaliers, un escargot, un camembert et une baguette : fais gagner ta ville !" }],
  },
  twitter: { card: "summary_large_image" },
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
