// Own structure check of pain.008 (stand-in for the XSD, which is NOT in the repo): the order of the
// elements and the required ones, as the DK usage of pain.008.001.08 lays them out (from memory of the
// specification: ASSUMPTION, see interne Projektunterlagen). `?` = optional, `*` = repeats.
import type { Knoten } from '../src/testhilfen.ts';

type Regel = readonly [name: string, kind: '' | '?' | '*' | '+', unter?: readonly Regel[]];

// either the BIC or `Othr/Id` (NOTPROVIDED), exactly one of them (checked in the test of the file)
const BANK = (bic: string): readonly Regel[] => [
  [
    'FinInstnId',
    '',
    [
      [bic, '?'],
      ['Othr', '?', [['Id', '']]],
    ],
  ],
];

export const regelnFuer = (bicName: 'BICFI' | 'BIC'): readonly Regel[] => [
  [
    'CstmrDrctDbtInitn',
    '',
    [
      [
        'GrpHdr',
        '',
        [
          ['MsgId', ''],
          ['CreDtTm', ''],
          ['NbOfTxs', ''],
          ['CtrlSum', ''],
          ['InitgPty', '', [['Nm', '']]],
        ],
      ],
      [
        'PmtInf',
        '+',
        [
          ['PmtInfId', ''],
          ['PmtMtd', ''],
          ['BtchBookg', ''],
          ['NbOfTxs', ''],
          ['CtrlSum', ''],
          [
            'PmtTpInf',
            '',
            [
              ['SvcLvl', '', [['Cd', '']]],
              ['LclInstrm', '', [['Cd', '']]],
              ['SeqTp', ''],
            ],
          ],
          ['ReqdColltnDt', ''],
          ['Cdtr', '', [['Nm', '']]],
          ['CdtrAcct', '', [['Id', '', [['IBAN', '']]]]],
          ['CdtrAgt', '', BANK(bicName)],
          ['ChrgBr', ''],
          [
            'CdtrSchmeId',
            '',
            [
              [
                'Id',
                '',
                [
                  [
                    'PrvtId',
                    '',
                    [
                      [
                        'Othr',
                        '',
                        [
                          ['Id', ''],
                          ['SchmeNm', '', [['Prtry', '']]],
                        ],
                      ],
                    ],
                  ],
                ],
              ],
            ],
          ],
          [
            'DrctDbtTxInf',
            '+',
            [
              ['PmtId', '', [['EndToEndId', '']]],
              ['InstdAmt', ''],
              [
                'DrctDbtTx',
                '',
                [
                  [
                    'MndtRltdInf',
                    '',
                    [
                      ['MndtId', ''],
                      ['DtOfSgntr', ''],
                    ],
                  ],
                ],
              ],
              ['DbtrAgt', '', BANK(bicName)],
              ['Dbtr', '', [['Nm', '']]],
              ['DbtrAcct', '', [['Id', '', [['IBAN', '']]]]],
              ['RmtInf', '', [['Ustrd', '']]],
            ],
          ],
        ],
      ],
    ],
  ],
];

/** Problems of the node against the rules (empty = fits). The Othr/NOTPROVIDED form is tried when a BIC is missing. */
export function strukturProbleme(k: Knoten, regeln: readonly Regel[], pfad = k.name): string[] {
  const p: string[] = [];
  let i = 0;
  for (const [name, kind, unter] of regeln) {
    const n0 = i;
    while (k.kinder[i]?.name === name) {
      i++;
      if (kind === '' || kind === '?') break;
    }
    const anzahl = i - n0;
    if ((kind === '' || kind === '+') && anzahl === 0)
      p.push(`${pfad}: Pflichtelement ${name} fehlt oder steht an falscher Stelle`);
    if (kind === '' && anzahl > 1) p.push(`${pfad}: ${name} mehrfach`);
    if (unter)
      for (const x of k.kinder.slice(n0, i))
        p.push(...strukturProbleme(x, unter, `${pfad}/${name}`));
  }
  if (i !== k.kinder.length)
    p.push(
      `${pfad}: unerwartetes Element ${k.kinder[i]?.name ?? '?'} (Reihenfolge oder unbekannt)`,
    );
  return p;
}
