import { Text } from "react-email";
import { EmailLayout, type LayoutCopy } from "./_layout.tsx";
import { CtaButton } from "./_parts.tsx";

export type BetaInviteEmailProps = {
  locale: string;
  /** The one-time link: /{locale}/invite/{code} on the app's public origin. */
  url: string;
  layout: LayoutCopy;
  copy: {
    preview: string;
    heading: string;
    greeting: string;
    intro: string;
    cta: string;
    validity: string;
    fallback: string;
    footer: string;
  };
};

/** An admin's invitation to the beta (I2): what PyLab is, one button, and how long the link works. */
export default function BetaInviteEmail({ locale, url, layout, copy }: BetaInviteEmailProps) {
  return (
    <EmailLayout locale={locale} preview={copy.preview} heading={copy.heading} footer={copy.footer} layout={layout}>
      <Text className="m-0 text-body">{copy.greeting}</Text>
      <Text className="m-0 mt-[16px] text-body text-on-surface-strong">{copy.intro}</Text>
      <Text className="m-0 mt-[24px]">
        <CtaButton href={url}>{copy.cta}</CtaButton>
      </Text>
      <Text className="m-0 mt-[24px] text-body text-on-surface-muted">{copy.validity}</Text>
      <Text className="m-0 mt-[16px] text-small text-on-surface-muted">
        {copy.fallback}
        <br />
        <span className="break-all font-mono text-link">{url}</span>
      </Text>
    </EmailLayout>
  );
}

BetaInviteEmail.PreviewProps = {
  locale: "it",
  url: "https://pylab.app/it/invite/7Hk2x9Qa",
  layout: { brand: "PyLab", tagline: "PyLab · Python, un passo alla volta" },
  copy: {
    preview: "Sei invitato alla beta di PyLab, gratis.",
    heading: "Sei invitato a PyLab",
    greeting: "Ciao,",
    intro: "Sei stato invitato a provare PyLab.",
    cta: "Accetta l’invito",
    validity: "Il link vale 14 giorni e si usa una volta sola.",
    fallback: "Se il pulsante non funziona, copia questo indirizzo nel browser:",
    footer: "Hai ricevuto questa email perché è stato creato un invito per mario@esempio.it.",
  },
} satisfies BetaInviteEmailProps;
