import "server-only";
import { listMyPasskeys } from "@pylab/services";
import { cache } from "react";

/** The signed-in person's passkeys, read once per request (the shell layout's offer and the account page both ask). */
export const myPasskeys = cache((userId: string) => listMyPasskeys({ userId }));
