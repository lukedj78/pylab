import { notFound } from "next/navigation";

/** Any unknown path under a locale renders that locale's not-found page (next-intl's documented setup). */
export default function CatchAll() {
  notFound();
}
