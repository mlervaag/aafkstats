import type { PreservationException } from "../preservation-exceptions.js";
import { isUnicodeRepair, type PreservationChangeDetail, type PreservationStatus } from "./preservation.js";

/**
 * Arkivdomener som er omfattet av det generelle bevaringsvernet.
 *
 * `data/people/` har sin egen semantiske motor i `preservation.ts` og er
 * bevisst ikke med her — den kjenner rollestruktur, coach spells og
 * konfliktblokker, og gir langt bedre meldinger enn en generisk strukturdiff.
 */
export type ArchiveDomain =
  | "source"
  | "source_result"
  | "match"
  | "observation"
  | "organization_snapshot";

export interface ArchiveDomainSpec {
  domain: ArchiveDomain;
  /** Katalog relativt til repo-roten. */
  dir: string;
  /** Filter for hvilke filer i katalogen som hører til domenet. */
  filterFile?: (file: string) => boolean;
}

/**
 * Katalogene som må være strengt additive. Rekkefølgen styrer rapportrekkefølgen.
 */
export const ARCHIVE_DOMAIN_SPECS: ArchiveDomainSpec[] = [
  { domain: "source", dir: "data/sources" },
  { domain: "source_result", dir: "data/source-results" },
  {
    domain: "match",
    dir: "data/seasons",
    filterFile: (file) => file.includes("/matches/"),
  },
  {
    domain: "observation",
    dir: "data/observations",
    filterFile: (file) => !file.replace(/^data\/observations\//, "").includes("/"),
  },
  { domain: "organization_snapshot", dir: "data/organization/snapshots" },
];

/**
 * Nøkler som brukes til å pare opp elementer i lister av objekter, i prioritert
 * rekkefølge. Arkivet bruker ulike identifikatorer per entitetstype: `id` for
 * kamper og observasjoner, `no` for enkeltresultater i en source-result-sesong,
 * `year` for sesongblokker, `sourceId` for kildereferanser, `providerId` for
 * leverandørreferanser (`providers[]` på kamper, tabeller og personer).
 *
 * Uten `providerId` her blir en leverandørreferanse paret på eksakt form, og
 * enhver oppdatering av `retrievedAt` eller `fields` — nøyaktig det en ny
 * innhøsting alltid gjør — ser ut som at hele referansen er fjernet.
 */
const LIST_ITEM_KEYS = ["claimId", "id", "no", "year", "sourceId", "personId", "providerId", "date"] as const;

/**
 * Sjekker om en verdi teller som «tom» — altså om overgangen fra den til en
 * konkret verdi er berikelse og ikke tap.
 */
function isEmptyValue(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Stabil serialisering brukt til dyp likhet og til å pare opp listeelementer
 * som ikke har en egen identifikator.
 */
function stableKey(value: unknown): string {
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (Array.isArray(value)) return `[${value.map(stableKey).join(",")}]`;
  if (isPlainObject(value)) {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${k}:${stableKey(value[k])}`).join(",")}}`;
  }
  return `${typeof value}:${String(value)}`;
}

/**
 * Finner identifikatoren for et listeelement, dersom det har en.
 */
function listItemIdentities(item: unknown): Array<{ key: string; value: string }> {
  if (!isPlainObject(item)) return [];
  const list: Array<{ key: string; value: string }> = [];
  for (const key of LIST_ITEM_KEYS) {
    const raw = item[key];
    if (raw !== undefined && raw !== null && String(raw).trim() !== "") {
      list.push({ key, value: String(raw).trim() });
    }
  }
  const nbItemId = typeof item.url === "string" ? nbItemIdentity(item.url) : undefined;
  if (nbItemId) list.push({ key: "nbItemId", value: nbItemId });
  return list;
}

function nbItemIdentity(value: string): string | undefined {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname !== "www.nb.no") return undefined;
    return url.pathname.match(/^\/items\/([a-f0-9]+)\/?$/u)?.[1];
  } catch {
    return undefined;
  }
}

function isNbViewerPageCorrection(path: string, baseValue: unknown, headValue: unknown): boolean {
  if (!/(?:^|\/)(?:accessUrl|pageUrl|url)$/u.test(path)) return false;
  if (typeof baseValue !== "string" || typeof headValue !== "string") return false;
  if (!nbItemIdentity(baseValue) || nbItemIdentity(baseValue) !== nbItemIdentity(headValue)) return false;

  const base = new URL(baseValue);
  const head = new URL(headValue);
  const basePage = base.searchParams.get("page");
  const headPage = head.searchParams.get("page");
  if (!basePage || !headPage || !/^\d+$/u.test(basePage) || !/^\d+$/u.test(headPage) || basePage === headPage) return false;
  base.searchParams.delete("page");
  head.searchParams.delete("page");
  return base.toString() === head.toString();
}

function removeItemFromHeadQueues(headById: Map<string, unknown[]>, item: unknown) {
  if (!isPlainObject(item)) return;
  for (const identity of listItemIdentities(item)) {
    const key = `${identity.key}=${compositeIdentity(item, identity)}`;
    const queue = headById.get(key);
    if (queue) {
      const idx = queue.indexOf(item);
      if (idx >= 0) queue.splice(idx, 1);
    }
  }
}

function findHeadQueueForBaseItem(
  headById: Map<string, unknown[]>,
  baseItem: Record<string, unknown>,
): { key: string; queue: unknown[] } | undefined {
  for (const identity of listItemIdentities(baseItem)) {
    const key = `${identity.key}=${compositeIdentity(baseItem, identity)}`;
    const queue = headById.get(key);
    if (queue && queue.length > 0) {
      return { key, queue };
    }
  }
  return undefined;
}

/**
 * Kildereferanser identifiseres av sourceId **og** side. To referanser til
 * samme kilde på ulike sider er to forskjellige belegg, og begge må bevares.
 */
function compositeIdentity(item: Record<string, unknown>, identity: { key: string; value: string }): string {
  if (identity.key === "sourceId" && item.page !== undefined && item.page !== null) {
    return `${identity.value}:${String(item.page).trim()}`;
  }
  if (identity.key === "personId" && (item.observedTitle !== undefined || item.body !== undefined)) {
    const parts = [identity.value];
    if (item.body !== undefined && item.body !== null) parts.push(String(item.body).trim());
    if (item.observedTitle !== undefined && item.observedTitle !== null) parts.push(String(item.observedTitle).trim());
    return parts.join(":");
  }
  return identity.value;
}

export interface StructuralDiffOptions {
  /** Maksimal dybde. Beskytter mot patologisk dype YAML-trær. */
  maxDepth?: number;
  /** Domenet posten hører til. Styrer hvilke feltspesifikke unntak som gjelder. */
  domain?: ArchiveDomain;
  /**
   * Kampen er gjenkjent som flyttet: samme kamp hos kilden, ny dato. Da er
   * terminfeltene kilden selv har endret ikke tap. Alt annet kontrolleres som
   * før.
   */
  movedMatch?: boolean;
  /**
   * Kampen sto uten utfall i BASE — terminfestet eller utsatt. Da er det som
   * står om den en plan, og kilden kan fortsatt rette planen. Se
   * `OPEN_MATCH_PLAN_FIELDS`.
   */
  openMatch?: boolean;
}

/**
 * `retrievedAt` på en leverandør- eller kildereferanse sier når vi sist så
 * etter, ikke hva vi fant. Den skal oppdateres hver gang kilden hentes på
 * nytt — det er hele poenget med feltet — og er derfor aldri i seg selv tap
 * av historisk informasjon, uansett hvilket arkivdomene den står i.
 */
function isProviderRetrievedAtRefresh(path: string): boolean {
  return path === "retrievedAt" || path.endsWith("/retrievedAt");
}

/**
 * Statusene som betyr at kampen ikke har fått et utfall ennå.
 *
 * `postponed` hører hjemme her, ikke blant utfallene. En utsatt kamp er ikke
 * avgjort — den venter på en ny dato, og blir spilt, avlyst eller dømt senere.
 * Sto den som et utfall, ville arkivet ikke kunne føre inn kampen den dagen
 * den faktisk ble spilt uten en dispensasjon for hver eneste utsettelse.
 */
const OPEN_MATCH_STATUSES = new Set(["scheduled", "postponed"]);

/** Statusene kilden kan konkludere med. Herfra går ingen vei tilbake uten et godkjent unntak. */
const CONCLUDED_MATCH_STATUSES = new Set(["played", "abandoned", "awarded", "cancelled"]);

/** Sto kampen uten utfall? Da er innholdet en plan, ikke et arkivert faktum. */
function isOpenMatch(raw: unknown): boolean {
  if (!isPlainObject(raw)) return false;
  return typeof raw.status === "string" && OPEN_MATCH_STATUSES.has(raw.status);
}

/**
 * Statusovergangene en kamp kan gjøre uten at noe går tapt: fra en åpen status
 * (`scheduled`, `postponed`) til en annen åpen status eller til utfallet kilden
 * har konkludert med. Motsatt vei — eller mellom to konkluderte statuser — er
 * nettopp den typen stille overskriving bevaringsvernet finnes for å fange, og
 * skal fortsatt stanses.
 */
function isMatchStatusOutcome(domain: ArchiveDomain | undefined, path: string, baseValue: unknown, headValue: unknown): boolean {
  if (domain !== "match" || path !== "/status") return false;
  if (typeof baseValue !== "string" || !OPEN_MATCH_STATUSES.has(baseValue)) return false;
  return typeof headValue === "string" && (OPEN_MATCH_STATUSES.has(headValue) || CONCLUDED_MATCH_STATUSES.has(headValue));
}

/**
 * Feltene som utgjør planen for en kamp som ikke er spilt, og bare de.
 *
 * ## Feilen dette retter
 *
 * Lillestrøm–AaFK sto på terminlista til 8. november 2026 med arenaen FotMob
 * oppga i august, «Aaraasen Stadion». Da kampen var spilt, het arenaen
 * «Åråsen Stadion» hos den samme kilden. Rutinen etter kamp førte inn
 * resultatet, og vernet stanset hele kampen som en destruktiv endring av
 * `venueId` (PR #275). Det samme skjedde to ganger med avsparket for
 * Fredrikstad–AaFK, som TV-oppsettet flyttet fra 17:00 til 14:30 (PR #258 og
 * #261), og ble da løst med en dispensasjon for én kamp og ett felt (PR #262).
 *
 * Ingen av delene er tap. Det arkivet har om en kamp som ikke er spilt, er
 * kildens terminliste, og den retter kilden til kampen går. En dispensasjon
 * per rettelse gjør enten rutinen rød hver gang ligaen flytter et avspark, eller
 * lærer den som kjører rutinen å skrive tilbake den gamle verdien for å få
 * grønt — og da står arkivet med et avspark kampen aldri hadde.
 *
 * ## Hvorfor akkurat disse
 *
 * Avspark, arena (og om den er nøytral), runde og dommer er det en terminliste
 * sier om en kamp utover hvem som møtes og hvilken dag. Lagene og konkurransen
 * er kampens identitet og er ikke med. Datoen er heller ikke med: ID-en er
 * bygget av den, så en ny dato er en flytting og har sin egen kontroll
 * (`MATCH_MOVE_FIELDS`), som krever kildens ID.
 *
 * ## Hva som fortsatt stanses
 *
 * Fritaket gjelder bare en verdi som byttes mot en annen. Et planfelt som
 * forsvinner er fortsatt tap. Og det gjelder bare så lenge kampen sto uten
 * utfall i BASE: har arkivet et resultat, er arenaen og avsparket historikk, og
 * ingen kjøring skal kunne endre dem i det stille.
 */
const OPEN_MATCH_PLAN_FIELDS = new Set(["/kickoff", "/venueId", "/neutralVenue", "/competition/round", "/referee"]);

function isOpenMatchPlanField(options: StructuralDiffOptions, path: string): boolean {
  return options.openMatch === true && options.domain === "match" && OPEN_MATCH_PLAN_FIELDS.has(path);
}

/**
 * Feltene som følger av at kampen er flyttet, og bare de.
 *
 * Kamp-ID-en er bygget av datoen, så en flyttet kamp får både ny dato, nytt
 * avspark og ny ID. Det er kilden som oppdaterer terminlista, ikke arkivet som
 * mister noe. Resten av kampen — lag, konkurranse, arena, resultat, kilder —
 * kontrolleres uendret, og en flytting som også fjerner noe stanses fortsatt.
 */
const MATCH_MOVE_FIELDS = new Set(["/id", "/date", "/kickoff"]);

function isMatchMoveField(options: StructuralDiffOptions, path: string): boolean {
  return options.movedMatch === true && options.domain === "match" && MATCH_MOVE_FIELDS.has(path);
}

/**
 * Et kampnotat som er flyttet fra `note` til `internalNote`, ordrett.
 *
 * Arbeidsnotater fra innhøstingen sto i `note` og ble vist til leserne. Å flytte
 * teksten dit den hører hjemme mister ingenting, og `note` kan samtidig få en
 * setning som er skrevet til leseren. Kravet er at hele den gamle teksten fortsatt
 * finnes i fila; en omskrivning uten den stanses som før.
 */
function isNoteMovedToInternal(path: string, baseRaw: unknown, headRaw: unknown): boolean {
  if (path !== "note" || !isPlainObject(baseRaw) || !isPlainObject(headRaw)) return false;
  return typeof baseRaw.note === "string"
    && typeof headRaw.internalNote === "string"
    && headRaw.internalNote.includes(baseRaw.note.trim());
}

interface StructuralRemoval {
  path: string;
  changeType: "remove" | "mutate";
  message: string;
  baseValue?: unknown;
  headValue?: unknown;
}

/**
 * Sammenligner BASE mot HEAD og rapporterer alt som er tapt.
 *
 * Kravet er at BASE strukturelt er en delmengde av HEAD: hver nøkkel, hvert
 * listeelement og hver ikke-tom skalarverdi som fantes i BASE må fortsatt
 * finnes i HEAD med samme verdi. Alt HEAD har i tillegg er fri berikelse.
 */
export function diffStructuralAdditivity(
  baseValue: unknown,
  headValue: unknown,
  path: string,
  options: StructuralDiffOptions = {},
  depth = 0,
): StructuralRemoval[] {
  const maxDepth = options.maxDepth ?? 24;
  const out: StructuralRemoval[] = [];

  if (depth > maxDepth) return out;

  // Tomt i BASE kan ikke gå tapt.
  if (isEmptyValue(baseValue)) return out;

  if (isEmptyValue(headValue)) {
    out.push({
      path,
      changeType: "remove",
      message: `«${path}» fantes i BASE, men er fjernet eller tømt i HEAD`,
      baseValue,
      headValue,
    });
    return out;
  }

  if (Array.isArray(baseValue)) {
    if (!Array.isArray(headValue)) {
      out.push({
        path,
        changeType: "mutate",
        message: `«${path}» var en liste i BASE, men er ikke lenger en liste i HEAD`,
        baseValue,
        headValue,
      });
      return out;
    }

    // Indekser HEAD-elementene på identitet og på dyp likhet.
    //
    // Samme identitet kan forekomme flere ganger i én liste: et
    // organisasjonssnapshot fører den som er kasserer i hovedstyret og
    // forretningsfører i medlemsbladet som to oppføringer med samme personId.
    // Derfor er indeksen en kø per identitet — med én verdi per nøkkel ville
    // den siste oppføringen vunnet, og den første basisoppføringen ville blitt
    // sammenlignet med feil oppføring og meldt som en destruktiv mutasjon selv
    // når filen er uendret.
    const headById = new Map<string, unknown[]>();
    const headByShape = new Map<string, number>();
    for (const item of headValue) {
      if (isPlainObject(item)) {
        for (const identity of listItemIdentities(item)) {
          const key = `${identity.key}=${compositeIdentity(item, identity)}`;
          const queue = headById.get(key);
          if (queue) {
            queue.push(item);
          } else {
            headById.set(key, [item]);
          }
        }
      }
      const shape = stableKey(item);
      headByShape.set(shape, (headByShape.get(shape) ?? 0) + 1);
    }

    // Innenfor samme identitet pares først de elementene som er helt like i
    // BASE og HEAD. Uten dette ville en ren ombytting av to oppføringer med
    // samme identitet — hvor ingenting er tapt — blitt paret i rekkefølge og
    // meldt som to mutasjoner. Køen brukes bare på det som står igjen når de
    // uendrede er tatt ut.
    const pairedByShape = new Set<number>();
    for (const [index, baseItem] of baseValue.entries()) {
      if (!isPlainObject(baseItem)) continue;
      const hitInfo = findHeadQueueForBaseItem(headById, baseItem);
      if (!hitInfo) continue;
      const shape = stableKey(baseItem);
      const hit = hitInfo.queue.findIndex((candidate) => stableKey(candidate) === shape);
      if (hit >= 0) {
        const matchedItem = hitInfo.queue[hit];
        removeItemFromHeadQueues(headById, matchedItem);
        pairedByShape.add(index);
      }
    }

    for (let i = 0; i < baseValue.length; i++) {
      const baseItem = baseValue[i];

      // Elementet står uendret i HEAD. Ingenting kan være tapt.
      if (pairedByShape.has(i)) continue;

      if (isPlainObject(baseItem)) {
        const hitInfo = findHeadQueueForBaseItem(headById, baseItem);
        if (hitInfo) {
          const headItem = hitInfo.queue[0];
          removeItemFromHeadQueues(headById, headItem);
          out.push(
            ...diffStructuralAdditivity(
              baseItem,
              headItem,
              `${path}/${hitInfo.key}`,
              options,
              depth + 1,
            ),
          );
          continue;
        }

        const primaryIdentities = listItemIdentities(baseItem);
        if (primaryIdentities.length > 0) {
          const primary = primaryIdentities[0]!;
          out.push({
            path: `${path}/${compositeIdentity(baseItem, primary)}`,
            changeType: "remove",
            message: `Elementet «${primary.key}=${compositeIdentity(baseItem, primary)}» under «${path}» er fjernet`,
            baseValue: baseItem,
          });
          continue;
        }
      }

      // Uten identitet krever vi at den eksakte verdien fortsatt finnes.
      const shape = stableKey(baseItem);
      const remaining = headByShape.get(shape) ?? 0;
      if (remaining > 0) {
        headByShape.set(shape, remaining - 1);
        continue;
      }
      out.push({
        path: `${path}[${i}]`,
        changeType: "remove",
        message: `Verdien på «${path}[${i}]» finnes ikke lenger i HEAD`,
        baseValue: baseItem,
      });
    }

    return out;
  }

  if (isPlainObject(baseValue)) {
    if (!isPlainObject(headValue)) {
      out.push({
        path,
        changeType: "mutate",
        message: `«${path}» var et objekt i BASE, men er noe annet i HEAD`,
        baseValue,
        headValue,
      });
      return out;
    }
    for (const key of Object.keys(baseValue)) {
      out.push(
        ...diffStructuralAdditivity(baseValue[key], headValue[key], `${path}/${key}`, options, depth + 1),
      );
    }
    return out;
  }

  // Skalar: enhver endring av en ikke-tom verdi er tap av informasjon.
  if (stableKey(baseValue) !== stableKey(headValue)) {
    if (typeof baseValue === "string" && typeof headValue === "string" && isUnicodeRepair(baseValue, headValue)) {
      // Ren tegnkodingsretting av \uFFFD til gyldig UTF-8
      return out;
    }
    if (isProviderRetrievedAtRefresh(path)) {
      // En ny hentedato alene er ikke en endring \u2014 det er hele poenget med feltet.
      return out;
    }
    if (isNbViewerPageCorrection(path, baseValue, headValue)) {
      // NB sin dokumentviser bruker en egen sideindeks. En korrigert `page`-
      // parameter på samme item endrer pekeren, ikke det historiske belegget.
      return out;
    }
    if (isMatchMoveField(options, path)) {
      // Terminfeltene på en kamp som er gjenkjent som flyttet.
      return out;
    }
    if (isOpenMatchPlanField(options, path)) {
      // Planen for en kamp som ikke var spilt. Kilden retter terminlista til
      // kampen går, og det er ikke arkivet som mister noe.
      return out;
    }
    if (isMatchStatusOutcome(options.domain, path, baseValue, headValue)) {
      // En kamp som g\u00E5r fra planlagt til spilt (eller avlyst/utsatt/tapt p\u00E5
      // walkover) er kilden som konkluderer, ikke arkivet som mister noe.
      return out;
    }
    out.push({
      path,
      changeType: "mutate",
      message: `«${path}» er endret fra «${String(baseValue)}» til «${String(headValue)}»`,
      baseValue,
      headValue,
    });
  }

  return out;
}

/**
 * Finner et godkjent unntak som dekker en endring i et arkivdomene.
 */
function findArchiveException(
  domain: ArchiveDomain,
  id: string,
  path: string,
  changeType: "remove" | "mutate" | "delete_file",
  exceptions: PreservationException[],
  usedExceptions: Set<PreservationException>,
): PreservationException | undefined {
  for (const ex of exceptions) {
    if (ex.entity !== domain) continue;
    if (ex.id !== id) continue;
    if (ex.change !== changeType) continue;
    const normActual = path.replace(/\[/g, "/").replace(/\]/g, "").replace(/\./g, "/");
    const normException = ex.path.replace(/\[/g, "/").replace(/\]/g, "").replace(/\./g, "/");
    if (normActual === normException) {
      usedExceptions.add(ex);
      return ex;
    }
  }
  return undefined;
}

export interface CoordinateMigrationItem {
  oldCoordinate: {
    sourceId: string;
    season: number;
    no: number;
    hypothesisId?: string;
  };
  newCoordinate: {
    sourceId: string;
    season: number;
    no: number;
    hypothesisId?: string;
  };
  claim?: {
    opponent?: string;
    score?: [number, number] | string;
    page?: number | string;
    note?: string;
    opponentClubId?: string;
    extraTime?: boolean;
    resultGroupId?: string;
  };
  hadMatchId?: string;
  action?: string;
  matchAction?: string;
}

export interface CoordinateMigrationManifest {
  contract: string;
  summary?: {
    totalMovedRows?: number;
    totalRenumberedRows?: number;
  };
  movedItems?: CoordinateMigrationItem[];
  renumberedItems?: CoordinateMigrationItem[];
}

export interface VerifiedMigration {
  manifest: CoordinateMigrationManifest;
  sourceId: string;
  normalizedBaseRaw: any;
  movedItems: CoordinateMigrationItem[];
  renumberedItems: CoordinateMigrationItem[];
  matchUnlinks: Map<string, CoordinateMigrationItem>;
}

export function verifySourceResultMigration(
  manifest: CoordinateMigrationManifest,
  baseRaw: unknown,
  headRaw: unknown,
): { valid: boolean; error?: string; verified?: VerifiedMigration } {
  if (!isPlainObject(baseRaw) || !isPlainObject(headRaw)) {
    return { valid: false, error: "BASE or HEAD source_result is not an object" };
  }

  const sourceId = ((headRaw as any).sourceId || (baseRaw as any).sourceId) as string;
  if (!sourceId) return { valid: false, error: "Missing sourceId" };

  const moved = manifest.movedItems || [];
  const renumbered = manifest.renumberedItems || [];
  const allItems = [...moved, ...renumbered];
  if (allItems.length === 0) return { valid: false, error: "No items in migration manifest" };

  // Check 1: Bijection - unique old coordinates
  const oldKeys = new Set<string>();
  for (const item of allItems) {
    const key = `${item.oldCoordinate.season}:${item.oldCoordinate.no}`;
    if (oldKeys.has(key)) {
      return { valid: false, error: `Duplicate oldCoordinate ${key} in migration manifest` };
    }
    oldKeys.add(key);
  }

  // Check 2: Bijection - unique new coordinates
  const newKeys = new Set<string>();
  for (const item of allItems) {
    const key = `${item.newCoordinate.season}:${item.newCoordinate.no}`;
    if (newKeys.has(key)) {
      return { valid: false, error: `Duplicate newCoordinate ${key} in migration manifest` };
    }
    newKeys.add(key);
  }

  // Check 3: Index all base claims
  const baseSeasons = ((baseRaw as any).seasons || []) as any[];
  const baseClaims = new Map<string, any>();
  for (const s of baseSeasons) {
    for (const r of s.results || []) {
      baseClaims.set(`${s.year}:${r.no}`, { season: s.year, ...r });
    }
  }

  // Check 4: Index all head claims
  const headSeasons = ((headRaw as any).seasons || []) as any[];
  const headClaims = new Map<string, any>();
  for (const s of headSeasons) {
    for (const r of s.results || []) {
      headClaims.set(`${s.year}:${r.no}`, { season: s.year, ...r });
    }
  }

  // Check 5: Total claim count invariant
  if (baseClaims.size !== headClaims.size) {
    return {
      valid: false,
      error: `Total claims count changed from ${baseClaims.size} in BASE to ${headClaims.size} in HEAD`,
    };
  }

  // Check 6: Validate each migrated claim against BASE and HEAD
  const matchUnlinks = new Map<string, CoordinateMigrationItem>();

  for (const item of allItems) {
    const oldKey = `${item.oldCoordinate.season}:${item.oldCoordinate.no}`;
    const newKey = `${item.newCoordinate.season}:${item.newCoordinate.no}`;

    const baseClaim = baseClaims.get(oldKey);
    if (!baseClaim) {
      return { valid: false, error: `Old claim ${oldKey} not found in BASE` };
    }

    const headClaim = headClaims.get(newKey);
    if (!headClaim) {
      return { valid: false, error: `New claim ${newKey} not found in HEAD` };
    }

    // Identity check if claimId is present in both
    if (baseClaim.claimId && headClaim.claimId && baseClaim.claimId !== headClaim.claimId) {
      return {
        valid: false,
        error: `claimId mismatch at ${oldKey} -> ${newKey}: BASE='${baseClaim.claimId}', HEAD='${headClaim.claimId}'`,
      };
    }

    // Historical facts comparison
    if (baseClaim.opponent !== headClaim.opponent) {
      return {
        valid: false,
        error: `Opponent mismatch at ${oldKey} -> ${newKey}: BASE='${baseClaim.opponent}', HEAD='${headClaim.opponent}'`,
      };
    }
    if (stableKey(baseClaim.score) !== stableKey(headClaim.score)) {
      return {
        valid: false,
        error: `Score mismatch at ${oldKey} -> ${newKey}: BASE=${stableKey(baseClaim.score)}, HEAD=${stableKey(headClaim.score)}`,
      };
    }
    if (String(baseClaim.page ?? "") !== String(headClaim.page ?? "")) {
      return {
        valid: false,
        error: `Page mismatch at ${oldKey} -> ${newKey}: BASE='${baseClaim.page}', HEAD='${headClaim.page}'`,
      };
    }
    if ((baseClaim.note || "") !== (headClaim.note || "")) {
      return {
        valid: false,
        error: `Note mismatch at ${oldKey} -> ${newKey}: BASE='${baseClaim.note}', HEAD='${headClaim.note}'`,
      };
    }
    if (baseClaim.opponentClubId && baseClaim.opponentClubId !== headClaim.opponentClubId) {
      return {
        valid: false,
        error: `opponentClubId mismatch at ${oldKey} -> ${newKey}`,
      };
    }
    if (baseClaim.extraTime !== undefined && baseClaim.extraTime !== headClaim.extraTime) {
      return {
        valid: false,
        error: `extraTime mismatch at ${oldKey} -> ${newKey}`,
      };
    }

    if (item.hadMatchId && item.matchAction === "KEEP_MATCH_REMOVE_SOURCE_LINK") {
      matchUnlinks.set(item.hadMatchId, item);
    }
  }

  // Construct normalized baseRaw where claims are at new coordinates
  const newBaseSeasonsMap = new Map<number, any[]>();

  for (const [key, claim] of baseClaims) {
    const migration = allItems.find(
      (m) => `${m.oldCoordinate.season}:${m.oldCoordinate.no}` === key,
    );
    const targetSeason = migration ? migration.newCoordinate.season : claim.season;
    const targetNo = migration ? migration.newCoordinate.no : claim.no;

    const normalizedClaim = { ...claim, no: targetNo };
    delete normalizedClaim.season;
    if (migration?.matchAction === "KEEP_MATCH_REMOVE_SOURCE_LINK") {
      delete normalizedClaim.matchId;
    }
    if (migration && migration.oldCoordinate.season !== migration.newCoordinate.season) {
      delete normalizedClaim.resultGroupId;
    }

    if (!newBaseSeasonsMap.has(targetSeason)) {
      newBaseSeasonsMap.set(targetSeason, []);
    }
    newBaseSeasonsMap.get(targetSeason)!.push(normalizedClaim);
  }

  const normalizedBaseSeasons = Array.from(newBaseSeasonsMap.entries())
    .sort(([y1], [y2]) => y1 - y2)
    .map(([year, results]) => ({
      year,
      results: results.sort((a, b) => a.no - b.no),
    }));

  const normalizedBaseRaw = {
    ...(baseRaw as any),
    seasons: normalizedBaseSeasons,
  };

  return {
    valid: true,
    verified: {
      manifest,
      sourceId,
      normalizedBaseRaw,
      movedItems: moved,
      renumberedItems: renumbered,
      matchUnlinks,
    },
  };
}

/** Kildens ID-er på en post, som `providerId|externalId`. */
function aliasKeys(raw: unknown): string[] {
  const aliases = isPlainObject(raw) ? (raw as Record<string, unknown>).aliases : undefined;
  if (!isPlainObject(aliases)) return [];
  return Object.entries(aliases)
    .filter(([, value]) => value !== undefined && value !== null && String(value) !== "")
    .map(([providerId, value]) => `${providerId}|${String(value)}`);
}

/**
 * Kamper som bare finnes i HEAD, nøklet på kildens ID.
 *
 * En kamp som flyttes får ny ID, fordi ID-en er bygget av datoen. Fila på den
 * gamle datoen ser da ut som en sletting, og uten dette oppslaget måtte hver
 * eneste utsatte kamp gjennom en manuell dispensasjon. Kildens ID følger
 * kampen over flyttingen og er det som knytter de to filene sammen.
 */
function newMatchesByAlias(input: ArchivePreservationInput): Map<string, { id: string; raw: unknown }> {
  const found = new Map<string, { id: string; raw: unknown }>();
  if (input.domain !== "match") return found;
  for (const [id, raw] of input.head) {
    if (input.base.has(id)) continue;
    for (const key of aliasKeys(raw)) {
      if (!found.has(key)) found.set(key, { id, raw });
    }
  }
  return found;
}

/**
 * Den flyttede utgaven av en kamp som er borte fra HEAD, om den finnes.
 *
 * To krav, og de er strenge med vilje. Kampen må være gjenkjent på kildens
 * egen ID — ikke på lag og dato, som er nettopp det som er endret. Og den må
 * ha stått uten utfall i BASE (`scheduled` eller `postponed`): en kamp arkivet
 * allerede har et utfall for, skal ingen kjøring kunne datere om i det stille.
 * Resten kontrolleres av den vanlige additivitetsdiffen mot den nye fila.
 *
 * En utsatt kamp er den som oftest flyttes — den har per definisjon ikke lenger
 * datoen den sto med — så den må kunne gjenkjennes her på lik linje med en
 * terminfestet.
 */
function movedMatch(
  baseRaw: unknown,
  candidates: Map<string, { id: string; raw: unknown }>,
): { id: string; raw: unknown } | undefined {
  if (!isOpenMatch(baseRaw)) return undefined;
  for (const key of aliasKeys(baseRaw)) {
    const found = candidates.get(key);
    if (found) return found;
  }
  return undefined;
}

export interface ArchivePreservationInput {
  domain: ArchiveDomain;
  /** Rådata fra BASE, nøklet på entitets-ID. */
  base: Map<string, unknown>;
  /** Rådata fra HEAD, nøklet på entitets-ID. */
  head: Map<string, unknown>;
}

export interface ArchivePreservationResult {
  changes: PreservationChangeDetail[];
  usedExceptions: Set<PreservationException>;
  entitiesChecked: number;
  filesDeleted: number;
  destructiveChanges: number;
  approvedExceptions: number;
  approvedCoordinateMigrations: number;
  /** Kamper kilden har flyttet, gjenkjent på kildens ID og godkjent uten dispensasjon. */
  approvedMatchMoves: number;
}

/**
 * Kjører bevaringskontroll over alle arkivdomener utenom `data/people/`.
 */
export function runArchivePreservationAudit(
  inputs: ArchivePreservationInput[],
  exceptions: PreservationException[] = [],
  migrations: CoordinateMigrationManifest[] = [],
): ArchivePreservationResult {
  const changes: PreservationChangeDetail[] = [];
  const usedExceptions = new Set<PreservationException>();
  let entitiesChecked = 0;
  let filesDeleted = 0;
  let approvedCoordinateMigrations = 0;
  let approvedMatchMoves = 0;

  // Validate all migration manifests against source_result domain
  const verifiedMigrationsBySource = new Map<string, VerifiedMigration>();
  const matchUnlinks = new Map<string, { item: CoordinateMigrationItem; sourceId: string }>();

  const sourceResultInput = inputs.find((i) => i.domain === "source_result");
  if (sourceResultInput) {
    for (const manifest of migrations) {
      const sourceId =
        manifest.movedItems?.[0]?.oldCoordinate?.sourceId ||
        manifest.renumberedItems?.[0]?.oldCoordinate?.sourceId;
      if (!sourceId) continue;

      const baseRaw = sourceResultInput.base.get(sourceId);
      const headRaw = sourceResultInput.head.get(sourceId);
      if (baseRaw && headRaw) {
        const verifyRes = verifySourceResultMigration(manifest, baseRaw, headRaw);
        if (verifyRes.valid && verifyRes.verified) {
          verifiedMigrationsBySource.set(sourceId, verifyRes.verified);
          for (const [mId, item] of verifyRes.verified.matchUnlinks) {
            matchUnlinks.set(mId, { item, sourceId });
          }
        }
      }
    }
  }

  for (const input of inputs) {
    const movedCandidates = newMatchesByAlias(input);
    for (const [id, baseRaw] of input.base) {
      entitiesChecked += 1;
      const headRaw = input.head.get(id);

      if (headRaw === undefined) {
        const moved = movedMatch(baseRaw, movedCandidates);
        if (moved) {
          approvedMatchMoves += 1;
          changes.push({
            entity: "match",
            id,
            path: "file",
            changeType: "delete_file",
            status: "APPROVED_MATCH_MOVE",
            message: `match «${id}» er flyttet til «${moved.id}»: samme kamp hos kilden, ny dato`,
            baseValue: baseRaw,
            headValue: moved.raw,
          });
          // Den nye fila kontrolleres som om den var den gamle. En flytting som
          // også mister et felt er fortsatt tap, og skal fortsatt stanses.
          // `movedMatch` krever en åpen kamp, så planfeltene kan også være rettet.
          for (const removal of diffStructuralAdditivity(baseRaw, moved.raw, "", { domain: "match", movedMatch: true, openMatch: true })) {
            const normalizedPath = removal.path.replace(/^\//, "") || "root";
            const ex = findArchiveException(input.domain, id, normalizedPath, removal.changeType, exceptions, usedExceptions);
            changes.push({
              entity: input.domain,
              id,
              path: normalizedPath,
              changeType: removal.changeType,
              status: ex ? "APPROVED_EXCEPTION" : "DESTRUCTIVE_CHANGE",
              message: `match «${id}» flyttet til «${moved.id}»: ${removal.message}`,
              baseValue: removal.baseValue,
              headValue: removal.headValue,
              exception: ex,
            });
          }
          continue;
        }
        filesDeleted += 1;
        const ex = findArchiveException(input.domain, id, "file", "delete_file", exceptions, usedExceptions);
        changes.push({
          entity: input.domain,
          id,
          path: "file",
          changeType: "delete_file",
          status: ex ? "APPROVED_EXCEPTION" : "DESTRUCTIVE_CHANGE",
          message: `${input.domain} «${id}» er slettet fra arkivet`,
          baseValue: baseRaw,
          exception: ex,
        });
        continue;
      }

      // Check if this entity is a source_result covered by verified migration
      if (input.domain === "source_result" && verifiedMigrationsBySource.has(id)) {
        const verified = verifiedMigrationsBySource.get(id)!;
        const removals = diffStructuralAdditivity(verified.normalizedBaseRaw, headRaw, "", {
          domain: input.domain,
        });

        // Add approved migration details
        for (const item of [...verified.movedItems, ...verified.renumberedItems]) {
          approvedCoordinateMigrations += 1;
          changes.push({
            entity: "source_result",
            id,
            path: `seasons/${item.newCoordinate.season}/results/${item.newCoordinate.no}`,
            changeType: "mutate",
            status: "APPROVED_COORDINATE_MIGRATION",
            message: `Kildepåstand ${item.oldCoordinate.season} #${item.oldCoordinate.no} («${item.claim?.opponent || ""} ${Array.isArray(item.claim?.score) ? item.claim?.score.join("-") : item.claim?.score || ""}») er flyttet til ${item.newCoordinate.season} #${item.newCoordinate.no} via godkjent koordinatmigrering`,
            baseValue: { season: item.oldCoordinate.season, no: item.oldCoordinate.no },
            headValue: { season: item.newCoordinate.season, no: item.newCoordinate.no },
          });
        }

        // Report any other removals
        for (const removal of removals) {
          const normalizedPath = removal.path.replace(/^\//, "") || "root";
          const ex = findArchiveException(
            input.domain,
            id,
            normalizedPath,
            removal.changeType,
            exceptions,
            usedExceptions,
          );
          changes.push({
            entity: input.domain,
            id,
            path: normalizedPath,
            changeType: removal.changeType,
            status: ex ? "APPROVED_EXCEPTION" : "DESTRUCTIVE_CHANGE",
            message: `${input.domain} «${id}»: ${removal.message}`,
            baseValue: removal.baseValue,
            headValue: removal.headValue,
            exception: ex,
          });
        }
        continue;
      }

      const removals = diffStructuralAdditivity(baseRaw, headRaw, "", {
        domain: input.domain,
        openMatch: input.domain === "match" && isOpenMatch(baseRaw),
      });
      for (const removal of removals) {
        const normalizedPath = removal.path.replace(/^\//, "") || "root";
        if (input.domain === "match" && isNoteMovedToInternal(normalizedPath, baseRaw, headRaw)) continue;

        // Special handling for match source unlinking caused by verified coordinate migration
        if (
          input.domain === "match" &&
          (normalizedPath === "sources" || normalizedPath.startsWith("sources/")) &&
          matchUnlinks.has(id)
        ) {
          const unlinkInfo = matchUnlinks.get(id)!;
          const headMatch = headRaw as any;
          const hasIndependentEvidence =
            (Array.isArray(headMatch.providers) && headMatch.providers.length > 0) ||
            (Array.isArray(headMatch.externalReports) && headMatch.externalReports.length > 0);

          if (hasIndependentEvidence) {
            approvedCoordinateMigrations += 1;
            changes.push({
              entity: "match",
              id,
              path: normalizedPath,
              changeType: removal.changeType,
              status: "APPROVED_COORDINATE_MIGRATION",
              message: `match «${id}»: Kildereferanse til «${unlinkInfo.sourceId}» fjernet etter godkjent årsforskyvning. Kampens uavhengige bevisgrunnlag er bevart.`,
              baseValue: removal.baseValue,
              headValue: removal.headValue,
            });
            continue;
          }
        }

        const ex = findArchiveException(
          input.domain,
          id,
          normalizedPath,
          removal.changeType,
          exceptions,
          usedExceptions,
        );
        changes.push({
          entity: input.domain,
          id,
          path: normalizedPath,
          changeType: removal.changeType,
          status: ex ? "APPROVED_EXCEPTION" : "DESTRUCTIVE_CHANGE",
          message: `${input.domain} «${id}»: ${removal.message}`,
          baseValue: removal.baseValue,
          headValue: removal.headValue,
          exception: ex,
        });
      }
    }
  }

  let destructiveChanges = 0;
  let approvedExceptions = 0;
  for (const change of changes) {
    const status: PreservationStatus = change.status;
    if (status === "DESTRUCTIVE_CHANGE") destructiveChanges += 1;
    else if (status === "APPROVED_EXCEPTION") approvedExceptions += 1;
  }

  return {
    changes,
    usedExceptions,
    entitiesChecked,
    filesDeleted,
    destructiveChanges,
    approvedExceptions,
    approvedCoordinateMigrations,
    approvedMatchMoves,
  };
}
