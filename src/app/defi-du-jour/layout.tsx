import { partage } from "@/lib/partage";

export const metadata = partage(
  "La Quête du Jour",
  "5 épreuves, les mêmes pour toute la France. Tes points comptent ×5 pour ta ville. Tu joues aujourd'hui ?",
  "/logo/partage-quete.jpg"
);

export default function Page({ children }: { children: React.ReactNode }) {
  return children;
}
