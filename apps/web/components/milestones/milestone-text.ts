/** A stored milestone key (`first-run`, `level-P3`…) split into the id its words are filed under and its band. */
export function milestoneParts(key: string): { id: string; band: string | null } {
  if (key.startsWith("level-")) return { id: "level", band: key.slice("level-".length) };
  return { id: key, band: null };
}
