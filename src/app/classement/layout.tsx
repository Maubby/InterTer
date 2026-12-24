import { partage } from "@/lib/partage";

export const metadata = partage(
  "Le classement des villes",
  "Chaque bonne réponse fait monter une commune. Où en est ta ville ?",
  "/logo/partage-classement.jpg"
);

export default function Page({ children }: { children: React.ReactNode }) {
  return children;
}
