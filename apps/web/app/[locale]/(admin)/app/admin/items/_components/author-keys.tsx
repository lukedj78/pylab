import type { AuthorKeyRow } from "@pylab/db";
import { getFormatter, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { revokeKeyAction } from "../actions";
import { KeyCreator } from "./key-creator";

const eyebrow = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

/**
 * I3's author keys (#8), admins only: a key lets Claude or a script write drafts and run their checks through the
 * author API, nothing else; a practice item it writes goes out by itself when every check is green, exam and placement
 * items wait for an admin. Revoking stops a key at once.
 */
export async function AuthorKeys({ keys, locale }: { keys: AuthorKeyRow[]; locale: string }) {
  const t = await getTranslations("AdminItems.keys");
  const format = await getFormatter();
  const day = (date: Date) => format.dateTime(date, { day: "numeric", month: "short", year: "numeric" });
  return (
    <Card className="mt-4 gap-3" data-testid="author-keys">
      <h2 className={eyebrow}>{t("eyebrow")}</h2>
      <p className="m-0 text-sm text-muted-foreground">{t("intro")}</p>
      <KeyCreator />
      {keys.length > 0 && (
        <ul className="m-0 flex list-none flex-col divide-y divide-border-muted p-0">
          {keys.map((key) => (
            <li
              key={key.id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-sm"
              data-testid="author-key"
            >
              <span className="flex min-w-0 flex-col">
                <span className="text-foreground">{key.name}</span>
                <span className="font-mono text-caption text-muted-foreground">
                  {`${key.prefix}… · ${t("made", { date: day(key.createdAt) })}`}
                  {key.lastUsedAt ? ` · ${t("used", { date: day(key.lastUsedAt) })}` : ""}
                </span>
              </span>
              {key.revokedAt ? (
                <Badge variant="secondary">{t("revoked")}</Badge>
              ) : (
                <form action={revokeKeyAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={key.id} />
                  <Button type="submit" variant="link" size="inline" className="text-sm text-muted-foreground">
                    <span aria-hidden="true">{t("revoke")}</span>
                    <span className="sr-only">{`${t("revoke")}: ${key.name}`}</span>
                  </Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
