// Validation of a direct debit run before the file is written. Every rule yields a `Befund`
// (`fehler` blocks the file, `hinweis` only informs: e.g. a name was rewritten into the SEPA set).
import { istTag } from './tag.ts';
import {
  bicPruefen,
  glaeubigerIdPruefen,
  ibanPruefen,
  mandatsreferenzPruefen,
} from './pruefwerte.ts';
import { bankarbeitstagePlus, ab, istBankarbeitstag } from './bankarbeitstage.ts';
import type { Befund, Einzug, Posten, Sammler, Summen } from './typen.ts';
import { SEQUENZTYPEN } from './typen.ts';
import { istSepaKennung, sepaText } from './zeichen.ts';

export const MAX_BETRAG_CENT = 99_999_999_999; // 999 999 999,99 €
export const LAENGE_NAME = 70;
export const LAENGE_ZWECK = 140;
export const LAENGE_KENNUNG = 35;

/**
 * IBAN country codes of the SEPA area (EPC list as known when written, from memory, not checked against
 * the current EPC register: ASSUMPTION). A direct debit to another country is refused by the bank.
 */
export const SEPA_LAENDER: ReadonlySet<string> = new Set(
  (
    'AD AT BE BG CH CY CZ DE DK EE ES FI FR GB GI GR HR HU IE IS IT LI LT LU LV MC MT NL NO PL PT RO ' +
    'SE SI SK SM VA'
  ).split(' '),
);

export interface PruefOptionen {
  /** The day the file is made (default: the creation day in `erstelltAm`). */
  readonly heute?: string;
  /**
   * Bank days between submission and execution day. SEPA Core rulebook (since Nov 2016): 1 TARGET day
   * for FRST, RCUR, OOFF and FNAL alike (before: 5 / 2). ASSUMPTION, to be checked against the club's
   * bank: banks often want the file earlier (cut-off time, own deadlines); then raise this.
   */
  readonly vorlaufBankarbeitstage?: number;
}

export const STANDARD_VORLAUF = 1;

/** The earliest execution day for a file submitted on `einreichung`. */
export function fruehesterAusfuehrungstag(einreichung: string, vorlauf = STANDARD_VORLAUF): string {
  return bankarbeitstagePlus(einreichung, vorlauf);
}

export function summen(posten: readonly Posten[]): Summen {
  let s = 0n;
  for (const p of posten) s += BigInt(Math.trunc(p.betragCent));
  return { anzahl: posten.length, summeCent: s };
}

export function summenEinzug(e: Einzug): Summen {
  return summen(e.sammler.flatMap((s) => s.posten));
}

/** Cent as `1234.50` (point, 2 digits, no floating point). */
export function centAlsBetrag(cent: number | bigint): string {
  const c = BigInt(cent);
  const neg = c < 0n;
  const a = neg ? -c : c;
  return `${neg ? '-' : ''}${a / 100n}.${String(a % 100n).padStart(2, '0')}`;
}

/** Euro (a number with at most 2 decimals, maybe from a float) to whole cent, rounded half up. */
export function euroInCent(euro: number): number {
  if (!Number.isFinite(euro)) throw new RangeError('Betrag ist keine Zahl');
  return Math.round((euro + Number.EPSILON * Math.sign(euro)) * 100);
}

const ZEIT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

export function einzugPruefen(e: Einzug, opt: PruefOptionen = {}): Befund[] {
  const b: Befund[] = [];
  const f = (ort: string, code: string, text: string) =>
    b.push({ ebene: 'fehler', code, text, ort });
  const h = (ort: string, code: string, text: string) =>
    b.push({ ebene: 'hinweis', code, text, ort });
  const vorlauf = opt.vorlaufBankarbeitstage ?? STANDARD_VORLAUF;

  if (!istSepaKennung(e.nachrichtId))
    f('einzug', 'NACHRICHT_ID', 'Die Nachrichten-ID hat 1 bis 35 Zeichen des SEPA-Zeichensatzes.');
  if (!ZEIT.test(e.erstelltAm) || !istTag(e.erstelltAm.slice(0, 10)))
    f('einzug', 'ERSTELLT_AM', 'Der Erstellzeitpunkt muss JJJJ-MM-TTTHH:MM:SS lauten.');
  const heute = opt.heute ?? e.erstelltAm.slice(0, 10);
  if (!istTag(heute)) f('einzug', 'HEUTE', 'Der heutige Tag ist kein Kalendertag.');

  // creditor
  const g = e.glaeubiger;
  const gOrt = 'glaeubiger';
  textPruefen(g.name, LAENGE_NAME, gOrt, 'GLAEUBIGER_NAME', 'Der Name des Gläubigers', f, h);
  ibanFeld(g.iban, gOrt, 'GLAEUBIGER_IBAN', 'Die IBAN des Gläubigers', f);
  if (g.bic !== undefined && g.bic.trim() !== '') {
    const r = bicPruefen(g.bic);
    if (!r.ok) f(gOrt, 'GLAEUBIGER_BIC', `BIC des Gläubigers: ${r.meldung ?? 'ungültig'}`);
  }
  const gid = glaeubigerIdPruefen(g.glaeubigerId);
  if (!gid.ok) f(gOrt, 'GLAEUBIGER_ID', `Gläubiger-ID: ${gid.meldung ?? 'ungültig'}`);

  if (e.sammler.length === 0) f('einzug', 'KEIN_SAMMLER', 'Der Einzug enthält keine Sammler.');
  const ids = new Set<string>();
  const e2e = new Set<string>();
  // mandate reference -> the first posting's IBAN and mandate date; reported once per reference
  const mandate = new Map<string, { iban: string; datum: string }>();
  const mandatGemeldet = new Set<string>();
  e.sammler.forEach((s, i) => {
    sammlerPruefen(s, `sammler[${i}]`, heute, vorlauf, f, h);
    if (ids.has(s.zahlungsinfoId))
      f(
        `sammler[${i}]`,
        'ZAHLUNGSINFO_ID_DOPPELT',
        'Zahlungsinformations-IDs müssen verschieden sein.',
      );
    ids.add(s.zahlungsinfoId);
    s.posten.forEach((p, k) => {
      const kennung = p.endeZuEndeId?.trim() ?? '';
      if (kennung !== '' && kennung !== 'NOTPROVIDED' && e2e.has(kennung))
        h(
          `sammler[${i}].posten[${k}]`,
          'E2E_DOPPELT',
          `Ende-zu-Ende-ID ${kennung} kommt mehrfach vor.`,
        );
      e2e.add(kennung);
      const ref = p.mandatsreferenz.trim();
      const iban = p.schuldnerIban.replace(/\s+/g, '').toUpperCase();
      const erster = mandate.get(ref);
      if (!erster) {
        mandate.set(ref, { iban, datum: p.mandatsdatum });
      } else if (
        (erster.iban !== iban || erster.datum !== p.mandatsdatum) &&
        !mandatGemeldet.has(ref)
      ) {
        mandatGemeldet.add(ref);
        h(
          `sammler[${i}].posten[${k}]`,
          'MANDATSREFERENZ_DOPPELT',
          `Mandatsreferenz ${ref} kommt mit anderer IBAN oder anderem Mandatsdatum noch einmal vor.`,
        );
      }
    });
  });
  return b;
}

type Meldet = (ort: string, code: string, text: string) => unknown;

function ibanFeld(wert: string, ort: string, code: string, was: string, f: Meldet) {
  const r = ibanPruefen(wert);
  if (!r.ok) {
    f(ort, code, `${was}: ${r.meldung ?? 'ungültig'}`);
    return;
  }
  const land = (r.normalisiert ?? wert).slice(0, 2);
  if (!SEPA_LAENDER.has(land)) f(ort, `${code}_LAND`, `${was} liegt nicht im SEPA-Raum (${land}).`);
}

function textPruefen(
  wert: string,
  max: number,
  ort: string,
  code: string,
  was: string,
  f: Meldet,
  h: Meldet,
  pflicht = true,
) {
  const t = sepaText(wert, max);
  if (t.text === '') {
    if (pflicht) f(ort, code, `${was} fehlt.`);
    return;
  }
  if (t.umgeschrieben)
    h(ort, `${code}_ZEICHEN`, `${was} wird in den SEPA-Zeichensatz umgeschrieben: „${t.text}“.`);
  if (t.gekuerzt) h(ort, `${code}_GEKUERZT`, `${was} wird auf ${max} Zeichen gekürzt.`);
}

function sammlerPruefen(
  s: Sammler,
  ort: string,
  heute: string,
  vorlauf: number,
  f: Meldet,
  h: Meldet,
) {
  if (!istSepaKennung(s.zahlungsinfoId))
    f(
      ort,
      'ZAHLUNGSINFO_ID',
      'Die Zahlungsinformations-ID hat 1 bis 35 Zeichen des SEPA-Zeichensatzes.',
    );
  if (!SEQUENZTYPEN.includes(s.sequenztyp))
    f(ort, 'SEQUENZTYP', 'Der Sequenztyp muss FRST, RCUR, OOFF oder FNAL sein.');
  if (!istTag(s.ausfuehrungsdatum)) {
    f(ort, 'AUSFUEHRUNG_TAG', 'Das Ausführungsdatum ist kein Kalendertag.');
  } else if (istTag(heute)) {
    if (s.ausfuehrungsdatum < heute)
      f(ort, 'AUSFUEHRUNG_VERGANGENHEIT', 'Das Ausführungsdatum liegt in der Vergangenheit.');
    else if (!istBankarbeitstag(s.ausfuehrungsdatum))
      f(
        ort,
        'AUSFUEHRUNG_KEIN_BANKTAG',
        `Das Ausführungsdatum ist kein TARGET-Bankarbeitstag (nächster: ${ab(s.ausfuehrungsdatum)}).`,
      );
    else if (s.ausfuehrungsdatum < fruehesterAusfuehrungstag(heute, vorlauf))
      f(
        ort,
        'AUSFUEHRUNG_VORLAUF',
        `Vorlauf zu kurz: ${vorlauf} Bankarbeitstag(e) zwischen Einreichung und Ausführung, frühestens ${fruehesterAusfuehrungstag(heute, vorlauf)}.`,
      );
  }
  if (s.posten.length === 0) f(ort, 'KEINE_POSTEN', 'Der Sammler enthält keine Posten.');
  s.posten.forEach((p, k) => postenPruefen(p, s, `${ort}.posten[${k}]`, f, h));
}

function postenPruefen(p: Posten, s: Sammler, ort: string, f: Meldet, h: Meldet) {
  if (!Number.isSafeInteger(p.betragCent) || p.betragCent <= 0)
    f(ort, 'BETRAG', 'Der Betrag muss größer als 0 sein (ganze Cent).');
  else if (p.betragCent > MAX_BETRAG_CENT)
    f(ort, 'BETRAG_ZU_HOCH', 'Der Betrag ist höher als 999 999 999,99 €.');
  const mr = mandatsreferenzPruefen(p.mandatsreferenz);
  if (!mr.ok) f(ort, 'MANDATSREFERENZ', `Mandatsreferenz: ${mr.meldung ?? 'ungültig'}`);
  if (!istTag(p.mandatsdatum)) f(ort, 'MANDATSDATUM', 'Das Mandatsdatum ist kein Kalendertag.');
  else if (istTag(s.ausfuehrungsdatum) && p.mandatsdatum > s.ausfuehrungsdatum)
    f(ort, 'MANDATSDATUM_ZUKUNFT', 'Das Mandat ist jünger als das Ausführungsdatum.');
  textPruefen(p.schuldnerName, LAENGE_NAME, ort, 'SCHULDNER_NAME', 'Der Name des Schuldners', f, h);
  ibanFeld(p.schuldnerIban, ort, 'SCHULDNER_IBAN', 'Die IBAN des Schuldners', f);
  if (p.schuldnerBic !== undefined && p.schuldnerBic.trim() !== '') {
    const r = bicPruefen(p.schuldnerBic);
    if (!r.ok) f(ort, 'SCHULDNER_BIC', `BIC des Schuldners: ${r.meldung ?? 'ungültig'}`);
  }
  textPruefen(
    p.verwendungszweck,
    LAENGE_ZWECK,
    ort,
    'VERWENDUNGSZWECK',
    'Der Verwendungszweck',
    f,
    h,
  );
  const kennung = p.endeZuEndeId?.trim() ?? '';
  if (kennung !== '' && !istSepaKennung(kennung))
    f(ort, 'E2E_ID', 'Die Ende-zu-Ende-ID hat höchstens 35 Zeichen des SEPA-Zeichensatzes.');
}
