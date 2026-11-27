import { describe, expect, it } from 'vitest';
import { einzugPruefen } from '../src/pruefen.ts';
import type { Einzug } from '../src/typen.ts';
import { IBAN_A, einzug, posten } from '../src/testhilfen.ts';
import type { PostenTeil } from '../src/testhilfen.ts';

/** One batch with the given postings (the rest of the run is valid). */
const mitPostens = (...teile: PostenTeil[]): Einzug => {
  const e = einzug();
  const s = e.sammler[0];
  if (!s) throw new Error('kein Sammler');
  return { ...e, sammler: [{ ...s, posten: teile.map((t) => posten(t)) }] };
};

const hinweise = (e: Einzug) =>
  einzugPruefen(e)
    .filter((b) => b.code === 'MANDATSREFERENZ_DOPPELT')
    .map((b) => ({ ebene: b.ebene, ort: b.ort }));

describe('MANDATSREFERENZ_DOPPELT', () => {
  it('same mandate reference with another IBAN is a hint', () => {
    const e = mitPostens(
      { mandatsreferenz: 'MV-7', schuldnerIban: IBAN_A },
      { mandatsreferenz: 'MV-7' },
    );
    expect(hinweise(e)).toEqual([{ ebene: 'hinweis', ort: 'sammler[0].posten[1]' }]);
  });

  it('same mandate reference with another mandate date is a hint', () => {
    const e = mitPostens(
      { mandatsreferenz: 'MV-7', mandatsdatum: '2019-09-01' },
      { mandatsreferenz: 'MV-7', mandatsdatum: '2020-01-15' },
    );
    expect(hinweise(e)).toEqual([{ ebene: 'hinweis', ort: 'sammler[0].posten[1]' }]);
  });

  it('same reference, same IBAN and same date is not reported', () => {
    const e = mitPostens({ mandatsreferenz: 'MV-7' }, { mandatsreferenz: 'MV-7' });
    expect(hinweise(e)).toEqual([]);
  });

  it('IBAN spelled with spaces or in lower case counts as the same IBAN', () => {
    const e = mitPostens(
      { mandatsreferenz: 'MV-7', schuldnerIban: 'DE02 1203 0000 0000 2020 51' },
      { mandatsreferenz: 'MV-7', schuldnerIban: 'de02120300000000202051' },
    );
    expect(hinweise(e)).toEqual([]);
  });

  it('different references are never reported', () => {
    const e = mitPostens(
      { mandatsreferenz: 'MV-7', schuldnerIban: IBAN_A },
      { mandatsreferenz: 'MV-8' },
    );
    expect(hinweise(e)).toEqual([]);
  });

  it('reported once per reference, however often it differs', () => {
    const e = mitPostens(
      { mandatsreferenz: 'MV-7' },
      { mandatsreferenz: 'MV-7', schuldnerIban: IBAN_A },
      { mandatsreferenz: 'MV-7', schuldnerIban: IBAN_A },
    );
    expect(hinweise(e)).toHaveLength(1);
  });

  it('a reference reused across two batches is compared too', () => {
    const e = einzug();
    const s = e.sammler[0];
    if (!s) throw new Error('kein Sammler');
    const zweit = {
      ...e,
      sammler: [
        { ...s, posten: [posten({ mandatsreferenz: 'MV-7' })] },
        {
          ...s,
          zahlungsinfoId: 'BV20261120100000-FRST',
          sequenztyp: 'FRST' as const,
          posten: [posten({ mandatsreferenz: 'MV-7', schuldnerIban: IBAN_A })],
        },
      ],
    };
    expect(hinweise(zweit)).toEqual([{ ebene: 'hinweis', ort: 'sammler[1].posten[0]' }]);
  });

  it('it stays a hint: the run is not refused for it', () => {
    const e = mitPostens(
      { mandatsreferenz: 'MV-7', schuldnerIban: IBAN_A },
      { mandatsreferenz: 'MV-7' },
    );
    expect(einzugPruefen(e).filter((b) => b.ebene === 'fehler')).toEqual([]);
  });
});
