import { describe, expect, it } from 'vitest';
import { pain008Erzeugen } from '../src/pain008.ts';
import { EinzugFehler } from '../src/typen.ts';
import type { Einzug } from '../src/typen.ts';
import { einzug } from '../src/testhilfen.ts';

/** The run with the execution day 2026-11-23 (Monday); submitted on Friday 2026-11-20. */
const mit = (extra: Partial<Einzug>): Einzug => einzug(extra);

const fehlerCodes = (e: Einzug, opt?: Parameters<typeof pain008Erzeugen>[2]) => {
  try {
    pain008Erzeugen(e, 'pain.008.001.08', opt);
    return [];
  } catch (err) {
    if (!(err instanceof EinzugFehler)) throw err;
    return err.befunde.filter((b) => b.ebene === 'fehler').map((b) => b.code);
  }
};

describe('check options carried by the run', () => {
  it('without stored options the standard lead time of one bank day applies', () => {
    expect(fehlerCodes(mit({}))).toEqual([]);
  });

  it('a run made with 2 bank days lead time is checked with 2 by pain008Erzeugen', () => {
    const e = mit({
      pruefOptionen: { einreichungAm: '2026-11-20', vorlaufBankarbeitstage: 2 },
    });
    expect(fehlerCodes(e)).toContain('AUSFUEHRUNG_VORLAUF');
  });

  it('a run made with 2 bank days lead time passes on a day that is 2 bank days away', () => {
    const e = mit({
      sammler: einzug().sammler.map((s) => ({ ...s, ausfuehrungsdatum: '2026-11-24' })),
      pruefOptionen: { einreichungAm: '2026-11-20', vorlaufBankarbeitstage: 2 },
    });
    expect(fehlerCodes(e)).toEqual([]);
  });

  it('options passed to pain008Erzeugen win over the stored ones', () => {
    const e = mit({
      pruefOptionen: { einreichungAm: '2026-11-20', vorlaufBankarbeitstage: 2 },
    });
    expect(fehlerCodes(e, { heute: '2026-11-20' })).toEqual([]);
  });
});
