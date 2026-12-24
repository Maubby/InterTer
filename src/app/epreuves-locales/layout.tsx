import { partage } from "@/lib/partage";

export const metadata = partage(
  "Les épreuves de ta ville",
  "Des questions sur ta commune et ses environs. Tu la connais vraiment bien ?",
  "/logo/partage-epreuves.jpg"
);

export default function Page({ children }: { children: React.ReactNode }) {
  return children;
}
