import { describe, expect, it } from 'vitest';
import { SEPA_ZEICHEN, istSepaKennung, sepaText } from '../src/zeichen.ts';

describe('SEPA character set', () => {
  it('rewrites umlauts and ß', () => {
    expect(sepaText('Müller-Lüdenscheidt Größe ÄÖÜ ß', 70).text).toBe(
      'Mueller-Luedenscheidt Groesse AeOeUe ss',
    );
  });

  it('replaces characters that are not allowed', () => {
    expect(sepaText('Meier & Söhne <GbR>', 70).text).toBe('Meier + Soehne GbR');
    expect(sepaText('Café "Zur Post" ñ', 70).text).toBe('Cafe Zur Post n');
    expect(sepaText('50 € #1 _x', 70).text).toBe('50 EUR 1 -x');
    expect(sepaText('日本', 70).text).toBe('');
  });

  it('the result only holds allowed characters', () => {
    const t = sepaText("Ünïcödé ✓ {x} [y] ~ ^ | \\ ` ! % $ ; = * \" 'ok' + ?", 140);
    expect(SEPA_ZEICHEN.test(t.text)).toBe(true);
    expect(t.umgeschrieben).toBe(true);
  });

  it('collapses blanks and handles slashes', () => {
    expect(sepaText('  a   b  ', 70).text).toBe('a b');
    expect(sepaText('/a//b/', 70).text).toBe('a/b');
  });

  it('reports rewriting and cutting', () => {
    expect(sepaText('Meier', 70)).toEqual({ text: 'Meier', umgeschrieben: false, gekuerzt: false });
    expect(sepaText('Müller', 70).umgeschrieben).toBe(true);
    const lang = sepaText('x'.repeat(80), 70);
    expect(lang.text).toHaveLength(70);
    expect(lang.gekuerzt).toBe(true);
    expect(sepaText('x'.repeat(140), 140).gekuerzt).toBe(false);
    expect(sepaText('x'.repeat(141), 140).text).toHaveLength(140);
  });

  it('identifiers are not rewritten, only checked', () => {
    expect(istSepaKennung('MV-001004')).toBe(true);
    expect(istSepaKennung('x'.repeat(35))).toBe(true);
    expect(istSepaKennung('x'.repeat(36))).toBe(false);
    expect(istSepaKennung('')).toBe(false);
    expect(istSepaKennung('Müller')).toBe(false);
    expect(istSepaKennung('/abc')).toBe(false);
    expect(istSepaKennung('a//b')).toBe(false);
    expect(istSepaKennung(' abc')).toBe(false);
  });
});
