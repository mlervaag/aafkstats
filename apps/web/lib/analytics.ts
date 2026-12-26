/**
 * Måling av bruk — hva som telles, og hva som aldri gjør det.
 *
 * Arkivet er et åpent prosjekt uten innlogging og uten noe å selge. Det eneste
 * målingen skal svare på er om portalen virker: finner folk fram til innholdet,
 * gir spørrefunksjonen svar, og kommer frivillige gjennom bidrags- og
 * verifiseringsløypene? Alt annet er unødvendig å samle inn.
 *
 * Derfor er to ting bestemt her, ikke i komponentene:
 *
 *   1. Ingen fritekst, URL eller innholds-ID legges i egendefinerte hendelser.
 *      Spørsmål, bidrag og kildehenvisninger telles bare som grove hendelser —
 *      aldri med innholdet. Egenskapene under er en lukket liste, så det ikke
 *      kan skje ved et uhell senere.
 *   2. Nettleserens eget signal respekteres. Sier den «ikke spor meg», sendes
 *      ingenting — heller ikke sidevisninger. Det koster noen prosent i
 *      tallene, og er billig for et prosjekt som ellers ber om tillit.
 *
 * Vercel Web Analytics og Speed Insights setter ingen informasjonskapsler og
 * lagrer ingen IP-adresse, så vi trenger ikke samtykkebanner for dem.
 */

import { useEffect } from "react";
import { track } from "@vercel/analytics";
import type { DetailsBlock, OnwardBlock } from "./analytics-attrs";
import type { SearchKind } from "./search";

/**
 * Hendelsene vi teller, med de eneste egenskapene hver av dem kan ha.
 *
 * Verdiene er bevisst grovkornede: «forslag» eller «skjema», ikke hvilket
 * spørsmål. Et tall må være en måling (sekunder, plassering), ikke en id.
 */
interface EventProperties {
  /** Noen sendte inn et spørsmål til AI-en. */
  "ask-submitted": { source: "form" | "suggestion" | "followup" | "typed-followup" | "site-search" };
  /** Spørsmålet er ferdig besvart — eller feilet. Sier om funksjonen holder. */
  "ask-answered": { status: "ok" | "error"; seconds: number };
  /**
   * Noen åpnet et treff i direktesøket. Målet på om søket traff: hva slags side det
   * var, og hvor langt ned i lista. Teksten og hvilket treff det var, lagres aldri.
   */
  "search-opened": { kind: SearchKind; position: number };
  /** Modellen foreslo ett konkret neste arkivoppslag. */
  "followup-shown": Record<string, never>;
  /** Brukeren fortsatte med forslaget. */
  "followup-yes": Record<string, never>;
  /** Brukeren avsluttet forslaget lokalt. */
  "followup-no": Record<string, never>;
  /** Synlig svartekst ble kopiert. */
  "answer-copied": Record<string, never>;
  /** Noen begynte å dokumentere én av de manuelle kontrollsakene. */
  "verification-started": {
    category: "role" | "identity" | "match" | "source_reading" | "club";
  };
  /** En oppgitt kilde ble åpnet fra kontrollsaken. Ingen kilde-ID eller URL sendes. */
  "verification-source-opened": {
    category: "role" | "identity" | "match" | "source_reading" | "club";
  };
  /** Kontrollsaken ble hoppet over lokalt. */
  "verification-skipped": {
    category: "role" | "identity" | "match" | "source_reading" | "club";
  };
  /** Et dokumentert svar ble sendt, eller forsøket feilet. */
  "verification-submitted": {
    category: "role" | "identity" | "match" | "source_reading" | "club";
    evidence: "listed_source" | "new_url" | "bibliographic";
    status: "ok" | "error";
    seconds: number;
  };
  "newspaper-verification-open-source": {
    category: "match";
    year: number;
    discovery_status: "confirmed" | "probable" | "ambiguous" | "conflict" | "not_found";
  };
  "newspaper-verification-shown": {
    category: "match";
    year: number;
    discovery_status: "confirmed" | "probable" | "ambiguous" | "conflict" | "not_found";
  };
  "newspaper-verification-answer": {
    category: "match";
    answer: "yes" | "no" | "inconclusive";
    year: number;
    discovery_status: "confirmed" | "probable" | "ambiguous" | "conflict" | "not_found";
    seconds: number;
  };
  "newspaper-verification-submitted": {
    category: "match";
    answer: "yes" | "no" | "inconclusive";
    year: number;
    discovery_status: "confirmed" | "probable" | "ambiguous" | "conflict" | "not_found";
    seconds: number;
    submission_status: "ok" | "error";
  };
  "newspaper-verification-skipped": {
    category: "match";
    year: number;
    discovery_status: "confirmed" | "probable" | "ambiguous" | "conflict" | "not_found";
    seconds: number;
  };
  /** Bidragsskjemaet ble åpnet. `has_prompt` når det kom fra et konkret spørsmål på siden. */
  "contribution-opened": {
    scope: "match" | "season" | "person" | "archive";
    kind: "memory" | "correction" | "missing" | "story";
    has_prompt: boolean;
  };
  /** Et bidrag ble sendt, eller forsøket feilet. Innhold og mål-ID sendes aldri. */
  "contribution-submitted": {
    scope: "match" | "season" | "person" | "archive";
    kind: "memory" | "correction" | "missing" | "story";
    status: "ok" | "error";
    has_source: boolean;
    has_prompt: boolean;
  };
  /**
   * «Del» ble brukt. `page` er sidetypen lenken peker på, utledet av stien, og
   * `method` om telefonens delingsmeny ble åpnet eller lenken kopiert.
   */
  share: { page: PageType; method: "menu" | "copy" };
  /** Noen byttet visning i en fanerad, f.eks. stallens «Kamp for kamp». */
  "view-switched": { view: "squad-matches" | "squad-numbers" };
  /** Noen åpnet en sammenfoldet blokk. Se `DetailsBlock` i `lib/analytics-attrs`. */
  "details-opened": { block: DetailsBlock; page: PageType };
  /** Noen fulgte en videre-lenke til en annen side, eller til avisa bak. Se `OnwardBlock`. */
  "onward-clicked": { block: OnwardBlock; page: PageType };
  /**
   * «Mine kamper» ble brukt: et kryss (én gang per sidevisning), en liste lastet
   * ned eller hentet inn, eller en lenke laget eller brukt. Sendes bare fra selve siden. Hendelser har
   * adressen de skjedde på med seg, så et kryss på en kampside ville fortalt
   * hvilken kamp noen har vært på, og det lover siden at vi ikke får vite.
   */
  "my-matches": { action: "ticked" | "downloaded" | "uploaded" | "link-made" | "link-used" };
  /** Noen kopierte ett faktum, eller alle foran en kamp, på siden for redaksjoner. */
  "press-copied": { what: "fact" | "all" | "credit"; status: "ok" | "error" };
  /** Alle fem spørsmålene i dagens quiz er besvart. Hvilke svar som ble gitt, sendes ikke. */
  "quiz-finished": { correct: number };
  /** Et filter ble brukt. Sendes én gang per filter og sidevisning, ikke per klikk. */
  "filter-used": { list: FilterList; filter: FilterKey };
  /** Et søk ga null treff og ble stående. Søketeksten sendes aldri. */
  "search-empty": { where: "site" | "sources" | "players" };
}

/**
 * Sidetypen en sti hører til. Grovt nok til å vise hvor noe brukes, uten at
 * hvilken kamp eller person det gjaldt følger med.
 */
export type PageType =
  | "home" | "match" | "person" | "fact" | "season" | "opponent" | "source" | "story"
  | "record" | "day" | "wanted" | "news" | "history" | "other";

export type FilterList = "player-career" | "coach-log" | "players" | "sources";
export type FilterKey =
  | "season" | "competition" | "role" | "event" | "venue" | "opponent" | "basis" | "result"
  | "decade" | "type";

export function pageTypeOf(path: string): PageType {
  const [first = "", second, third] = path.split(/[?#]/)[0].split("/").filter(Boolean);
  if (first === "") return "home";
  if (first === "personer" && second && third === "fakta") return "fact";
  const types: Record<string, PageType> = {
    kamp: "match",
    personer: "person",
    sesong: "season",
    motstander: "opponent",
    kilder: "source",
    historier: "story",
    rekorder: "record",
    "pa-denne-dagen": "day",
    etterlyst: "wanted",
    nytt: "news",
    historie: "history",
  };
  // Oversiktene (/personer, /kilder …) er ikke samme sidetype som en enkelt side.
  if (!second && first !== "nytt" && first !== "historie") return "other";
  return types[first] ?? "other";
}

/** Sant når nettleseren ikke har bedt om å slippe sporing. */
function trackingAllowed(): boolean {
  if (typeof navigator === "undefined") return false;
  const signals = navigator as Navigator & { globalPrivacyControl?: boolean };
  return navigator.doNotTrack !== "1" && signals.globalPrivacyControl !== true;
}

/**
 * Filteret alle hendelser passerer før de sendes, sidevisninger inkludert.
 *
 * Nettstedet legger ikke søketekst i URL-en i dag, men det er én rute unna å
 * gjøre det. Spørrestrengen strippes derfor her, slik at et framtidig
 * `?q=…` ikke stille begynner å havne i statistikken.
 *
 * Det etter # fjernes også. Nettleseren sender det ikke til tjeneren, men
 * målingen leser adressen på siden og ville sendt det. Der ligger lista når noen
 * flytter «Mine kamper» til en annen enhet.
 */
export function redactEvent<T extends { url: string }>(event: T): T | null {
  if (!trackingAllowed()) return null;
  try {
    const url = new URL(event.url);
    url.search = "";
    url.hash = "";
    return { ...event, url: url.toString() };
  } catch {
    return event;
  }
}

/** Teller en hendelse. Gjør ingenting utenfor nettleseren eller uten samtykke. */
export function trackEvent<Name extends keyof EventProperties>(
  name: Name,
  properties: EventProperties[Name],
): void {
  if (!trackingAllowed()) return;
  track(name, properties);
}

const filtersSeen = new Set<string>();

/**
 * Teller at et filter er tatt i bruk, men bare første gang per sidevisning.
 * Det er bruken av filteret vi vil se, ikke hvor mange ganger noen klikker
 * fram og tilbake i det.
 */
export function trackFilterOnce(list: FilterList, filter: FilterKey): void {
  const key = `${window.location.pathname}|${list}|${filter}`;
  if (filtersSeen.has(key)) return;
  filtersSeen.add(key);
  trackEvent("filter-used", { list, filter });
}

/**
 * Hvor lenge et tomt søk må bli stående før det telles. Kortere, og hvert
 * halvskrevne ord på vei mot et treff ville blitt talt som et bom.
 */
const EMPTY_SEARCH_DELAY_MS = 1500;

/**
 * Teller et søk som står uten treff. `query` brukes bare til å starte telleren
 * på nytt når teksten endres, og sendes aldri.
 */
export function useEmptySearchTracking(
  where: EventProperties["search-empty"]["where"],
  query: string,
  empty: boolean,
): void {
  const text = query.trim();
  useEffect(() => {
    if (!empty || text.length < 2) return;
    const timer = window.setTimeout(() => trackEvent("search-empty", { where }), EMPTY_SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [where, text, empty]);
}

/**
 * Valgfri tredjepart ved siden av Vercel, satt med miljøvariabler.
 *
 * Vercel Web Analytics er nok til daglig, men på Hobby-planen tar den vare på
 * de siste 30 dagene. Et arkiv som dette er interessant over sesonger, ikke
 * uker. Står variablene tomt skjer ingenting — da kjører vi bare på Vercel.
 *
 * `NEXT_PUBLIC_PLAUSIBLE_SRC` finnes for selvhostet Plausible eller Umami,
 * som lastes på samme måte fra et eget domene.
 */
export const externalAnalytics = {
  domain: process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN ?? "",
  src: process.env.NEXT_PUBLIC_PLAUSIBLE_SRC ?? "https://plausible.io/js/script.js",
} as const;
