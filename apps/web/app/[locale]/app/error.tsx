"use client";
import { ServerErrorPage } from "@/components/system/server-error-page";

/** X2 for this route group: an error below it shows the server-error page here, and the rest of the app stays up. */
export default function GroupError(props: { error: unknown; retry: () => void }) {
  return <ServerErrorPage {...props} signedIn />;
}
