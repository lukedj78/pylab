import type { ReactNode } from "react";
import { Button, Text } from "react-email";

/** The one call to action of an email: cyan, dark text, as the app's primary button. */
export function CtaButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Button
      href={href}
      className="box-border rounded-control bg-primary px-[24px] py-[12px] text-center text-label font-medium text-on-primary no-underline"
    >
      {children}
    </Button>
  );
}

/** A numbered step: a small mono number on a pale cyan chip, a bold title and a line under it. */
export function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} className="mt-[16px]">
      <tbody>
        <tr>
          <td width={40} valign="top">
            <Text className="m-0 h-[28px] w-[28px] rounded-[6px] bg-brand-soft text-center font-mono text-small font-bold leading-[28px] text-link">
              {n}
            </Text>
          </td>
          <td valign="top">
            <Text className="m-0 text-label font-bold text-on-surface">{title}</Text>
            <Text className="m-0 text-label text-on-surface-strong">{children}</Text>
          </td>
        </tr>
      </tbody>
    </table>
  );
}
