/**
 * The name to greet and to draw on the avatar. People who joined by invite with a code may have no name: their email
 * stands in for it ("luca.rossi@…" → "Luca"), so the avatar never shows a question mark.
 */
export function displayName(caller: { name: string; email: string }): string {
  const name = caller.name.trim();
  if (name) return name;
  const local = caller.email.split("@")[0] ?? "";
  const first = local.split(/[._+-]+/).find(Boolean) ?? "";
  return first ? first.charAt(0).toUpperCase() + first.slice(1) : "";
}
