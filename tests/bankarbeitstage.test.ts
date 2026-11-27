import { describe, expect, it } from 'vitest';
import {
  bankarbeitstagePlus,
  istBankarbeitstag,
  monatePlus,
  osterSonntag,
  tagePlus,
  targetFeiertage,
} from '../src/bankarbeitstage.ts';

describe('Easter and TARGET holidays', () => {
  it('Easter Sunday 2026–2030', () => {
    expect(osterSonntag(2026)).toBe('2026-04-05');
    expect(osterSonntag(2027)).toBe('2027-03-28');
    expect(osterSonntag(2028)).toBe('2028-04-16');
    expect(osterSonntag(2029)).toBe('2029-04-01');
    expect(osterSonntag(2030)).toBe('2030-04-21');
  });

  it('holidays 2026: Good Friday 3 April, Easter Monday 6 April', () => {
    expect(targetFeiertage(2026)).toEqual([
      '2026-01-01',
      '2026-04-03',
      '2026-04-06',
      '2026-05-01',
      '2026-12-25',
      '2026-12-26',
    ]);
  });

  it('Good Friday and Easter Monday of 2027 to 2030', () => {
    const erwartet: Record<number, [string, string]> = {
      2027: ['2027-03-26', '2027-03-29'],
      2028: ['2028-04-14', '2028-04-17'],
      2029: ['2029-03-30', '2029-04-02'],
      2030: ['2030-04-19', '2030-04-22'],
    };
    for (const [j, [kar, mon]] of Object.entries(erwartet)) {
      const f = targetFeiertage(Number(j));
      expect(f).toContain(kar);
      expect(f).toContain(mon);
      expect(istBankarbeitstag(kar)).toBe(false);
      expect(istBankarbeitstag(mon)).toBe(false);
    }
  });

  it('weekends and holidays are no bank days, 3 October and Ascension are', () => {
    expect(istBankarbeitstag('2026-11-21')).toBe(false); // Saturday
    expect(istBankarbeitstag('2026-11-22')).toBe(false); // Sunday
    expect(istBankarbeitstag('2026-11-23')).toBe(true);
    expect(istBankarbeitstag('2026-12-25')).toBe(false);
    expect(istBankarbeitstag('2026-12-24')).toBe(true);
    expect(istBankarbeitstag('2026-10-03')).toBe(false); // Saturday in 2026
    expect(istBankarbeitstag('2029-10-03')).toBe(true); // Wednesday: German holiday, but TARGET is open
    expect(istBankarbeitstag('2026-05-01')).toBe(false);
    expect(istBankarbeitstag('2026-02-30')).toBe(false); // not a day
  });
});

describe('day arithmetic', () => {
  it('adds bank days across weekend and holidays', () => {
    expect(bankarbeitstagePlus('2026-11-20', 1)).toBe('2026-11-23'); // Fri -> Mon
    expect(bankarbeitstagePlus('2026-11-21', 1)).toBe('2026-11-24'); // Sat counts from Monday
    expect(bankarbeitstagePlus('2026-04-02', 1)).toBe('2026-04-07'); // Thu before Easter -> Tue
    expect(bankarbeitstagePlus('2026-12-24', 1)).toBe('2026-12-28');
    expect(bankarbeitstagePlus('2026-11-20', 0)).toBe('2026-11-20');
    expect(bankarbeitstagePlus('2026-11-20', 5)).toBe('2026-11-27');
  });

  it('days and months (end of a short month)', () => {
    expect(tagePlus('2026-12-31', 1)).toBe('2027-01-01');
    expect(tagePlus('2026-03-01', -1)).toBe('2026-02-28');
    expect(monatePlus('2026-11-19', -36)).toBe('2023-11-19');
    expect(monatePlus('2024-02-29', 12)).toBe('2025-02-28');
    expect(monatePlus('2026-01-31', 1)).toBe('2026-02-28');
    expect(monatePlus('2026-01-15', -2)).toBe('2025-11-15');
  });
});
