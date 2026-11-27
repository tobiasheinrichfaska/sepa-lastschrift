// The SEPA character set (EPC / DK: Latin letters, digits and / - ? : ( ) . , ' + and the blank).
// Free text of a member (name, purpose) is rewritten into it; nothing is dropped without a trace:
// `sepaText` reports whether it changed the text or shortened it.

export const SEPA_ZEICHEN = /^[A-Za-z0-9/\-?:().,'+ ]*$/;

const UMSCHRIFT: Readonly<Record<string, string>> = {
  ä: 'ae',
  ö: 'oe',
  ü: 'ue',
  Ä: 'Ae',
  Ö: 'Oe',
  Ü: 'Ue',
  ß: 'ss',
  ẞ: 'SS',
  æ: 'ae',
  Æ: 'Ae',
  ø: 'o',
  Ø: 'O',
  œ: 'oe',
  Œ: 'Oe',
  đ: 'd',
  Đ: 'D',
  ł: 'l',
  Ł: 'L',
  '&': '+',
  '@': '(at)',
  _: '-',
  '–': '-',
  '—': '-',
  '’': "'",
  '‘': "'",
  '„': "'",
  '“': "'",
  '”': "'",
  '€': 'EUR',
};

export interface SepaText {
  readonly text: string;
  /** The text had characters outside the set (umlauts count: they were rewritten). */
  readonly umgeschrieben: boolean;
  /** The text was longer than the field and was cut. */
  readonly gekuerzt: boolean;
}

/**
 * Rewrites a text into the SEPA set and cuts it to `max` characters.
 * ä→ae, ö→oe, ü→ue, ß→ss; other letters with accents lose the accent (é→e); `&`→`+`;
 * every other character not allowed becomes a blank. Blanks are collapsed and trimmed; `//` becomes `/`
 * and a leading or trailing `/` is dropped (the DK rules forbid them).
 */
export function sepaText(roh: string, max: number): SepaText {
  let aus = '';
  for (const z of roh.normalize('NFC')) {
    const u = UMSCHRIFT[z];
    if (u !== undefined) {
      aus += u;
      continue;
    }
    if (SEPA_ZEICHEN.test(z)) {
      aus += z;
      continue;
    }
    const ohneAkzent = z.normalize('NFD').replace(/[̀-ͯ]/g, '');
    aus += SEPA_ZEICHEN.test(ohneAkzent) && ohneAkzent !== '' ? ohneAkzent : ' ';
  }
  aus = aus
    .replace(/\/{2,}/g, '/')
    .replace(/ {2,}/g, ' ')
    .trim();
  aus = aus.replace(/^\/+|\/+$/g, '').trim();
  const umgeschrieben = aus !== roh.trim().replace(/ {2,}/g, ' ');
  const gekuerzt = aus.length > max;
  if (gekuerzt) aus = aus.slice(0, max).replace(/\/+$/, '').trim();
  return { text: aus, umgeschrieben, gekuerzt };
}

/** An identifier (message id, batch id, end-to-end id, mandate reference) that must not be rewritten. */
export function istSepaKennung(wert: string, max = 35): boolean {
  return (
    wert.length >= 1 &&
    wert.length <= max &&
    SEPA_ZEICHEN.test(wert) &&
    wert === wert.trim() &&
    !wert.startsWith('/') &&
    !wert.endsWith('/') &&
    !wert.includes('//')
  );
}
