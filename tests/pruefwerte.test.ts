import { describe, expect, it } from 'vitest';
import {
  bicAusIban,
  bicPasstZuIban,
  bicPruefen,
  glaeubigerIdPruefen,
  ibanPruefen,
  ibanTeile,
  mandatsreferenzPruefen,
} from '../src/index.ts';

// check digits per ISO 13616, computed independently with BigInt
const mitPruefziffer = (land: string, rest: string) => {
  const zahl = (rest + land + '00').replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  return `${land}${String(98n - (BigInt(zahl) % 97n)).padStart(2, '0')}${rest}`;
};

describe('ibanPruefen', () => {
  it('accepts a valid German IBAN and normalises blanks and case', () => {
    expect(ibanPruefen('de89 3704 0044 0532 0130 00')).toEqual({
      ok: true,
      normalisiert: 'DE89370400440532013000',
      art: 'hinweis',
    });
  });
  it('accepts valid foreign IBANs by their length', () => {
    expect(ibanPruefen('GB82WEST12345698765432').ok).toBe(true);
    expect(ibanPruefen('AT611904300234573201').ok).toBe(true);
  });
  it('notes an unknown country instead of refusing', () => {
    const e = ibanPruefen(mitPruefziffer('XX', 'ABCD1234567890'));
    expect(e.ok).toBe(true);
    expect(e.meldung).toMatch(/nicht bekannt/);
  });
  it('detects a wrong check digit, a wrong length, letters and an empty value', () => {
    expect(ibanPruefen('DE89370400440532013001').meldung).toMatch(/Prüfziffer/);
    expect(ibanPruefen('DE8937040044053201300').meldung).toMatch(/22 Stellen, diese hat 21/);
    expect(ibanPruefen('DE89 3704 0044 0532 013X 00').ok).toBe(false);
    expect(ibanPruefen('1234').meldung).toMatch(/Länderkürzel/);
    expect(ibanPruefen('  ')).toMatchObject({ ok: false, art: 'fehler' });
  });
  it('splits a German IBAN into bank code and account', () => {
    expect(ibanTeile('DE89 3704 0044 0532 0130 00')).toEqual({
      blz: '37040044',
      konto: '0532013000',
    });
    expect(ibanTeile('GB82WEST12345698765432')).toBeUndefined();
  });
});

describe('bicPruefen / bicPasstZuIban / bicAusIban', () => {
  it('accepts 8 and 11 characters, normalised', () => {
    expect(bicPruefen('testdeff')).toMatchObject({ ok: true, normalisiert: 'TESTDEFF' });
    expect(bicPruefen('TESTDEFFXXX').ok).toBe(true);
    expect(bicPruefen('COBADEFF 370').normalisiert).toBe('COBADEFF370');
  });
  it('rejects a wrong length, digits in the bank part and an unknown country', () => {
    expect(bicPruefen('TESTDEF').ok).toBe(false);
    expect(bicPruefen('TESTDEFFXX').ok).toBe(false);
    expect(bicPruefen('T3STDEFF').ok).toBe(false);
    expect(bicPruefen('TESTQQFF').meldung).toMatch(/Länderkürzel/);
  });
  it('notes a BIC whose country does not fit the IBAN, but not a territory', () => {
    expect(bicPasstZuIban('DE89370400440532013000', 'TESTDEFF')).toMatchObject({ ok: true });
    expect(bicPasstZuIban('DE89370400440532013000', 'TESTDEFF').meldung).toBeUndefined();
    expect(bicPasstZuIban('DE89370400440532013000', 'TESTATWW').meldung).toMatch(/AT.*DE/);
    expect(bicPasstZuIban('GB82WEST12345698765432', 'TESTJE2X').meldung).toBeUndefined();
  });
  it('says the BIC cannot be derived, naming the bank code of a German IBAN', () => {
    const e = bicAusIban('DE89370400440532013000');
    expect(e.ok).toBe(false);
    expect(e.art).toBe('hinweis');
    expect(e.meldung).toMatch(/37040044 nicht ermittelbar/);
  });
});

describe('mandatsreferenzPruefen', () => {
  it('accepts references of the SEPA set up to 35 characters', () => {
    expect(mandatsreferenzPruefen('MV-001004').ok).toBe(true);
    expect(mandatsreferenzPruefen('A'.repeat(35)).ok).toBe(true);
  });
  it('rejects blanks, umlauts, 36 characters and empty', () => {
    for (const s of ['MV 001', 'MV-Ü1', 'A'.repeat(36), ' '])
      expect(mandatsreferenzPruefen(s).ok, s).toBe(false);
  });
});

describe('glaeubigerIdPruefen', () => {
  it('accepts the Bundesbank test number and ignores the business code', () => {
    expect(glaeubigerIdPruefen('de98 zzz09999999999')).toMatchObject({
      ok: true,
      normalisiert: 'DE98ZZZ09999999999',
    });
    expect(glaeubigerIdPruefen('DE98ABC09999999999').ok).toBe(true);
    expect(glaeubigerIdPruefen('AT92ZZZ00000012345').ok).toBe(true);
  });
  it('rejects a wrong check digit, a wrong German length and an empty value', () => {
    expect(glaeubigerIdPruefen('DE99ZZZ09999999999').meldung).toMatch(/Prüfziffer/);
    expect(glaeubigerIdPruefen('DE98ZZZ0999999999').meldung).toMatch(/18 Stellen/);
    expect(glaeubigerIdPruefen('').ok).toBe(false);
  });
});
