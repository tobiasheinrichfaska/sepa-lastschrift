/** A calendar day as `JJJJ-MM-TT` text. */
export type Tag = string;

/** A real calendar day in the shape `JJJJ-MM-TT`. */
export function istTag(t: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
  const d = new Date(`${t}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
}
