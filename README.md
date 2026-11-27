# sepa-lastschrift

**Status:** early (0.1.0), **not reviewed** (no security or specialist review); not published to npm. API names and messages are German.

SEPA Core direct debit files (`pain.008.001.08` / `.02`) and everything needed to check them, as pure
TypeScript: no UI, no IO, no dependencies. Written for a club's membership fees, usable for any small
direct debit run.

## What it does

- `pain008Erzeugen(einzug, version?, options?)`: writes the XML of a run; throws `EinzugFehler` with all
  findings if a rule is violated.
- `einzugPruefen`: validates a run (amounts, dates, sequence types, identifiers, SEPA character set,
  lead time in TARGET bank days); every rule yields a `Befund` (`fehler` blocks, `hinweis` informs).
- `sepaText` / `istSepaKennung`: free text rewritten into the SEPA character set; identifiers are checked, never rewritten.
- TARGET bank days (`istBankarbeitstag`, `bankarbeitstagePlus`, `fruehesterAusfuehrungstag`, …).
- Value checks: `ibanPruefen`, `bicPruefen`, `bicPasstZuIban`, `mandatsreferenzPruefen`, `glaeubigerIdPruefen`.

The input is the module's own types (`Einzug`, `Sammler`, `Posten`, `Glaeubiger`); the caller maps its data onto them.

## Example

```ts
import { pain008Erzeugen, type Einzug } from 'sepa-lastschrift';

const einzug: Einzug = {
  nachrichtId: 'MSG-20261120-1',
  erstelltAm: '2026-11-20T10:00:00',
  glaeubiger: {
    name: 'Example Club',
    iban: 'DE89370400440532013000',
    glaeubigerId: 'DE98ZZZ09999999999',
  },
  sammler: [
    {
      zahlungsinfoId: 'MSG-20261120-1-RCUR',
      ausfuehrungsdatum: '2026-11-23',
      sequenztyp: 'RCUR',
      posten: [
        {
          betragCent: 1500,
          mandatsreferenz: 'MV-001004',
          mandatsdatum: '2019-09-01',
          schuldnerName: 'Erika Mustermann',
          schuldnerIban: 'DE02120300000000202051',
          verwendungszweck: 'Membership fee 2026',
        },
      ],
    },
  ],
};
const xml = pain008Erzeugen(einzug, 'pain.008.001.08', { heute: '2026-11-20' });
```

## Limits

- The element order and German usage rules follow the DK specification from memory; the file was **not**
  checked against the official XSD or a bank's portal yet.
- Only SEPA Core (no B2B), EUR, one creditor per file. No bank directory: the BIC is not derived from the IBAN.
- Texts are German (messages and findings).

## Tests

`npm test`; `sepa-lastschrift/testhilfen` exports the test fixtures
for adapters' tests.

## Licence

AGPLv3 (`LICENSE`) or a commercial licence (`LICENSE_COMMERCIAL.md`).
