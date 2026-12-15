/** Whether the account menu offers the Admin link: the caller may open at least one admin section. */
export function canOpenAdmin(areas: Record<string, boolean> | null): boolean {
  return areas !== null && Object.values(areas).some(Boolean);
}
