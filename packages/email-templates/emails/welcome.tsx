import { Text } from "react-email";
import { EmailLayout, type LayoutCopy } from "./_layout.tsx";
import { CtaButton, Step } from "./_parts.tsx";

export type WelcomeEmailProps = {
  locale: string;
  /** The placement test (B1) on the app's public origin. */
  url: string;
  layout: LayoutCopy;
  copy: {
    preview: string;
    heading: string;
    greeting: string;
    intro: string;
    steps: { title: string; body: string }[];
    cta: string;
    footer: string;
  };
};

/** Sent once, when the account is created: beta access is free, and the first step is the placement test. */
export default function WelcomeEmail({ locale, url, layout, copy }: WelcomeEmailProps) {
  return (
    <EmailLayout locale={locale} preview={copy.preview} heading={copy.heading} footer={copy.footer} layout={layout}>
      <Text className="m-0 text-body">{copy.greeting}</Text>
      <Text className="m-0 mt-[16px] text-body text-on-surface-strong">{copy.intro}</Text>
      {copy.steps.map((step, i) => (
        <Step key={step.title} n={i + 1} title={step.title}>
          {step.body}
        </Step>
      ))}
      <Text className="m-0 mt-[24px]">
        <CtaButton href={url}>{copy.cta}</CtaButton>
      </Text>
    </EmailLayout>
  );
}

WelcomeEmail.PreviewProps = {
  locale: "it",
  url: "https://pylab.app/it/app/placement",
  layout: { brand: "PyLab", tagline: "PyLab · Python, un passo alla volta" },
  copy: {
    preview: "Il tuo account è pronto. Si comincia con un test di 20 minuti.",
    heading: "Benvenuto in PyLab",
    greeting: "Ciao Luca,",
    intro: "Il tuo account è pronto. Ecco come si comincia:",
    steps: [
      { title: "Test d’ingresso", body: "20 minuti per capire da dove partire." },
      { title: "Il tuo percorso", body: "Moduli e lezioni scelti sul tuo livello." },
      { title: "Una lezione al giorno", body: "Un concetto, tre esercizi, un controllo." },
    ],
    cta: "Fai il test d’ingresso",
    footer: "Hai ricevuto questa email perché hai creato un account PyLab con luca@esempio.it.",
  },
} satisfies WelcomeEmailProps;
