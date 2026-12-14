import type { ReactNode } from "react";
import { Body, Container, Head, Heading, Hr, Html, Preview, Section, Tailwind, Text } from "react-email";
import { theme } from "./_theme.ts";

export type LayoutCopy = {
  /** The wordmark, as the app's header shows it: PyLab has no logo image: the `>_` chip is a styled span, so the email loads nothing remote. */
  brand: string;
  /** Under the rule in every footer. */
  tagline: string;
};

export type EmailLayoutProps = {
  locale: string;
  /** The inbox preview line. */
  preview: string;
  heading: string;
  /** Why the person gets this email. */
  footer: ReactNode;
  layout: LayoutCopy;
  children: ReactNode;
};

/** One frame for every PyLab email: wordmark, heading, body, rule and footer, on a slate page. */
export function EmailLayout({ locale, preview, heading, footer, layout, children }: EmailLayoutProps) {
  return (
    <Html lang={locale}>
      <Tailwind config={theme}>
        <Head />
        <Preview>{preview}</Preview>
        <Body lang={locale} className="m-0 bg-surface font-sans text-on-surface">
          <Container className="mx-auto my-[40px] w-full max-w-email max-sm:my-0 rounded-card border border-solid border-outline bg-surface-raised max-sm:rounded-none max-sm:border-0">
            <Section className="px-[32px] pt-[32px] max-sm:px-[20px]">
              <Text className="m-0 font-mono text-brand font-bold text-on-surface">
                <span className="inline-block rounded-[6px] bg-ink px-[6px] text-[13px] text-primary">&gt;_</span>
                &nbsp;{layout.brand}
              </Text>
            </Section>
            <Section className="px-[32px] pt-[40px] max-sm:px-[20px]">
              <Heading as="h1" className="m-0 text-heading font-bold tracking-[-0.02em]">
                {heading}
              </Heading>
            </Section>
            <Section className="px-[32px] pt-[24px] pb-[32px] max-sm:px-[20px]">{children}</Section>
            <Hr className="m-0" style={{ borderTop: "1px solid #e2e8f0" }} />
            <Section className="px-[32px] pt-[20px] pb-[32px] max-sm:px-[20px]">
              <Text className="m-0 text-small text-on-surface-muted">{footer}</Text>
              <Text className="m-0 mt-[8px] text-small text-on-surface-muted">{layout.tagline}</Text>
            </Section>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
