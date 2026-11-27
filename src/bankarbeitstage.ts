// TARGET bank days: Monday to Friday except the fixed TARGET holidays New Year, Good Friday, Easter
// Monday, 1 May, 25 and 26 December. (Other bank holidays, e.g. 3 October, are NOT TARGET holidays: a
// direct debit can be due on them.) Days are `JJJJ-MM-TT` texts, computed in UTC (no DST trouble).
import { istTag } from './tag.ts';
import type { Tag } from './tag.ts';

/** Easter Sunday of a Gregorian year (Meeus/Jones/Butcher). */
export function osterSonntag(jahr: number): Tag {
  const a = jahr % 19;
  const b = Math.floor(jahr / 100);
  const c = jahr % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31);
  const tag = ((h + l - 7 * m + 114) % 31) + 1;
  return `${jahr}-${String(monat).padStart(2, '0')}-${String(tag).padStart(2, '0')}`;
}

const ms = (t: Tag) => Date.parse(`${t}T00:00:00Z`);
const alsTag = (m: number) => new Date(m).toISOString().slice(0, 10);

/** The day `n` calendar days later (negative: earlier). */
export function tagePlus(t: Tag, n: number): Tag {
  return alsTag(ms(t) + n * 86_400_000);
}

/** Month arithmetic (the day is cut to the end of a shorter month). */
export function monatePlus(t: Tag, n: number): Tag {
  const j = Number(t.slice(0, 4));
  const mo = Number(t.slice(5, 7)) - 1 + n;
  const jahr = j + Math.floor(mo / 12);
  const monat = ((mo % 12) + 12) % 12;
  const letzter = new Date(Date.UTC(jahr, monat + 1, 0)).getUTCDate();
  const tag = Math.min(Number(t.slice(8, 10)), letzter);
  return `${String(jahr).padStart(4, '0')}-${String(monat + 1).padStart(2, '0')}-${String(tag).padStart(2, '0')}`;
}

/** The TARGET holidays of a year (fixed ones and the Easter ones). */
export function targetFeiertage(jahr: number): readonly Tag[] {
  const ostern = osterSonntag(jahr);
  return [
    `${jahr}-01-01`,
    tagePlus(ostern, -2),
    tagePlus(ostern, 1),
    `${jahr}-05-01`,
    `${jahr}-12-25`,
    `${jahr}-12-26`,
  ];
}

export function istBankarbeitstag(t: Tag): boolean {
  if (!istTag(t)) return false;
  const wt = new Date(`${t}T00:00:00Z`).getUTCDay();
  if (wt === 0 || wt === 6) return false;
  return !targetFeiertage(Number(t.slice(0, 4))).includes(t);
}

/** The first bank day on or after the day. */
export function ab(t: Tag): Tag {
  let x = t;
  while (!istBankarbeitstag(x)) x = tagePlus(x, 1);
  return x;
}

/** `n` bank days after the day (the day itself, if it is not a bank day, counts as the next bank day first). */
export function bankarbeitstagePlus(t: Tag, n: number): Tag {
  let x = ab(t);
  for (let i = 0; i < n; i++) x = ab(tagePlus(x, 1));
  return x;
}
