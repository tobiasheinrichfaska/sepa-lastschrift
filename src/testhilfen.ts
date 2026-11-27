import type { Einzug, Posten } from './typen.ts';

// valid example IBANs (the well-known documentation ones)
export const IBAN_A = 'DE89370400440532013000';
export const IBAN_B = 'DE02120300000000202051';

export type PostenTeil = { [K in keyof Posten]?: Posten[K] | undefined };
export const posten = (extra: PostenTeil = {}): Posten =>
  ({
    betragCent: 1500,
    mandatsreferenz: 'MV-001004',
    mandatsdatum: '2019-09-01',
    schuldnerName: 'Erika Mustermann',
    schuldnerIban: IBAN_B,
    schuldnerBic: 'BYLADEM1001',
    verwendungszweck: 'Mitgliedsbeitrag 2026',
    endeZuEndeId: 'BV-0000001004-20261201',
    ...extra,
  }) as Posten;

/** 2026-11-20 is a Friday; 2026-11-23 the next bank day. */
export const einzug = (extra: Partial<Einzug> = {}): Einzug => ({
  nachrichtId: 'BV20261120100000',
  erstelltAm: '2026-11-20T10:00:00',
  glaeubiger: {
    name: 'Bürgerverein Beispielstadt e.V.',
    iban: IBAN_A,
    glaeubigerId: 'DE98ZZZ09999999999',
  },
  sammler: [
    {
      zahlungsinfoId: 'BV20261120100000-RCUR',
      ausfuehrungsdatum: '2026-11-23',
      sequenztyp: 'RCUR',
      posten: [posten(), posten({ betragCent: 2050, mandatsreferenz: 'MV-001013' })],
    },
  ],
  ...extra,
});

// ---- a tiny XML reader for our own output (no attributes besides Ccy/xmlns, no mixed content) ----
export interface Knoten {
  readonly name: string;
  readonly attr: string;
  readonly text: string;
  readonly kinder: Knoten[];
}

export function xmlLesen(xml: string): Knoten {
  const re = /<(\/?)([A-Za-z0-9]+)([^>]*?)(\/?)>|([^<]+)/g;
  const wurzel: Knoten = { name: '#root', attr: '', text: '', kinder: [] };
  const stapel: Knoten[] = [wurzel];
  const decl = xml.replace(/^<\?xml[^>]*\?>\s*/, '');
  for (const m of decl.matchAll(re)) {
    const oben = stapel[stapel.length - 1] as Knoten;
    if (m[5] !== undefined) {
      if (m[5].trim() !== '') (oben as { text: string }).text += m[5];
    } else if (m[1] === '/') {
      if (oben.name !== m[2]) throw new Error(`Schlusstag ${m[2]} passt nicht zu ${oben.name}`);
      stapel.pop();
    } else {
      const k: Knoten = { name: m[2] as string, attr: (m[3] ?? '').trim(), text: '', kinder: [] };
      oben.kinder.push(k);
      if (m[4] !== '/') stapel.push(k);
    }
  }
  if (stapel.length !== 1) throw new Error('XML nicht geschlossen');
  return wurzel.kinder[0] as Knoten;
}
