/**
 * Utfallet av en straffesparkkonkurranse, sett fra AaFK.
 *
 * Kampen står fortsatt som uavgjort i `result`: målforskjell, seiersprosent,
 * poeng og rekker regnes på stillingen etter ordinær tid og ekstraomganger,
 * slik serietabeller og statistikkførere gjør. Men den skal aldri leses som
 * en vanlig uavgjortkamp. AaFK gikk videre (eller røk ut), og det må stå på
 * hver rad der kampen vises. Dette feltet bærer det fram til visningen.
 *
 * null: kampen ble ikke avgjort på straffer, eller vi vet ikke hvem som vant.
 */
export type Shootout = "won" | "lost" | null;

export function shootoutOf(decidedOnPenalties: number | boolean | null, wonOnPenalties: number | boolean | null): Shootout {
  if (!decidedOnPenalties || wonOnPenalties === null || wonOnPenalties === undefined) return null;
  return wonOnPenalties === true || wonOnPenalties === 1 ? "won" : "lost";
}

/** Kolonnene `shootoutOf` leser, til bruk i SELECT mot `matches`-viewet. */
export const SHOOTOUT_COLUMNS = "decided_on_penalties, won_on_penalties";
