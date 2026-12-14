import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";

/**
 * One card of the account page (board F1): a small spaced label with its rule (Profile, Sign-in, Beta access, Your data)
 * and the card's content under it. A `section` named by its label, so each part is a landmark for screen readers.
 */
export function AccountSection({
  id,
  title,
  children,
  className,
}: {
  id: string;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card render={<section aria-labelledby={`${id}-title`} />} size="sm" className={cn("gap-3", className)}>
      <h2
        id={`${id}-title`}
        className="m-0 border-b border-border-muted pb-1 font-mono text-caption font-label uppercase tracking-[0.18em] text-muted-foreground"
      >
        {title}
      </h2>
      {children}
    </Card>
  );
}

/** The rows of a section, a rule between each: a label at the start, its value or control at the end. */
export function AccountRows({ children }: { children: ReactNode }) {
  return <dl className="m-0 flex flex-col divide-y divide-border-muted">{children}</dl>;
}

export function AccountRow({
  label,
  children,
  testId,
  breakAll = false,
}: {
  label: ReactNode;
  children: ReactNode;
  testId?: string;
  /** A long unbroken value (an email address) may break anywhere rather than overflow a phone's width. */
  breakAll?: boolean;
}) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2" data-testid={testId}>
      <dt className="text-body text-foreground">{label}</dt>
      <dd className={cn("m-0 min-w-0 text-body text-muted-foreground", breakAll && "break-all")}>{children}</dd>
    </div>
  );
}
