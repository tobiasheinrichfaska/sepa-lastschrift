// Checks of SEPA values: IBAN, BIC, mandate reference, creditor id. Pure, no UI, no IO.
//
// Own implementation after the Fragebogen repo (same licence); the algorithms were re-derived and
// re-tested here, deviations are named at the function.
import { auffaellig, fehler, gut, type Pruefergebnis } from './ergebnis.ts';
import { IBAN_GEBIETE, IBAN_LAENGEN, LAENDERCODES } from './laender.ts';

// Letters count as two digits (A = 10 … Z = 35); the remainder is folded in piece by piece.
function mod97(zeichen: string): number {
  let rest = 0;
  for (const z of zeichen) {
    const c = z.charCodeAt(0);
    rest = c <= 57 ? (rest * 10 + c - 48) % 97 : (rest * 100 + c - 55) % 97;
  }
  return rest;
}

const ohneLeerraum = (s: string) => s.replace(/[\s\u00a0]/g, '');

// ---------------------------------------------------------------- IBAN, BIC

/**
 * IBAN (ISO 13616): blanks and case are normalised; shape, length per country, check digits mod 97.
 * Deviation from the Fragebogen: a German IBAN must be `DE` + 20 digits (the Fragebogen accepts
 * letters in the account part for every country). The bank code is not looked up (no Bundesbank
 * list in the app).
 */
export function ibanPruefen(wert: string): Pruefergebnis {
  const iban = ohneLeerraum(wert).toUpperCase();
  if (iban === '') return fehler('Die IBAN ist leer.');
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) {
    return fehler(
      'Eine IBAN beginnt mit dem Länderkürzel und zwei Prüfziffern, zum Beispiel DE, danach folgen Ziffern und Buchstaben.',
      iban,
    );
  }
  const land = iban.slice(0, 2);
  const soll = IBAN_LAENGEN[land];
  if (soll !== undefined && iban.length !== soll) {
    return fehler(`Eine IBAN aus ${land} hat ${soll} Stellen, diese hat ${iban.length}.`, iban);
  }
  if (land === 'DE' && !/^DE\d{20}$/.test(iban)) {
    return fehler('Eine deutsche IBAN besteht nach „DE“ nur aus Ziffern.', iban);
  }
  if (mod97(iban.slice(4) + iban.slice(0, 4)) !== 1) {
    return fehler('Die IBAN stimmt nicht (Prüfziffer). Bitte noch einmal vergleichen.', iban);
  }
  return soll === undefined
    ? gut(iban, 'Das Länderkürzel ist nicht bekannt; die Länge der IBAN wurde nicht geprüft.')
    : gut(iban);
}

/** The parts of a German IBAN (`DE` + 2 check digits + 8 bank code + 10 account); else `undefined`. */
export function ibanTeile(iban: string): { blz: string; konto: string } | undefined {
  const i = ohneLeerraum(iban).toUpperCase();
  return /^DE\d{20}$/.test(i) ? { blz: i.slice(4, 12), konto: i.slice(12) } : undefined;
}

/**
 * BIC (ISO 9362): 8 or 11 characters — 4 letters bank, 2 letters country (an existing ISO code),
 * 2 letters/digits place, optionally 3 for the branch. Blanks and case are normalised.
 */
export function bicPruefen(wert: string): Pruefergebnis {
  const bic = ohneLeerraum(wert).toUpperCase();
  if (bic === '') return fehler('Der BIC ist leer.');
  if (!/^[A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?$/.test(bic)) {
    return fehler(
      'Der BIC hat 8 oder 11 Stellen: 4 Buchstaben für die Bank, 2 für das Land, 2 Zeichen für den Ort und gegebenenfalls 3 für die Filiale.',
      bic,
    );
  }
  if (!LAENDERCODES.has(bic.slice(4, 6))) {
    return fehler(`Im BIC ist „${bic.slice(4, 6)}“ kein bekanntes Länderkürzel.`, bic);
  }
  return gut(bic);
}

/** Does the country of the BIC fit that of the IBAN? A note (`ok: true`) if not; both must be given. */
export function bicPasstZuIban(iban: string, bic: string): Pruefergebnis {
  const i = ohneLeerraum(iban).toUpperCase();
  const b = ohneLeerraum(bic).toUpperCase();
  if (i.length < 2 || b.length < 6) return gut(b);
  const ibanLand = i.slice(0, 2);
  const bicLand = b.slice(4, 6);
  const passt = bicLand === ibanLand || (IBAN_GEBIETE[ibanLand] ?? []).includes(bicLand);
  return passt
    ? gut(b)
    : gut(b, `Das Land des BIC (${bicLand}) passt nicht zur IBAN (${ibanLand}).`);
}

/**
 * The BIC cannot be derived from the IBAN: neither the Fragebogen nor this app carries the
 * Bundesbank's bank directory. Within SEPA the BIC is not needed for a direct debit anyway.
 */
export function bicAusIban(iban: string): Pruefergebnis {
  const teile = ibanTeile(iban);
  return auffaellig(
    teile
      ? `Der BIC ist aus der Bankleitzahl ${teile.blz} nicht ermittelbar (kein Bankverzeichnis in der App). Für SEPA-Lastschriften ist er nicht nötig.`
      : 'Der BIC ist aus dieser IBAN nicht ermittelbar. Für SEPA-Lastschriften im SEPA-Raum ist er nicht nötig.',
  );
}

// -------------------------------------------------------- SEPA identifiers

/**
 * SEPA mandate reference: 1 to 35 characters of the SEPA set (letters without umlauts, digits,
 * `'+?/:().,-`), no blanks (the Fragebogen's rule for German banks).
 */
export function mandatsreferenzPruefen(wert: string): Pruefergebnis {
  const text = wert.trim();
  if (text === '') return fehler('Die Mandatsreferenz ist leer.');
  return /^[A-Za-z0-9'+?/:().,-]{1,35}$/.test(text)
    ? gut(text)
    : fehler(
        "Die Mandatsreferenz hat höchstens 35 Zeichen: Buchstaben ohne Umlaute, Ziffern und + ? / - : ( ) . , ', ohne Leerzeichen.",
        text,
      );
}

/**
 * SEPA creditor identifier (Deutsche Bundesbank): country, two check digits computed like the
 * IBAN's (ISO 13616) but without the business code (positions 5–7, default ZZZ), then the national
 * part — in Germany 11 digits, 18 characters in all.
 */
export function glaeubigerIdPruefen(wert: string): Pruefergebnis {
  const id = ohneLeerraum(wert).toUpperCase();
  if (id === '') return fehler('Die Gläubiger-Identifikationsnummer ist leer.');
  const form =
    /^[A-Z]{2}\d{2}[A-Z0-9]{3}[A-Z0-9]{1,28}$/.test(id) &&
    (!id.startsWith('DE') || /^DE\d{2}[A-Z0-9]{3}\d{11}$/.test(id));
  if (!form) {
    return fehler(
      'Die Gläubiger-Identifikationsnummer beginnt mit dem Länderkürzel und zwei Prüfziffern; in Deutschland hat sie 18 Stellen, zum Beispiel DE98ZZZ09999999999.',
      id,
    );
  }
  return mod97(id.slice(7) + id.slice(0, 4)) === 1
    ? gut(id)
    : fehler('Die Gläubiger-Identifikationsnummer stimmt nicht (Prüfziffer).', id);
}
