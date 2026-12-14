import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { SessionExpiredDemo } from "@/components/dev/session-expired-demo";
import { DesignSystemShowcase } from "@/components/dev/showcase";

type Props = { params: Promise<{ locale: string }> };

/** The design-system showcase (issue #9): every primitive in every state. Never served in production. */
export default async function DevPage({ params }: Props) {
  if (process.env.NODE_ENV === "production") notFound();
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <>
      <DesignSystemShowcase />
      <SessionExpiredDemo />
    </>
  );
}
