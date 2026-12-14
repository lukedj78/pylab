// Sends the email code once. The sixth digit submits the form by itself, and a press of Enter or of the button can
// follow before the first check comes back: without this, the same code goes to the server twice, the first signs in
// and the second, with a code now used, says "invalid or expired" for a moment before the redirect.
export type CodeSubmitter = {
  /** Checks the code, unless a check is in flight or the sign-in already succeeded. Says whether it ran. */
  submit: (otp: string) => Promise<boolean>;
};

export function createCodeSubmitter({
  verify,
  onSuccess,
  onFailure,
}: {
  /** True when the code signed in. */
  verify: (otp: string) => Promise<boolean>;
  onSuccess: () => void;
  onFailure: () => void;
}): CodeSubmitter {
  let inFlight = false;
  let signedIn = false;
  return {
    async submit(otp) {
      if (inFlight || signedIn) return false;
      inFlight = true;
      try {
        const ok = await verify(otp).catch(() => false);
        if (ok) {
          // Once in, stay locked: the page is leaving, and no later answer may show an error.
          signedIn = true;
          onSuccess();
        } else if (!signedIn) {
          onFailure();
        }
      } finally {
        inFlight = false;
      }
      return true;
    },
  };
}
