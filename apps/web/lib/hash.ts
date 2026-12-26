/** FNV-1a. Gir samme tall for samme tekst hver gang. Ikke til noe som skal være hemmelig. */
export function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 0x01000193);
  }
  // Uten et siste omrør havner tekster som bare skiller seg på slutten, ved siden av hverandre.
  value ^= value >>> 15;
  value = Math.imul(value, 0x2c1b3c6d);
  value ^= value >>> 12;
  return value >>> 0;
}
