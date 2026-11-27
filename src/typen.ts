// Data model of a SEPA direct debit run (plan § 3.7). Pure types; the file format is `pain008.ts`.
//
// ASSUMPTION (open question: interne Projektunterlagen § 4): the club's bank and the pain.008 version
// it accepts are not yet known. Everything is built against the German DK specification
// pain.008.001.08 (SEPA Core Direct Debit); `pain.008.001.02` is offered as the alternative.

import type { Tag } from './tag.ts';

export type Pain008Version = 'pain.008.001.08' | 'pain.008.001.02';
export const STANDARD_VERSION: Pain008Version = 'pain.008.001.08';

/** FRST first, RCUR recurring, OOFF one-off, FNAL final collection of a mandate. */
export type Sequenztyp = 'FRST' | 'RCUR' | 'OOFF' | 'FNAL';
export const SEQUENZTYPEN: readonly Sequenztyp[] = ['FRST', 'RCUR', 'OOFF', 'FNAL'];

export interface Glaeubiger {
  readonly name: string;
  readonly iban: string;
  /** Optional: in the SEPA area the IBAN alone is enough (`NOTPROVIDED` goes into the file). */
  readonly bic?: string;
  readonly glaeubigerId: string;
}

export interface Posten {
  /** Amount in euro cent, a whole number. */
  readonly betragCent: number;
  readonly mandatsreferenz: string;
  readonly mandatsdatum: Tag;
  readonly schuldnerName: string;
  readonly schuldnerIban: string;
  readonly schuldnerBic?: string;
  readonly verwendungszweck: string;
  /** Empty or missing: `NOTPROVIDED` goes into the file. */
  readonly endeZuEndeId?: string;
}

/** One batch (`PmtInf`): one sequence type and one execution day. */
export interface Sammler {
  readonly zahlungsinfoId: string;
  readonly ausfuehrungsdatum: Tag;
  readonly sequenztyp: Sequenztyp;
  readonly posten: readonly Posten[];
}

export interface Einzug {
  /** Message id (`MsgId`), at most 35 characters of the SEPA set. */
  readonly nachrichtId: string;
  /** Creation moment `JJJJ-MM-TTTHH:MM:SS` (local time, like `jetzt()`). */
  readonly erstelltAm: string;
  readonly glaeubiger: Glaeubiger;
  readonly sammler: readonly Sammler[];
  /**
   * The check options the run was made with (the bank days and the submission day of the page).
   * `pain008Erzeugen` uses them when it gets no options of its own. Optional: runs without them are
   * checked with the defaults.
   */
  readonly pruefOptionen?: EinzugPruefOptionen;
}

export interface EinzugPruefOptionen {
  /** Day of submission to the bank (`heute` of the check). */
  readonly einreichungAm?: Tag;
  readonly vorlaufBankarbeitstage?: number;
}

export type Ebene = 'fehler' | 'hinweis';
export interface Befund {
  readonly ebene: Ebene;
  readonly code: string;
  readonly text: string;
  /** Where: `einzug`, `glaeubiger`, `sammler[0]`, `sammler[0].posten[2]`. */
  readonly ort: string;
}

export interface Summen {
  readonly anzahl: number;
  /** Control sum in cent (BigInt: no floating point sums). */
  readonly summeCent: bigint;
}

export class EinzugFehler extends Error {
  readonly befunde: readonly Befund[];
  constructor(befunde: readonly Befund[]) {
    super(
      `Der Einzug ist fehlerhaft: ${befunde
        .filter((b) => b.ebene === 'fehler')
        .map((b) => `${b.ort}: ${b.text}`)
        .join('; ')}`,
    );
    this.befunde = befunde;
  }
}
