import { describe, expect, it } from 'vitest';
import {
  MAX_BETRAG_CENT,
  centAlsBetrag,
  einzugPruefen,
  euroInCent,
  fruehesterAusfuehrungstag,
  summen,
  summenEinzug,
} from '../src/pruefen.ts';
import type { Einzug } from '../src/typen.ts';
import { IBAN_B, einzug, posten } from '../src/testhilfen.ts';
import type { PostenTeil } from '../src/testhilfen.ts';

const codes = (e: Einzug, ebene: 'fehler' | 'hinweis' = 'fehler', opt = {}) =>
  einzugPruefen(e, opt)
    .filter((b) => b.ebene === ebene)
    .map((b) => b.code);
const mitPosten = (p: PostenTeil, sammler: Partial<Einzug['sammler'][0]> = {}) => {
  const e = einzug();
  const s = e.sammler[0];
  if (!s) throw new Error('x');
  return { ...e, sammler: [{ ...s, posten: [posten(p)], ...sammler }] };
};

describe('amounts and sums', () => {
  it('formats cent with a point and two places', () => {
    expect(centAlsBetrag(0)).toBe('0.00');
    expect(centAlsBetrag(5)).toBe('0.05');
    expect(centAlsBetrag(1500)).toBe('15.00');
    expect(centAlsBetrag(99_999_999_999)).toBe('999999999.99');
    expect(centAlsBetrag(12345678901234567890n)).toBe('123456789012345678.90');
  });

  it('rounds euro to cent without floating point trouble', () => {
    expect(euroInCent(19.99)).toBe(1999);
    expect(euroInCent(0.1 + 0.2)).toBe(30);
    expect(euroInCent(1.005)).toBe(101);
    expect(euroInCent(12)).toBe(1200);
    expect(() => euroInCent(Number.NaN)).toThrow();
  });

  it('sums as BigInt: 0.1 + 0.2 style cases are exact', () => {
    const s = summen([posten({ betragCent: 10 }), posten({ betragCent: 20 })]);
    expect(s).toEqual({ anzahl: 2, summeCent: 30n });
    const gross = summen([
      posten({ betragCent: MAX_BETRAG_CENT }),
      posten({ betragCent: MAX_BETRAG_CENT }),
    ]);
    expect(centAlsBetrag(gross.summeCent)).toBe('1999999999.98');
    expect(summenEinzug(einzug())).toEqual({ anzahl: 2, summeCent: 3550n });
  });
});

describe('validation rules', () => {
  it('a good run has no errors', () => {
    expect(codes(einzug())).toEqual([]);
  });

  it('creditor: name, IBAN, BIC, creditor id', () => {
    const g = einzug().glaeubiger;
    expect(codes({ ...einzug(), glaeubiger: { ...g, name: ' ' } })).toContain('GLAEUBIGER_NAME');
    expect(codes({ ...einzug(), glaeubiger: { ...g, iban: 'DE00123' } })).toContain(
      'GLAEUBIGER_IBAN',
    );
    expect(codes({ ...einzug(), glaeubiger: { ...g, bic: 'XX' } })).toContain('GLAEUBIGER_BIC');
    expect(codes({ ...einzug(), glaeubiger: { ...g, glaeubigerId: 'DE00ZZZ' } })).toContain(
      'GLAEUBIGER_ID',
    );
    expect(codes({ ...einzug(), glaeubiger: { ...g, glaeubigerId: '' } })).toContain(
      'GLAEUBIGER_ID',
    );
    expect(codes({ ...einzug(), glaeubiger: { ...g, bic: 'BYLADEM1001' } })).toEqual([]);
  });

  it('IBAN outside the SEPA area is an error', () => {
    // a valid US-less example: Brazilian IBAN is well-formed but not SEPA
    expect(codes(mitPosten({ schuldnerIban: 'BR1800360305000010009795493C1' }))).toContain(
      'SCHULDNER_IBAN_LAND',
    );
  });

  it('identifiers', () => {
    expect(codes({ ...einzug(), nachrichtId: 'x'.repeat(36) })).toContain('NACHRICHT_ID');
    expect(codes({ ...einzug(), nachrichtId: '' })).toContain('NACHRICHT_ID');
    expect(codes(mitPosten({}, { zahlungsinfoId: 'Ü' }))).toContain('ZAHLUNGSINFO_ID');
    expect(codes({ ...einzug(), erstelltAm: '2026-11-20' })).toContain('ERSTELLT_AM');
    const e = einzug();
    const s = e.sammler[0];
    if (!s) throw new Error('x');
    expect(codes({ ...e, sammler: [s, s] })).toContain('ZAHLUNGSINFO_ID_DOPPELT');
  });

  it('empty run and empty batch', () => {
    expect(codes({ ...einzug(), sammler: [] })).toContain('KEIN_SAMMLER');
    expect(codes(mitPosten({}, { posten: [] }))).toContain('KEINE_POSTEN');
  });

  it('sequence type', () => {
    expect(codes(mitPosten({}, { sequenztyp: 'XXXX' as never }))).toContain('SEQUENZTYP');
    for (const t of ['FRST', 'RCUR', 'OOFF', 'FNAL'] as const)
      expect(codes(mitPosten({}, { sequenztyp: t }))).toEqual([]);
  });

  it('amount: > 0 whole cent, at most 999 999 999,99', () => {
    expect(codes(mitPosten({ betragCent: 0 }))).toContain('BETRAG');
    expect(codes(mitPosten({ betragCent: -5 }))).toContain('BETRAG');
    expect(codes(mitPosten({ betragCent: 10.5 }))).toContain('BETRAG');
    expect(codes(mitPosten({ betragCent: Number.NaN }))).toContain('BETRAG');
    expect(codes(mitPosten({ betragCent: 1 }))).toEqual([]);
    expect(codes(mitPosten({ betragCent: MAX_BETRAG_CENT }))).toEqual([]);
    expect(codes(mitPosten({ betragCent: MAX_BETRAG_CENT + 1 }))).toContain('BETRAG_ZU_HOCH');
  });

  it('mandate reference and date', () => {
    expect(codes(mitPosten({ mandatsreferenz: '' }))).toContain('MANDATSREFERENZ');
    expect(codes(mitPosten({ mandatsreferenz: 'MV 001' }))).toContain('MANDATSREFERENZ');
    expect(codes(mitPosten({ mandatsreferenz: 'M'.repeat(36) }))).toContain('MANDATSREFERENZ');
    expect(codes(mitPosten({ mandatsdatum: '2019-02-30' }))).toContain('MANDATSDATUM');
    expect(codes(mitPosten({ mandatsdatum: '' }))).toContain('MANDATSDATUM');
    expect(codes(mitPosten({ mandatsdatum: '2026-11-24' }))).toContain('MANDATSDATUM_ZUKUNFT');
    expect(codes(mitPosten({ mandatsdatum: '2026-11-23' }))).toEqual([]);
  });

  it('debtor: name, IBAN, BIC, purpose, end-to-end id', () => {
    expect(codes(mitPosten({ schuldnerName: '' }))).toContain('SCHULDNER_NAME');
    expect(codes(mitPosten({ schuldnerName: '日本' }))).toContain('SCHULDNER_NAME');
    expect(codes(mitPosten({ schuldnerIban: IBAN_B.slice(0, -1) + '9' }))).toContain(
      'SCHULDNER_IBAN',
    );
    expect(codes(mitPosten({ schuldnerIban: '' }))).toContain('SCHULDNER_IBAN');
    expect(codes(mitPosten({ schuldnerBic: 'ABC' }))).toContain('SCHULDNER_BIC');
    expect(codes(mitPosten({ verwendungszweck: '' }))).toContain('VERWENDUNGSZWECK');
    expect(codes(mitPosten({ endeZuEndeId: 'ä' }))).toContain('E2E_ID');
    expect(codes(mitPosten({ endeZuEndeId: 'x'.repeat(36) }))).toContain('E2E_ID');
    expect(codes(mitPosten({ endeZuEndeId: undefined }))).toEqual([]);
    expect(codes(mitPosten({ schuldnerBic: undefined }))).toEqual([]);
  });

  it('hints for rewritten and cut text (no error)', () => {
    const e = mitPosten({ schuldnerName: 'Jürgen Müller', verwendungszweck: 'x'.repeat(150) });
    expect(codes(e)).toEqual([]);
    const h = codes(e, 'hinweis');
    expect(h).toContain('SCHULDNER_NAME_ZEICHEN');
    expect(h).toContain('VERWENDUNGSZWECK_GEKUERZT');
    expect(codes(mitPosten({ schuldnerName: 'N'.repeat(71) }), 'hinweis')).toContain(
      'SCHULDNER_NAME_GEKUERZT',
    );
  });

  it('duplicate end-to-end ids are a hint', () => {
    const e = einzug();
    const s = e.sammler[0];
    if (!s) throw new Error('x');
    const doppelt = { ...e, sammler: [{ ...s, posten: [posten(), posten()] }] };
    expect(codes(doppelt, 'hinweis')).toContain('E2E_DOPPELT');
  });
});

describe('execution day', () => {
  const am = (tag: string, opt = {}) =>
    codes(mitPosten({}, { ausfuehrungsdatum: tag }), 'fehler', opt);

  it('not a day, in the past, weekend, holiday', () => {
    expect(am('2026-13-01')).toContain('AUSFUEHRUNG_TAG');
    expect(am('2026-11-19')).toContain('AUSFUEHRUNG_VERGANGENHEIT');
    expect(am('2026-11-21')).toContain('AUSFUEHRUNG_KEIN_BANKTAG'); // Saturday
    expect(am('2026-12-25', { heute: '2026-12-01' })).toContain('AUSFUEHRUNG_KEIN_BANKTAG');
    expect(am('2027-03-26', { heute: '2027-03-01' })).toContain('AUSFUEHRUNG_KEIN_BANKTAG'); // Good Friday
  });

  it('lead time: one bank day, configurable', () => {
    expect(am('2026-11-20')).toContain('AUSFUEHRUNG_VORLAUF'); // same day
    expect(am('2026-11-23')).toEqual([]); // Fri -> Mon
    expect(am('2026-11-23', { vorlaufBankarbeitstage: 2 })).toContain('AUSFUEHRUNG_VORLAUF');
    expect(am('2026-11-24', { vorlaufBankarbeitstage: 2 })).toEqual([]);
    expect(am('2026-11-24', { heute: '2026-11-21' })).toEqual([]); // Saturday counts from Monday
    expect(am('2026-11-23', { heute: '2026-11-21' })).toContain('AUSFUEHRUNG_VORLAUF');
  });

  it('earliest execution day', () => {
    expect(fruehesterAusfuehrungstag('2026-11-20')).toBe('2026-11-23');
    expect(fruehesterAusfuehrungstag('2026-04-02')).toBe('2026-04-07');
    expect(fruehesterAusfuehrungstag('2026-04-02', 2)).toBe('2026-04-08');
  });
});
