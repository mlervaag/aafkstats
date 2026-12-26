import { hash } from "./hash";
import type { MyMatch } from "./my-matches";

/**
 * Lista fra «Mine kamper» pakket i en lenke, for å flytte den til en annen
 * enhet.
 *
 * Lista står etter # i adressen. Den delen sender nettleseren aldri til
 * tjeneren, og `redactEvent` fjerner den fra det statistikken ser. Uten det
 * siste ville Vercel fått hele lista, for målingen leser adressen på siden.
 *
 * Først står antallet, så en lenke som ble kuttet på veien, ikke gir en kortere
 * liste uten at noen merker det. Så er hver kamp antall dager siden forrige kamp
 * i lista og én byte som skiller kamper på samme dag. Med hele kamp-ID-en ville hundre kamper blitt fire tusen
 * tegn, og da kutter mange meldingsapper lenken. Slik blir de rundt tre hundre.
 */

export const LINK_KEY = "liste";

/** Første tegn i lenken. Endres pakkingen, må gamle lenker fortsatt kunne kjennes igjen. */
const VERSION = "1";
const EPOCH = Date.UTC(1900, 0, 1);
const DAY = 86_400_000;
/** Langt over antallet kamper AaFK har spilt. */
const MAX_MATCHES = 10_000;

export interface LinkedMatch {
  date: string;
  /** Kjennetegnet på lagene, for dager med to kamper. */
  mark: number;
}

const markOf = (id: string) => hash(id.slice(11)) & 0xff;

/** Et tall med sju bit i hver byte. Den åttende sier at det kommer mer. */
function pushNumber(bytes: number[], value: number) {
  let rest = value;
  while (rest > 0x7f) {
    bytes.push((rest & 0x7f) | 0x80);
    rest >>>= 7;
  }
  bytes.push(rest);
}

export function encodeMatches(ids: readonly string[]): string {
  const days = [...new Set(ids)].sort().map((id) => ({
    day: Math.round((Date.parse(`${id.slice(0, 10)}T00:00:00Z`) - EPOCH) / DAY),
    mark: markOf(id),
  }));
  const bytes: number[] = [];
  pushNumber(bytes, days.length);
  let previous = 0;
  for (const { day, mark } of days) {
    pushNumber(bytes, day - previous);
    bytes.push(mark);
    previous = day;
  }
  const base64 = btoa(String.fromCharCode(...bytes));
  return VERSION + base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Kampene i lenken, eller null når den er kuttet, endret eller noe helt annet. */
export function decodeMatches(text: string): LinkedMatch[] | null {
  if (!text.startsWith(VERSION) || !/^[\w-]+$/.test(text)) return null;
  let binary: string;
  try {
    binary = atob(text.slice(1).replace(/-/g, "+").replace(/_/g, "/"));
  } catch {
    return null;
  }
  let at = 0;
  const readByte = (): number => (at < binary.length ? binary.charCodeAt(at++) : Number.NaN);
  const readNumber = (): number => {
    let value = 0;
    // Tre byte rekker til to millioner. Alt over er verken et antall eller en dato herfra.
    for (let shift = 0; shift <= 14; shift += 7) {
      const byte = readByte();
      if (Number.isNaN(byte)) return byte;
      value |= (byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) return value;
    }
    return Number.NaN;
  };

  const count = readNumber();
  if (!(count > 0 && count <= MAX_MATCHES)) return null;
  const found: LinkedMatch[] = [];
  let day = 0;
  while (found.length < count) {
    day += readNumber();
    const mark = readByte();
    if (Number.isNaN(day) || Number.isNaN(mark)) return null;
    found.push({ date: new Date(EPOCH + day * DAY).toISOString().slice(0, 10), mark });
  }
  return at === binary.length ? found : null;
}

/** Lista i adressens #-del. `null` uten liste, `"broken"` når den er der, men ikke lar seg lese. */
export function listFromHash(fragment: string): LinkedMatch[] | "broken" | null {
  const prefix = `#${LINK_KEY}=`;
  if (!fragment.startsWith(prefix)) return null;
  return decodeMatches(fragment.slice(prefix.length)) ?? "broken";
}

/**
 * Finner kampene i arkivet slik det er nå.
 *
 * Er det bare én kamp den dagen, er det den, også om et av lagene har fått ny
 * ID siden lenken ble laget. Er det flere, må kjennetegnet stemme.
 */
export function findLinked(linked: readonly LinkedMatch[], matches: readonly MyMatch[]): { ids: string[]; missing: number } {
  const byDate = new Map<string, string[]>();
  for (const match of matches) byDate.set(match.date, [...(byDate.get(match.date) ?? []), match.id]);
  const ids = new Set<string>();
  let missing = 0;
  for (const { date, mark } of linked) {
    const same = byDate.get(date) ?? [];
    const id = same.length === 1 ? same[0] : same.find((candidate) => markOf(candidate) === mark);
    if (id) ids.add(id);
    else missing += 1;
  }
  return { ids: [...ids], missing };
}
