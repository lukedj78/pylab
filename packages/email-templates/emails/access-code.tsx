import { Section, Text } from "react-email";
import { EmailLayout, type LayoutCopy } from "./_layout.tsx";
import { previewProps } from "./_preview.ts";

export type AccessCodeEmailProps = {
  locale: string;
  code: string;
  layout: LayoutCopy;
  copy: {
    preview: string;
    heading: string;
    greeting: string;
    intro: string;
    validity: string;
    ignore: string;
    footer: string;
  };
};

/**
 * The six-digit access code: the way in without a passkey, and the first sign-in of a new account. No link and no
 * button: the code is typed on the page that asked for it (A3), so a forwarded or scanned email opens nothing.
 */
export default function AccessCodeEmail({ locale, code, layout, copy }: AccessCodeEmailProps) {
  return (
    <EmailLayout locale={locale} preview={copy.preview} heading={copy.heading} footer={copy.footer} layout={layout}>
      <Text className="m-0 text-body">{copy.greeting}</Text>
      <Text className="m-0 mt-[16px] text-body text-on-surface-strong">{copy.intro}</Text>
      <Section className="mt-[24px] rounded-control bg-surface-sunken px-[24px] py-[28px] text-center">
        <Text className="m-0 font-mono text-code tracking-[0.18em] text-on-surface">{code}</Text>
        <Text className="m-0 mt-[8px] text-small text-on-surface-strong">{copy.validity}</Text>
      </Section>
      <Text className="m-0 mt-[24px] text-body text-on-surface-muted">{copy.ignore}</Text>
    </EmailLayout>
  );
}

AccessCodeEmail.PreviewProps = previewProps("481902") satisfies AccessCodeEmailProps;
