import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NAMENSRAUM, pain008Erzeugen } from '../src/pain008.ts';
import { EinzugFehler } from '../src/typen.ts';
import { einzug, posten, xmlLesen } from '../src/testhilfen.ts';
import type { Knoten } from '../src/testhilfen.ts';
import { regelnFuer, strukturProbleme } from './struktur.ts';

const finde = (k: Knoten, name: string): Knoten[] => [
  ...(k.name === name ? [k] : []),
  ...k.kinder.flatMap((x) => finde(x, name)),
];
const eins = (k: Knoten, name: string) => {
  const x = finde(k, name)[0];
  if (!x) throw new Error(`kein ${name}`);
  return x;
};
const mehr = () => {
  const e = einzug();
  const s = e.sammler[0];
  if (!s) throw new Error('x');
  return {
    ...e,
    sammler: [
      s,
      {
        ...s,
        zahlungsinfoId: 'BV20261120100000-FRST',
        sequenztyp: 'FRST' as const,
        posten: [posten({ betragCent: 999, mandatsreferenz: 'MV-9', endeZuEndeId: 'E2E-9' })],
      },
    ],
  };
};

describe('pain.008.001.08', () => {
  const xml = pain008Erzeugen(einzug());
  const doc = xmlLesen(xml);

  it('is well-formed with declaration and the name space', () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<Document xmlns="')).toBe(true);
    expect(doc.name).toBe('Document');
    expect(doc.attr).toBe('xmlns="urn:iso:std:iso:20022:tech:xsd:pain.008.001.08"');
    expect(NAMENSRAUM['pain.008.001.08']).toBe('urn:iso:std:iso:20022:tech:xsd:pain.008.001.08');
    expect(xml.endsWith('</Document>\n')).toBe(true);
  });

  it('elements are in the order of the specification, required ones present', () => {
    expect(strukturProbleme(doc, regelnFuer('BICFI'), 'Document')).toEqual([]);
  });

  it('every agent block holds exactly one of BIC or Othr', () => {
    for (const f of finde(doc, 'FinInstnId')) expect(f.kinder).toHaveLength(1);
  });

  it('header: id, time, count, control sum', () => {
    const h = eins(doc, 'GrpHdr');
    expect(h.kinder.map((k) => k.name)).toEqual([
      'MsgId',
      'CreDtTm',
      'NbOfTxs',
      'CtrlSum',
      'InitgPty',
    ]);
    expect(eins(h, 'MsgId').text).toBe('BV20261120100000');
    expect(eins(h, 'CreDtTm').text).toBe('2026-11-20T10:00:00');
    expect(eins(h, 'NbOfTxs').text).toBe('2');
    expect(eins(h, 'CtrlSum').text).toBe('35.50');
    expect(eins(eins(h, 'InitgPty'), 'Nm').text).toBe('Buergerverein Beispielstadt e.V.');
  });

  it('batch: fixed values, sequence type, execution day, creditor', () => {
    const p = eins(doc, 'PmtInf');
    expect(eins(p, 'PmtMtd').text).toBe('DD');
    expect(eins(p, 'BtchBookg').text).toBe('true');
    expect(eins(p, 'SeqTp').text).toBe('RCUR');
    expect(eins(p, 'ReqdColltnDt').text).toBe('2026-11-23');
    expect(eins(eins(p, 'LclInstrm'), 'Cd').text).toBe('CORE');
    expect(eins(eins(p, 'SvcLvl'), 'Cd').text).toBe('SEPA');
    expect(eins(p, 'ChrgBr').text).toBe('SLEV');
    expect(eins(eins(p, 'CdtrAcct'), 'IBAN').text).toBe('DE89370400440532013000');
    expect(finde(eins(p, 'CdtrSchmeId'), 'Id')[1]?.text).toBe('DE98ZZZ09999999999');
    expect(eins(eins(p, 'CdtrSchmeId'), 'Prtry').text).toBe('SEPA');
    // no BIC of the creditor: IBAN only
    expect(finde(eins(p, 'CdtrAgt'), 'Id')[0]?.text).toBe('NOTPROVIDED');
  });

  it('item: amount with point, 2 places, EUR; mandate; debtor', () => {
    const t = finde(doc, 'DrctDbtTxInf');
    expect(t).toHaveLength(2);
    const a = eins(t[0] as Knoten, 'InstdAmt');
    expect(a.text).toBe('15.00');
    expect(a.attr).toBe('Ccy="EUR"');
    expect(eins(t[1] as Knoten, 'InstdAmt').text).toBe('20.50');
    expect(eins(t[0] as Knoten, 'MndtId').text).toBe('MV-001004');
    expect(eins(t[0] as Knoten, 'DtOfSgntr').text).toBe('2019-09-01');
    expect(eins(t[0] as Knoten, 'BICFI').text).toBe('BYLADEM1001');
    expect(eins(t[0] as Knoten, 'EndToEndId').text).toBe('BV-0000001004-20261201');
    expect(eins(t[0] as Knoten, 'Ustrd').text).toBe('Mitgliedsbeitrag 2026');
    expect(eins(eins(t[0] as Knoten, 'DbtrAcct'), 'IBAN').text).toBe('DE02120300000000202051');
  });

  it('no end-to-end id gives NOTPROVIDED, no debtor BIC gives Othr/NOTPROVIDED', () => {
    const e = einzug();
    const s = e.sammler[0];
    if (!s) throw new Error('x');
    const d = xmlLesen(
      pain008Erzeugen({
        ...e,
        sammler: [{ ...s, posten: [posten({ endeZuEndeId: '', schuldnerBic: undefined })] }],
      }),
    );
    expect(eins(d, 'EndToEndId').text).toBe('NOTPROVIDED');
    const bank = eins(d, 'DbtrAgt');
    expect(eins(bank, 'Othr').kinder.map((k) => k.name)).toEqual(['Id']);
    expect(strukturProbleme(d, regelnFuer('BICFI'), 'Document')).toEqual([]);
  });

  it('several batches: one per sequence type, each with its own count and sum', () => {
    const d = xmlLesen(pain008Erzeugen(mehr()));
    const ps = finde(d, 'PmtInf');
    expect(ps.map((p) => eins(p, 'SeqTp').text)).toEqual(['RCUR', 'FRST']);
    expect(ps.map((p) => eins(p, 'NbOfTxs').text)).toEqual(['2', '1']);
    expect(ps.map((p) => eins(p, 'CtrlSum').text)).toEqual(['35.50', '9.99']);
    expect(eins(eins(d, 'GrpHdr'), 'NbOfTxs').text).toBe('3');
    expect(eins(eins(d, 'GrpHdr'), 'CtrlSum').text).toBe('45.49');
    expect(strukturProbleme(d, regelnFuer('BICFI'), 'Document')).toEqual([]);
  });

  it('counts and sums agree with the items (own check, no XSD)', () => {
    const d = xmlLesen(pain008Erzeugen(mehr()));
    let gesamt = 0n;
    let anzahl = 0;
    for (const p of finde(d, 'PmtInf')) {
      const betraege = finde(p, 'InstdAmt').map((a) => BigInt(a.text.replace('.', '')));
      const s = betraege.reduce((x, y) => x + y, 0n);
      expect(BigInt(eins(p, 'CtrlSum').text.replace('.', ''))).toBe(s);
      expect(Number(eins(p, 'NbOfTxs').text)).toBe(betraege.length);
      gesamt += s;
      anzahl += betraege.length;
    }
    expect(BigInt(eins(d, 'CtrlSum').text.replace('.', ''))).toBe(gesamt);
    expect(Number(eins(d, 'NbOfTxs').text)).toBe(anzahl);
  });

  it('text is rewritten into the SEPA set and XML-escaped', () => {
    const d = xmlLesen(
      pain008Erzeugen(einzug({ glaeubiger: { ...einzug().glaeubiger, name: 'Müller & Söhne' } })),
    );
    expect(eins(eins(d, 'Cdtr'), 'Nm').text).toBe('Mueller + Soehne');
    expect(pain008Erzeugen(einzug())).not.toMatch(/[&<](?!amp;|lt;|gt;)[^A-Za-z/!?]/);
  });

  it('refuses a run with errors and reports every finding', () => {
    const e = einzug({ nachrichtId: '' });
    try {
      pain008Erzeugen({ ...e, glaeubiger: { ...e.glaeubiger, iban: 'x' } });
      expect.unreachable();
    } catch (x) {
      expect(x).toBeInstanceOf(EinzugFehler);
      const codes = (x as EinzugFehler).befunde.map((b) => b.code);
      expect(codes).toContain('NACHRICHT_ID');
      expect(codes).toContain('GLAEUBIGER_IBAN');
    }
  });

  it('is accepted by xmllint as well-formed (skipped without xmllint)', () => {
    const r = spawnSync('xmllint', ['--version']);
    if (r.error) return;
    const datei = join(mkdtempSync(join(tmpdir(), 'pain008-')), 'x.xml');
    writeFileSync(datei, xml);
    expect(spawnSync('xmllint', ['--noout', datei], { encoding: 'utf8' }).status).toBe(0);
  });
});

describe('pain.008.001.02 as the alternative', () => {
  const xml = pain008Erzeugen(einzug(), 'pain.008.001.02');
  const doc = xmlLesen(xml);
  it('name space and BIC element', () => {
    expect(doc.attr).toBe('xmlns="urn:iso:std:iso:20022:tech:xsd:pain.008.001.02"');
    expect(finde(doc, 'BICFI')).toHaveLength(0);
    expect(finde(doc, 'BIC')).toHaveLength(2);
    expect(strukturProbleme(doc, regelnFuer('BIC'), 'Document')).toEqual([]);
  });
});

describe('the structure check itself', () => {
  it('finds a swapped order and a missing element', () => {
    const doc = xmlLesen(pain008Erzeugen(einzug()));
    const p = eins(doc, 'PmtInf');
    const i = p.kinder.findIndex((k) => k.name === 'ChrgBr');
    const j = p.kinder.findIndex((k) => k.name === 'CdtrAgt');
    [p.kinder[i], p.kinder[j]] = [p.kinder[j] as Knoten, p.kinder[i] as Knoten];
    expect(strukturProbleme(doc, regelnFuer('BICFI'), 'Document').length).toBeGreaterThan(0);
    const d2 = xmlLesen(pain008Erzeugen(einzug()));
    const h = eins(d2, 'GrpHdr');
    h.kinder.splice(3, 1); // CtrlSum
    expect(strukturProbleme(d2, regelnFuer('BICFI'), 'Document').join()).toContain('CtrlSum');
  });
});
