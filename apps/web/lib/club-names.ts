/**
 * Skrivemåtene kildene bruker, uten dem siden alt viser.
 *
 * Arkivet lagrer hver skrivemåte også med små bokstaver, for å kjenne igjen et
 * navn uansett hvordan kilden skriver det. Til leseren ble det «Sportsklubben
 * Brann, sportsklubben brann». Den med store bokstaver står først i dataene, og
 * er den som beholdes.
 */
export function otherSpellings(variants: string[], shown: (string | null)[]): string[] {
  const seen = new Set(shown.flatMap((name) => (name ? [name.toLowerCase()] : [])));
  return variants.filter((variant) => {
    const key = variant.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
