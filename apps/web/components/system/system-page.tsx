import type { ReactNode } from "react";
import { Wordmark } from "@/components/pylab/wordmark";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";

/**
 * The edges of the app (X1 not found, X2 server error, X3 maintenance): the mark and "Sign in" over one narrow column
 * with a small Python console, the plain words, and one primary action. Plain props only, so a server page and an
 * error boundary (a client component) draw the same page.
 */
export function SystemPage({
  signIn,
  bare = false,
  ...rest
}: SystemBodyProps & {
  /** The "Sign in" link's words; none where it leads nowhere (maintenance) or the person is already in. */
  signIn?: string;
  /** Inside a layout that already draws its own header (the public, sign-in and admin groups): the column alone. */
  bare?: boolean;
}) {
  if (bare) {
    return (
      <div className="flex flex-1 flex-col px-4 pt-10 pb-16 sm:items-center sm:justify-center sm:pt-0 sm:pb-24">
        <SystemBody {...rest} />
      </div>
    );
  }
  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <header className="flex h-16 flex-none items-center justify-between px-4 sm:px-8">
        <Wordmark />
        {signIn ? (
          <Link href="/sign-in" className="text-sm font-medium text-link underline underline-offset-[0.25em]">
            {signIn}
          </Link>
        ) : null}
      </header>
      <main className="flex flex-1 flex-col px-4 pt-10 pb-16 sm:items-center sm:justify-center sm:pt-0 sm:pb-24">
        <SystemBody {...rest} />
      </main>
    </div>
  );
}

type SystemBodyProps = {
  /** The console line, in Python's own terms. */
  code: string;
  title: string;
  /** The words, then the actions. */
  children: ReactNode;
  /** The small mono line under the actions (the error code). */
  footer?: ReactNode;
};

function SystemBody({ code, title, children, footer }: SystemBodyProps) {
  return (
    <div className="flex w-full flex-col items-start gap-5 sm:max-w-130">
      <Card className="px-5 py-4">
        <code className="font-mono text-sm leading-[1.8] whitespace-pre-line text-destructive">{code}</code>
      </Card>
      <h1 className="text-heading-sm font-bold text-foreground sm:text-[28px] sm:leading-[1.25]">{title}</h1>
      {children}
      {footer ? <p className="font-mono text-caption text-muted-foreground">{footer}</p> : null}
    </div>
  );
}
