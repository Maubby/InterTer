import { partage } from "@/lib/partage";

export const metadata = partage(
  "Défis",
  "Un lien, dix épreuves, un classement. Tes amis jouent sans créer de compte. Qui connaît le mieux la France ?",
  "/logo/partage-defis.jpg"
);

export default function Page({ children }: { children: React.ReactNode }) {
  return children;
}
