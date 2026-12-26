/**
 * Merker til HTML-elementer som skal telles når de brukes.
 *
 * Mange av blokkene og lenkene som telles, står i komponenter som tegnes på
 * serveren og ikke har noe skript. I stedet for å gjøre dem om til
 * klientkomponenter får de et `data-`-merke herfra, og én felles lytter i
 * `components/Analytics.tsx` sender hendelsen. Fila har ingen avhengigheter,
 * så den kan brukes fra både server- og klientkomponenter.
 *
 * Listene er lukket med vilje: et nytt merke må legges til her før det kan
 * brukes, slik at hendelsesnavnene forblir få og stabile.
 */

/** Sammenfoldede blokker der vi vil vite om noen åpner dem. */
export const DETAILS_BLOCKS = [
  "source-disagreement",
  "absence",
  "referat",
  "observations",
  "transfer-source",
] as const;
export type DetailsBlock = (typeof DETAILS_BLOCKS)[number];

/** Grupper av videre-lenker mellom sidetypene. */
export const ONWARD_BLOCKS = [
  "record-mentions",
  "story-mentions",
  "history-chapter",
  "cup-run",
  "meetings",
  "same-date",
  "match-nav",
  "clipping-nav",
  "opponent-history",
  "news",
  "pre-match",
  // Ut av arkivet, til avissiden hos Nasjonalbiblioteket.
  "newspaper",
  // Ut av arkivet, til avisas egen sak på nett.
  "newspaper-online",
] as const;
export type OnwardBlock = (typeof ONWARD_BLOCKS)[number];

export const DETAILS_ATTR = "data-track-details";
export const ONWARD_ATTR = "data-track-onward";

/** `<details {...trackDetails("absence")}>` */
export function trackDetails(block: DetailsBlock) {
  return { [DETAILS_ATTR]: block } as Record<typeof DETAILS_ATTR, DetailsBlock>;
}

/** Settes på lenken selv eller et element rundt en gruppe lenker. */
export function trackOnward(block: OnwardBlock) {
  return { [ONWARD_ATTR]: block } as Record<typeof ONWARD_ATTR, OnwardBlock>;
}

export function isDetailsBlock(value: string | null | undefined): value is DetailsBlock {
  return (DETAILS_BLOCKS as readonly string[]).includes(value ?? "");
}

export function isOnwardBlock(value: string | null | undefined): value is OnwardBlock {
  return (ONWARD_BLOCKS as readonly string[]).includes(value ?? "");
}
