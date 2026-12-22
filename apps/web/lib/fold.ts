/**
 * Samme form for «Aarøy», «Årøy», «aaroy» og «Aaroey».
 *
 * Mange skriver uten æ, ø og å, og klubber og spillere er stavet på flere måter i
 * kildene. Begge sider av sammenligningen går gjennom denne, så det gjør ikke noe
 * at resultatet ikke er et ord.
 */
export function fold(value: string): string {
  return value
    .toLocaleLowerCase("nb")
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/a[ae]/g, "a")
    .replace(/oe/g, "o");
}
