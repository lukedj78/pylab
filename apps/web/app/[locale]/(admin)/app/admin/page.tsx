import { redirect } from "@/i18n/navigation";

type Props = { params: Promise<{ locale: string }> };

/** /app/admin is no page of its own: the first section is Users. */
export default async function AdminIndex({ params }: Props) {
  const { locale } = await params;
  return redirect({ href: "/app/admin/users", locale });
}
