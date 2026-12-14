"use client";

import { useState } from "react";
import { SessionExpiredDialog } from "@/components/pylab/session-expired-dialog";
import { Button } from "@/components/ui/button";

/** X6 on /dev: open the session-expired dialog to try it (a real sign-in closes it). */
export function SessionExpiredDemo() {
  const [open, setOpen] = useState(false);
  return (
    <section className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-8">
      <Button variant="secondary" onClick={() => setOpen(true)}>
        X6 · session expired
      </Button>
      <SessionExpiredDialog open={open} onSignedIn={() => setOpen(false)} />
    </section>
  );
}
