import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LinkButton } from "@/components/pylab/link-button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Landing" });
  return { title: { absolute: `PyLab · ${t("title")}` } };
}

/**
 * A1, the beta landing: what PyLab is, that it is by invitation, and the two ways in (sign in, I have an invite). No
 * prices, no plans: billing is hidden in the beta.
 */
export default async function Landing({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Landing");
  const points = [t("point1"), t("point2"), t("point3")];
  const fn = t("code.fn");

  return (
    <div className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-4 pt-6 pb-12 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:gap-16 lg:px-16 lg:py-16">
      <section className="flex flex-col gap-6">
        <Badge variant="info" shape="square" className="self-stretch font-mono text-[11px] tracking-[0.1em] uppercase">
          {t("eyebrow")}
        </Badge>
        <h1 className="text-[34px] leading-[1.15] font-bold tracking-[-0.03em] text-foreground sm:text-heading-lg">
          {t("title")}
        </h1>
        <p className="text-subheading font-normal text-muted-foreground">{t("lead")}</p>
        <ul className="flex flex-col gap-3">
          {points.map((point) => (
            <li key={point} className="flex items-start gap-3 text-body text-foreground">
              <span aria-hidden="true" className="mt-2.5 size-2 flex-none rounded-full bg-brand" />
              {point}
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-3 sm:flex-row">
          <LinkButton href="/sign-in" variant="brand" size="lg" className="w-full sm:w-auto">
            {t("signIn")}
          </LinkButton>
          <LinkButton href="/invite" variant="secondary" size="lg" className="w-full sm:w-auto">
            {t("haveInvite")}
          </LinkButton>
        </div>
        <p className="text-caption text-subtle-foreground">{t("inviteOnly")}</p>
      </section>

      <Card aria-hidden="true" className="gap-0 p-0 shadow-popup">
        <pre className="overflow-x-auto px-6 pt-6 pb-4 font-mono text-sm leading-[1.8] text-foreground">
          <code className="flex flex-col">
            <span>
              <span className="text-violet">def</span> <span className="text-link">{fn}</span>({t("code.arg")}):
            </span>
            <span>
              {"    "}
              <span className="text-violet">return</span> <span className="text-success">{t("code.template")}</span>
            </span>
            <span className="min-h-[1.8em]" />
            <span>
              print({fn}(<span className="text-success">"Ada"</span>))
            </span>
          </code>
        </pre>
        <div className="mx-6 border-t border-border-muted py-4 font-mono text-sm text-success">
          ✓ {t("code.output")}
        </div>
      </Card>
    </div>
  );
}
