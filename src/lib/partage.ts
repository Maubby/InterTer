import type { Metadata } from "next";

// L'aperçu d'une page quand on partage son lien (Facebook, WhatsApp…)
export function partage(titre: string, description: string, image: string): Metadata {
  const titreComplet = `${titre} sur Interter`;
  return {
    title: titre,
    description,
    openGraph: {
      type: "website",
      locale: "fr_FR",
      siteName: "Interter",
      title: titreComplet,
      description,
      images: [
        {
          url: image,
          width: 1200,
          height: 630,
          alt: `Une grenouille joue du luth devant la carte de France, avec des chevaliers, un camembert et une baguette : ${titre}`,
        },
      ],
    },
    twitter: { card: "summary_large_image" },
  };
}
