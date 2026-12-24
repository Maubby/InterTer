import { partage } from "@/lib/partage";

export const metadata = partage(
  "Essaie le jeu",
  "3 épreuves pour te lancer, sans créer de compte. On va voir si tu connais bien la France !",
  "/logo/partage-essai.jpg"
);

export default function Page({ children }: { children: React.ReactNode }) {
  return children;
}
