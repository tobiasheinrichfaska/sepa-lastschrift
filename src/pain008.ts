// Writes the pain.008 file (SEPA Core direct debit initiation, ISO 20022).
//
// ASSUMPTION (from memory of the DK specification „Anlage 3, Datenformate“, NOT checked against the
// document or the XSD: neither is in the repo, see interne Projektunterlagen): the element order and
// the German usage rules below follow pain.008.001.08; `pain.008.001.02` differs here only in the name
// space and in `BIC` instead of `BICFI`. No XSD check has run yet.
import { centAlsBetrag, einzugPruefen, summen, summenEinzug } from './pruefen.ts';
import type { PruefOptionen } from './pruefen.ts';
import type { Einzug, Pain008Version, Posten, Sammler } from './typen.ts';
import { EinzugFehler, STANDARD_VERSION } from './typen.ts';
import { sepaText } from './zeichen.ts';

export const NAMENSRAUM: Readonly<Record<Pain008Version, string>> = {
  'pain.008.001.08': 'urn:iso:std:iso:20022:tech:xsd:pain.008.001.08',
  'pain.008.001.02': 'urn:iso:std:iso:20022:tech:xsd:pain.008.001.02',
};

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/** A tiny builder: nested elements with a fixed order, indented by two blanks. */
type Knoten = { n: string; a?: string; t?: string; k?: Knoten[] };
const el = (n: string, t: string): Knoten => ({ n, t });
const gr = (n: string, ...k: (Knoten | undefined)[]): Knoten => ({
  n,
  k: k.filter((x): x is Knoten => x !== undefined),
});

function schreiben(k: Knoten, tiefe: number): string {
  const ein = '  '.repeat(tiefe);
  const attr = k.a ? ` ${k.a}` : '';
  if (k.k) {
    return `${ein}<${k.n}${attr}>\n${k.k.map((x) => schreiben(x, tiefe + 1)).join('')}${ein}</${k.n}>\n`;
  }
  return `${ein}<${k.n}${attr}>${esc(k.t ?? '')}</${k.n}>\n`;
}

/** Agent block: the BIC, or `NOTPROVIDED` (IBAN only, allowed in the SEPA area). */
function bank(name: string, bic: string | undefined, v: Pain008Version): Knoten {
  const b = bic?.replace(/\s+/g, '').toUpperCase() ?? '';
  return gr(
    name,
    gr(
      'FinInstnId',
      b !== ''
        ? el(v === 'pain.008.001.08' ? 'BICFI' : 'BIC', b)
        : gr('Othr', el('Id', 'NOTPROVIDED')),
    ),
  );
}

function posten(p: Posten, v: Pain008Version): Knoten {
  const name = sepaText(p.schuldnerName, 70).text;
  const zweck = sepaText(p.verwendungszweck, 140).text;
  const e2e = p.endeZuEndeId?.trim() || 'NOTPROVIDED';
  return gr(
    'DrctDbtTxInf',
    gr('PmtId', el('EndToEndId', e2e)),
    { n: 'InstdAmt', a: 'Ccy="EUR"', t: centAlsBetrag(p.betragCent) },
    gr(
      'DrctDbtTx',
      gr('MndtRltdInf', el('MndtId', p.mandatsreferenz.trim()), el('DtOfSgntr', p.mandatsdatum)),
    ),
    bank('DbtrAgt', p.schuldnerBic, v),
    gr('Dbtr', el('Nm', name)),
    gr('DbtrAcct', gr('Id', el('IBAN', p.schuldnerIban.replace(/\s+/g, '').toUpperCase()))),
    gr('RmtInf', el('Ustrd', zweck)),
  );
}

function sammler(s: Sammler, e: Einzug, v: Pain008Version): Knoten {
  const g = e.glaeubiger;
  const sum = summen(s.posten);
  return gr(
    'PmtInf',
    el('PmtInfId', s.zahlungsinfoId),
    el('PmtMtd', 'DD'),
    el('BtchBookg', 'true'),
    el('NbOfTxs', String(sum.anzahl)),
    el('CtrlSum', centAlsBetrag(sum.summeCent)),
    gr(
      'PmtTpInf',
      gr('SvcLvl', el('Cd', 'SEPA')),
      gr('LclInstrm', el('Cd', 'CORE')),
      el('SeqTp', s.sequenztyp),
    ),
    el('ReqdColltnDt', s.ausfuehrungsdatum),
    gr('Cdtr', el('Nm', sepaText(g.name, 70).text)),
    gr('CdtrAcct', gr('Id', el('IBAN', g.iban.replace(/\s+/g, '').toUpperCase()))),
    bank('CdtrAgt', g.bic, v),
    el('ChrgBr', 'SLEV'),
    gr(
      'CdtrSchmeId',
      gr(
        'Id',
        gr(
          'PrvtId',
          gr(
            'Othr',
            el('Id', g.glaeubigerId.replace(/\s+/g, '').toUpperCase()),
            gr('SchmeNm', el('Prtry', 'SEPA')),
          ),
        ),
      ),
    ),
    ...s.posten.map((p) => posten(p, v)),
  );
}

/** The check options stored with the run, in the form `einzugPruefen` takes. */
function optionenDesEinzugs(e: Einzug): PruefOptionen {
  const o = e.pruefOptionen;
  if (!o) return {};
  return {
    ...(o.einreichungAm === undefined ? {} : { heute: o.einreichungAm }),
    ...(o.vorlaufBankarbeitstage === undefined
      ? {}
      : { vorlaufBankarbeitstage: o.vorlaufBankarbeitstage }),
  };
}

/**
 * The pain.008 XML of a run. Without `opt` the options stored with the run apply (`pruefOptionen`);
 * given `opt` replaces them as a whole. Throws `EinzugFehler` (with all findings) when a rule is violated;
 * hints (text rewritten into the SEPA set, cut) do not stop it.
 */
export function pain008Erzeugen(
  e: Einzug,
  version: Pain008Version = STANDARD_VERSION,
  opt?: PruefOptionen,
): string {
  const befunde = einzugPruefen(e, opt ?? optionenDesEinzugs(e));
  if (befunde.some((b) => b.ebene === 'fehler')) throw new EinzugFehler(befunde);
  const sum = summenEinzug(e);
  const wurzel = gr(
    'Document',
    gr(
      'CstmrDrctDbtInitn',
      gr(
        'GrpHdr',
        el('MsgId', e.nachrichtId),
        el('CreDtTm', e.erstelltAm),
        el('NbOfTxs', String(sum.anzahl)),
        el('CtrlSum', centAlsBetrag(sum.summeCent)),
        gr('InitgPty', el('Nm', sepaText(e.glaeubiger.name, 70).text)),
      ),
      ...e.sammler.map((s) => sammler(s, e, version)),
    ),
  );
  wurzel.a = `xmlns="${NAMENSRAUM[version]}"`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n${schreiben(wurzel, 0)}`;
}
