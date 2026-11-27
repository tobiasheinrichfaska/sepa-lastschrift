// Public entry of `sepa-lastschrift`: SEPA Core direct debit files (pain.008) and the checks around them.
// Pure logic: no UI, no IO, no dependency. The input types are the module's own (`Einzug`, `Sammler`,
// `Posten`, `Glaeubiger`); the caller maps its own data onto them.
export { auffaellig, fehler, gut } from './ergebnis.ts';
export type { Pruefergebnis } from './ergebnis.ts';
export {
  ab,
  bankarbeitstagePlus,
  istBankarbeitstag,
  monatePlus,
  osterSonntag,
  tagePlus,
  targetFeiertage,
} from './bankarbeitstage.ts';
export { IBAN_GEBIETE, IBAN_LAENGEN, LAENDERCODES } from './laender.ts';
export { NAMENSRAUM, pain008Erzeugen } from './pain008.ts';
export {
  LAENGE_KENNUNG,
  LAENGE_NAME,
  LAENGE_ZWECK,
  MAX_BETRAG_CENT,
  SEPA_LAENDER,
  STANDARD_VORLAUF,
  centAlsBetrag,
  einzugPruefen,
  euroInCent,
  fruehesterAusfuehrungstag,
  summen,
  summenEinzug,
} from './pruefen.ts';
export type { PruefOptionen } from './pruefen.ts';
export {
  bicAusIban,
  bicPasstZuIban,
  bicPruefen,
  glaeubigerIdPruefen,
  ibanPruefen,
  ibanTeile,
  mandatsreferenzPruefen,
} from './pruefwerte.ts';
export { istTag } from './tag.ts';
export type { Tag } from './tag.ts';
export { EinzugFehler, SEQUENZTYPEN, STANDARD_VERSION } from './typen.ts';
export type {
  Befund,
  Ebene,
  Einzug,
  EinzugPruefOptionen,
  Glaeubiger,
  Pain008Version,
  Posten,
  Sammler,
  Sequenztyp,
  Summen,
} from './typen.ts';
export { SEPA_ZEICHEN, istSepaKennung, sepaText } from './zeichen.ts';
export type { SepaText } from './zeichen.ts';
