// The parts every screen of area A shares, composed from the kit: the heading over the card, the card itself, and the
// notice under it (an error the person can act on, or a confirmation).
import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";

export function AuthHeading({ title, lead }: { title: string; lead?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-heading-sm font-bold text-foreground sm:text-[28px] sm:leading-[1.25]">{title}</h1>
      {lead && <p className="text-body text-muted-foreground">{lead}</p>}
    </div>
  );
}

export function AuthCard({ children, className }: { children: ReactNode; className?: string }) {
  return <Card className={cn("gap-4 p-6", className)}>{children}</Card>;
}

/** Announced as it appears. */
export function AuthNotice({ tone, children }: { tone: "error" | "success"; children: ReactNode }) {
  return (
    <Alert variant={tone === "error" ? "destructive" : "success"} appearance="soft-tone" size="sm" live>
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}

/** The column the screens of area A sit in: centred, 440px wide on a computer, full width on a phone. */
export function AuthColumn({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col px-4 pt-6 pb-10 sm:items-center sm:justify-center sm:pt-0 sm:pb-24">
      <div className="flex w-full flex-col gap-6 sm:max-w-110">{children}</div>
    </div>
  );
}
