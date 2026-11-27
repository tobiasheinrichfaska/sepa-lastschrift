/**
 * Common result of every check.
 *
 * - `ok: true`  the value is usable; `meldung` (with `art: 'hinweis'`) may still point at something odd.
 * - `ok: false` the value is wrong (`art: 'fehler'`) or suspicious (`art: 'hinweis'`, e.g. a birth
 *   date that makes the person older than 110).
 * - `normalisiert` is the cleaned spelling to store (IBAN without blanks in capitals, ISO day, …);
 *   it is given whenever the input could be read.
 */
export interface Pruefergebnis {
  readonly ok: boolean;
  readonly normalisiert?: string;
  readonly meldung?: string;
  readonly art: 'fehler' | 'hinweis';
}

export const gut = (normalisiert: string, hinweis?: string): Pruefergebnis =>
  hinweis === undefined
    ? { ok: true, normalisiert, art: 'hinweis' }
    : { ok: true, normalisiert, meldung: hinweis, art: 'hinweis' };

export const fehler = (meldung: string, normalisiert?: string): Pruefergebnis =>
  normalisiert === undefined
    ? { ok: false, meldung, art: 'fehler' }
    : { ok: false, normalisiert, meldung, art: 'fehler' };

export const auffaellig = (meldung: string, normalisiert?: string): Pruefergebnis =>
  normalisiert === undefined
    ? { ok: false, meldung, art: 'hinweis' }
    : { ok: false, normalisiert, meldung, art: 'hinweis' };
