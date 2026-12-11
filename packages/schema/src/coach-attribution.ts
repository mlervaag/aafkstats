/**
 * Hvem som var hovedtrener i hver kamp, og hvor arkivet vet det fra.
 *
 * ## Hvorfor dette er en regel og ikke et oppslag
 *
 * Treneren står i laguttaket bare fra 2010. For alle årene før vet arkivet bare
 * hvilke år en trener hadde jobben, og for de fleste bare årstallene. Skal en
 * trenerside vise kamper, seire og tap for Thomas Nordahl 1986–1988, må kampene
 * fordeles etter perioden. Det er en utregning, ikke en registrering, og siden
 * må kunne si hvilken av dem hvert tall bygger på.
 *
 * Reglene prøves i rekkefølge, og den første som svarer vinner:
 *
 * 1. `registered` — treneren står i kampens laguttak.
 * 2. `adjacent` — kampen mangler trener, men samme trener står på forrige og
 *    neste kamp som har en. Fyller cupkamper og treningskamper fra 2010, der
 *    laguttaket ofte mangler. Krever at begge naboene peker på samme navn; ett
 *    trenerskifte mellom dem, og kampen faller videre til periodene.
 * 3. `period` — nøyaktig én trener hadde en oppgitt periode som dekker kampen.
 *    En periode med dato slår en med bare årstall: Rekdal ble ansatt 4.
 *    september 2008, Åkeby står bare med «2008», og da får Rekdal kampene fra
 *    den datoen og Åkeby de før.
 * 4. `unresolved` — flere trenere har perioder som dekker kampen, og ingen dato
 *    skiller dem. Kampen telles ikke på noen. Å dele den, eller gi den til den
 *    som står først, ville vært å gjette, og gjetningen ville sett ut som et tall.
 * 5. `unknown` — ingen trener er kjent for kampen.
 *
 * Funksjonen er ren og har ingen kunnskap om databasen, slik at byggesteget,
 * testene og eventuelle rapporter bruker nøyaktig samme regel.
 */

export type CoachBasis = "registered" | "adjacent" | "period" | "unresolved" | "unknown";

export interface CoachAttributionMatch {
  id: string;
  /** ÅÅÅÅ-MM-DD. */
  date: string;
  season: number;
}

/** Treneren i laguttaket, slik byggesteget har slått ham opp. */
export interface RegisteredCoach {
  /** Navnenøkkelen. Naboregelen sammenligner på den, fordi ikke alle trenere har personfil. */
  key: string;
  personId: string | null;
  name: string;
}

export interface DeclaredSpell {
  personId: string;
  fromSeason: number;
  toSeason: number | null;
  fromDate?: string | null;
  toDate?: string | null;
}

export interface CoachAttribution {
  matchId: string;
  basis: CoachBasis;
  personId: string | null;
  personKey: string | null;
  name: string | null;
  /** Personene som kunne vært trener når kampen er `unresolved`, sortert. */
  candidates: string[];
}

/** Bare en hel dato skiller kamper. «2008» sier ikke mer enn sesongtallet gjør. */
const exact = (date: string | null | undefined): date is string => typeof date === "string" && date.length === 10;

function covers(spell: DeclaredSpell, match: CoachAttributionMatch): boolean {
  if (match.season < spell.fromSeason) return false;
  if (spell.toSeason !== null && match.season > spell.toSeason) return false;
  if (exact(spell.fromDate) && match.date < spell.fromDate) return false;
  if (exact(spell.toDate) && match.date > spell.toDate) return false;
  return true;
}

/**
 * Fordeler kampene på trenere.
 *
 * `matches` trenger ikke være sortert; rekkefølgen etter dato er det naboregelen
 * bygger på, og den sorteres her. Kamper samme dag sorteres på id, så resultatet
 * er det samme fra bygg til bygg.
 */
export function attributeCoaches(
  matches: CoachAttributionMatch[],
  registered: ReadonlyMap<string, RegisteredCoach>,
  spells: DeclaredSpell[],
): CoachAttribution[] {
  const ordered = [...matches].sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date)));

  // Nærmeste registrerte kamp før og etter hver kamp, i én gang hver vei.
  const previous: (RegisteredCoach | undefined)[] = [];
  let last: RegisteredCoach | undefined;
  for (const match of ordered) {
    previous.push(last);
    last = registered.get(match.id) ?? last;
  }
  const next: (RegisteredCoach | undefined)[] = new Array(ordered.length);
  let upcoming: RegisteredCoach | undefined;
  for (let i = ordered.length - 1; i >= 0; i--) {
    next[i] = upcoming;
    upcoming = registered.get(ordered[i]!.id) ?? upcoming;
  }

  return ordered.map((match, i) => {
    const own = registered.get(match.id);
    if (own) {
      return { matchId: match.id, basis: "registered", personId: own.personId, personKey: own.key, name: own.name, candidates: [] };
    }
    const before = previous[i];
    const after = next[i];
    if (before && after && before.key === after.key) {
      return { matchId: match.id, basis: "adjacent", personId: before.personId ?? after.personId, personKey: before.key, name: before.name, candidates: [] };
    }

    const covering = spells.filter((spell) => covers(spell, match));
    const dated = covering.filter((spell) => exact(spell.fromDate) || exact(spell.toDate));
    const decisive = dated.length > 0 && new Set(dated.map((s) => s.personId)).size === 1 ? dated : covering;
    const people = [...new Set(decisive.map((spell) => spell.personId))].sort();
    if (people.length === 1) {
      return { matchId: match.id, basis: "period", personId: people[0]!, personKey: null, name: null, candidates: [] };
    }
    if (people.length > 1) {
      return { matchId: match.id, basis: "unresolved", personId: null, personKey: null, name: null, candidates: people };
    }
    return { matchId: match.id, basis: "unknown", personId: null, personKey: null, name: null, candidates: [] };
  });
}
