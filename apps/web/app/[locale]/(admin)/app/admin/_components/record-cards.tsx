import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

/**
 * A table row as a card on a phone (I3-phone, I4-phone): one line per column, the label at the start and the value at
 * the end. Ids and model names never break inside a word. Shown below `md`; the table is hidden there.
 */
export function RecordCard({
  lines,
  "data-testid": testId,
}: {
  lines: { label: string; value: ReactNode; mono?: boolean }[];
  "data-testid"?: string;
}) {
  return (
    <Card size="sm" data-testid={testId} className="gap-0">
      <dl className="m-0 flex flex-col gap-2">
        {lines.map((line) => (
          <div key={line.label} className="flex items-baseline justify-between gap-4">
            <dt className="text-sm text-muted-foreground">{line.label}</dt>
            <dd
              className={
                line.mono
                  ? "m-0 font-mono text-sm whitespace-nowrap"
                  : "m-0 text-end text-sm text-foreground [overflow-wrap:anywhere]"
              }
            >
              {line.value}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export function RecordCards({ children, "data-testid": testId }: { children: ReactNode; "data-testid"?: string }) {
  return (
    <div className="mb-4 flex flex-col gap-3 md:hidden" data-testid={testId}>
      {children}
    </div>
  );
}
