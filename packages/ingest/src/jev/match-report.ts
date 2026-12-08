/**
 * Målscorere og spillere fra et kampreferat, som kandidater.
 *
 * ## Hvorfor modellen aldri får skrive et navn
 *
 * Den datoankrede avisløypa har koblet nær fem hundre referater til kamper før
 * 2000, men bare hentet ut tall: tilskuere, pauseresultat, dommer. Navnene ble
 * stående, fordi et navn lest feil blir en person som aldri har spilt.
 *
 * Her er arbeidet delt slik at den feilen ikke kan oppstå. Koden finner hvert
 * navn i referatet. Jev svarer ja eller nei per navn:
 * sier teksten at denne spilleren scoret for Aalesund? Koden kopierer navnet
 * bokstav for bokstav fra avisa og slår det opp i personregisteret. Modellen
 * velger blant det som står der; den kan ikke finne på noe.
 *
 * Det som kommer ut er kandidater med sannsynlighet og forslag til person —
 * aldri en personkobling. Olav og Reidar Skarbøvik spilte begge i 1933, og
 * «Skarbøvik» i et referat fra det året er ett navn og to mulige personer. Det
 * avgjør et menneske.
 *
 * ## Hvorfor alle spørsmål og terskler står i denne fila
 *
 * Ordlyden og tersklene er det som endres når noe viser seg å være feil, og det
 * som må leses for å forstå hvorfor en kandidat ble foreslått. De skal kunne
 * leses samlet, uten å lete i kallene.
 */

import type { NewspaperBlock } from "../adapters/nb-newspaper-blocks.js";
import { normalizeName } from "../adapters/nb-newspaper-blocks.js";
import type { JevQuestion } from "./newspaper-pilot.js";

/** Over dette leses et Noul som ja. */
export const YES = 0.7;
/** Under dette leses et Noul som nei. Mellom de to er spørsmålet ikke avgjort. */
export const NO = 0.3;

export type Verdict = "yes" | "no" | "unsettled";

export function verdict(noul: number): Verdict {
  if (noul >= YES) return "yes";
  if (noul <= NO) return "no";
  return "unsettled";
}

/** Kampen referatet skal handle om. Identiteten er kjent før avisa leses. */
export interface ReportMatch {
  matchId: string;
  date: string;
  opponent: string;
  opponentNames: string[];
  isHome: boolean;
  aafkGoals: number;
  opponentGoals: number;
}

export interface ReportIssue {
  newspaper: string;
  issued: string;
  page: string;
}

const AAFK_IN_PRINT = "Aalesunds Fotballklubb. Avisa skriver Aalesund, Ålesund, Aa. F. K., A. F. K. eller Å. F. K.";

/** Ledd i et klubbnavn som ikke skiller klubben fra andre. */
const GENERIC_CLUB_WORDS = new Set([
  "sk", "il", "fk", "if", "bk", "tif", "fotballklubb", "fotballklub", "idrettslag", "idrettsforening", "sportsklubben", "sportsklubb", "ballklubb", "turn",
]);

/**
 * Navneformene motstanderen kan stå med i avisa.
 *
 * Arkivet fører «SK Brann», avisa skriver «Brann». Uten kortformen finnes ikke
 * referatet, fordi ankeret er motstanderens navn.
 */
export function opponentNameForms(names: Array<string | undefined>): string[] {
  const forms = new Set<string>();
  for (const name of names) {
    if (!name?.trim()) continue;
    forms.add(name.trim());
    const distinct = name.split(/[\s,]+/).filter((word) => !GENERIC_CLUB_WORDS.has(word.toLowerCase().replace(/\./g, ""))).join(" ").trim();
    if (distinct.length >= 3) forms.add(distinct);
  }
  return [...forms];
}

/**
 * Om et søkeutdrag bare er selve treffordet.
 *
 * For utgaver som ikke er åpne gir NB utdrag rundt søketreffet. Utenfor Norge
 * er utdraget strippet til «... Hødd ...». Det er ikke tekst, og skal ikke
 * leses som om det var det.
 */
export function isBareHit(excerpt: string): boolean {
  return excerpt.replace(/\.{2,}|…/g, " ").trim().split(/\s+/).filter(Boolean).length <= 2;
}

/** Det modellen får vite om kampen. Bare det en leser ville hatt foran seg. */
export function matchState(match: ReportMatch, issue: ReportIssue): Record<string, unknown> {
  const home = match.isHome ? "Aalesund" : match.opponent;
  const away = match.isHome ? match.opponent : "Aalesund";
  const homeGoals = match.isHome ? match.aafkGoals : match.opponentGoals;
  const awayGoals = match.isHome ? match.opponentGoals : match.aafkGoals;
  return {
    kamp: {
      hjemmelag: home,
      bortelag: away,
      spilt: match.date,
      sluttresultat: `${home} ${homeGoals}, ${away} ${awayGoals}`,
    },
    aalesund: AAFK_IN_PRINT,
    avis: { navn: issue.newspaper, utgitt: issue.issued, side: issue.page },
  };
}

/**
 * Første kall: hvilke avsnitt på siden hører til referatet?
 *
 * Første utgave av piloten lette etter motstanderens navn og tok avsnittene
 * rundt. Det holdt til referatet mot Selbak i 1930, som ligger samlet. Det
 * holdt ikke til National i 1928: der står overskriften ett sted, teksten
 * fortsetter i tre andre spalter, og lagene heter «Å.» og «N.» etter første
 * avsnitt. Begge målscorerne står i avsnitt uten motstanderens navn.
 *
 * Derfor spørres det om hvert avsnitt på siden. Hvert avsnitt står i sitt eget
 * spørsmål, slik at modellen ikke må slå opp i en liste, og uvedkommende tekst
 * siles bort før navnespørsmålene stilles.
 */
export function blockQuestions(match: ReportMatch, blocks: NewspaperBlock[]): Record<string, JevQuestion> {
  const questions: Record<string, JevQuestion> = {};
  for (const block of blocks) {
    questions[blockKey(block)] = {
      type: "noul",
      instructions: `Handler dette avisavsnittet om fotballkampen mellom Aalesund og ${match.opponent}? Avsnitt: «${block.text.slice(0, MAX_BLOCK_CHARACTERS)}»`,
      criteria: {
        true: `Avsnittet omtaler spillet, målene, spillerne, lagene, resultatet eller publikum i kampen mellom Aalesund og ${match.opponent}. Lagene kan være forkortet til forbokstaven.`,
        false: "Avsnittet handler om en annen kamp, en annen sak, en annonse eller en tabell.",
      },
    };
  }
  return questions;
}

const MAX_BLOCK_CHARACTERS = 6000;

export function blockKey(block: NewspaperBlock): string {
  return `avsnitt_${block.index}`;
}

/**
 * Avsnittene det er verdt å spørre om.
 *
 * Overskrifter på to ord og trekningslister med tusen lodd-numre har ingenting
 * å si om hvem som scoret, og et spørsmål om dem er bare støy i svaret.
 */
export function askableBlocks(blocks: NewspaperBlock[]): NewspaperBlock[] {
  return blocks.filter((block) => {
    const letters = (block.text.match(/\p{L}/gu) ?? []).length;
    return letters >= 40 && letters / block.text.length >= 0.5;
  });
}

/**
 * Avsnittene som går videre til navnespørsmålene.
 *
 * Et klart ja er med. Et uavklart avsnitt er med når det står like ved et klart
 * ja: midt i et referat kommer avsnitt som «I resten av omgangen har trønderne
 * svært lite å si», som ingen kan plassere alene, men som hører til når
 * avsnittet foran og etter gjør det. Et uavklart avsnitt uten slik nabo er som
 * regel en annen kamp på samme side.
 */
export function relevantBlocks(blocks: NewspaperBlock[], nouls: Map<string, number>, reach = 3): NewspaperBlock[] {
  const noulOf = (block: NewspaperBlock) => nouls.get(blockKey(block)) ?? 0;
  const certain = blocks.filter((block) => verdict(noulOf(block)) === "yes");
  return blocks.filter((block) => {
    const answer = verdict(noulOf(block));
    if (answer === "yes") return true;
    if (answer === "no") return false;
    return certain.some((anchor) => Math.abs(anchor.index - block.index) <= reach);
  });
}

/** Ord som begynner med stor bokstav uten å være et personnavn. */
const NOT_A_NAME = new Set([
  // «alesund» er Ålesund slik OCR-en leser det når ringen over Å-en faller bort.
  "aalesund", "ålesund", "ålesunds", "alesund", "alesunds", "aales", "åles", "aal", "ål", "aafk", "afk", "åfk", "norge", "norges", "norgesmesterskapet", "kristiania", "oslo",
  "bergen", "trondhjem", "trondheim", "stavanger", "molde", "kristiansund", "søndmørsposten", "sunnmørsposten",
  "søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag",
  "januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember",
  "nørve", "nørvebanen", "kråmyra", "cup", "corner", "centerhalf", "half", "back",
  // Småord som får stor forbokstav når OCR-en mister punktumet foran dem.
  "han", "hun", "det", "den", "der", "men", "som", "har", "var", "til", "fra", "med", "ved", "for", "paa", "på",
  "efter", "etter", "like", "litt", "spillet", "kampen", "ballen", "omgangen", "laget", "dommer", "dommeren", "mål",
  "ikke", "inn", "igjen", "også", "ingen", "jeg", "her", "hva", "nei",
  // Ledetekster i faktabokser. De står rett etter et navn, og uten dem her
  // ble «Stig Kavli Spillerbytte» lest som én mann.
  "kampfakta", "scoringer", "tilskuere", "stadion", "banens", "beste", "spillerbytte", "spillerbytter", "bytter", "gult", "gule", "rødt", "røde", "kort", "advarsler",
]);

export interface NameCandidate {
  /** Navnet slik det står i avisa, kopiert av koden. */
  name: string;
  /** Antall ganger det står i referatet. */
  mentions: number;
}

/**
 * Hvert navn i referatet som kan være en spiller.
 *
 * Regelen er laget for å ta med for mye, ikke for lite: et ord med stor
 * forbokstav som minst én gang står midt i en setning. Stedsnavn,
 * motstanderens spillere og dommeren kommer med, og det er meningen — hvem som
 * spilte for Aalesund er nettopp det modellen skal svare på. Det koden kan
 * avgjøre alene er hva som umulig er et personnavn: klubbnavn, ukedager og
 * ord som bare står først i en setning.
 *
 * ## Fornavn og etternavn er ett navn
 *
 * Sunnmørsposten skriver «Skarbøvik» til lesere som kjenner laget.
 * Motstanderens avis skriver «Rune Sunde», fordi leserne ikke gjør det. Da
 * første utgave av piloten leste Tidens Krav, ble «Rune» og «Sunde» to
 * målscorere for ett mål. Navn som står rett etter hverandre leses derfor som
 * ett, og «Sunde» alene senere i teksten telles til samme mann.
 *
 * Det gjelder bare når det er entydig. Står både Steinar og Karsten Nedregård
 * i referatet, er «Nedregård» alene et tredje navn: koden vet ikke hvem av
 * brødrene avisa mener, og skal ikke late som.
 */
/**
 * Plassen på laget, skrevet foran navnet: «ch. Hågensen», «i. v. Iversen».
 *
 * Avisene skrev slik til ut på 1960-tallet. Punktumet etter forkortelsen er
 * ikke en setningsslutt, og uten denne regelen ble navnet etter lest som et
 * ord med stor forbokstav først i en setning og aldri spurt om. Det kostet
 * seks av tretten oversette målscorere i Tidens Krav.
 *
 * Bokstavene er de plassene har: høyre, venstre, senter, ytre og indre, fulgt
 * av back, half, forward, ving eller løper.
 */
const POSITION_BEFORE = /(?:^|[^\p{L}])(?:[hvcyi]\.?\s?[bhfvl]|[ck])\.\s*$/iu;
/** En forbokstav foran etternavnet, som i lagoppstillingens «H. Ødegård». Heller ikke den er en setningsslutt. */
const INITIAL_BEFORE = /(?:^|[^\p{L}])\p{Lu}\.\s*$/u;

export function nameCandidates(text: string, exclude: string[], limit = 40): NameCandidate[] {
  const excluded = new Set([...exclude.flatMap((name) => normalizeName(name).split(" ")), ...NOT_A_NAME]);
  const longExcluded = [...excluded].filter((word) => word.length >= 5);
  const words: Array<{ key: string; raw: string; start: number; end: number; midSentence: boolean }> = [];

  for (const match of text.matchAll(/\p{Lu}[\p{L}'’-]{2,}/gu)) {
    const raw = match[0].replace(/['’-]+$/u, "");
    const key = normalizeName(raw);
    // Lengden måles på trykk: «Aam» og «Aas» er navn, selv om de sammenlignes
    // som «åm» og «ås». Ord i bare store bokstaver er forkortelser og titler.
    if (raw.length < 3 || raw === raw.toUpperCase()) continue;
    // «Lyn-spilleren» og «Glimt-forsvaret» er en klubb og et fellesnavn. Et
    // dobbeltnavn har stor bokstav etter bindestreken: «Ole-Johnny».
    if (/-\p{Ll}/u.test(raw)) continue;
    if (excluded.has(key) || excluded.has(stripGenitive(key))) continue;
    if (longExcluded.some((word) => key.startsWith(word))) continue;
    const before = text.slice(Math.max(0, match.index - 3), match.index);
    const lead = text.slice(Math.max(0, match.index - 8), match.index);
    const afterPosition = POSITION_BEFORE.test(lead) || INITIAL_BEFORE.test(lead);
    words.push({
      key,
      raw,
      start: match.index,
      end: match.index + raw.length,
      // Kolon regnes ikke som setningsslutt: «80. min.: Stig Kavli» og
      // «Dommer: Leif Henriksen» er der fornavnene står i en faktaboks.
      midSentence: match.index > 0 && (afterPosition || !/[.!?»«"”“—–-]\s*$/u.test(before)),
    });
  }

  // «Melsæthers» og «Melsæther» er samme mann. Genitiven leses som grunnformen
  // når begge står i teksten; ellers beholdes ordet som det står.
  const seen = new Set(words.map((word) => word.key));
  const baseOf = (key: string) => (seen.has(stripGenitive(key)) ? stripGenitive(key) : key);
  const printed = new Map<string, string>();
  const midSentence = new Set<string>();
  for (const word of words) {
    const base = baseOf(word.key);
    if (word.key === base && !printed.has(base)) printed.set(base, word.raw);
    if (word.midSentence) midSentence.add(base);
  }
  const usable = words.filter((word) => midSentence.has(baseOf(word.key)));

  const names = new Map<string, { parts: string[]; name: string; mentions: number; first: number }>();
  for (let at = 0; at < usable.length;) {
    let last = at;
    // Tre ledd rekker til «Ole Johnny Henriksen». Mellom leddene tåles bare
    // mellomrom og initialer, som i «John H. Aam»; et komma skiller to spillere.
    while (last + 1 < usable.length && last - at < 2 && /^\s+(?:\p{Lu}\.\s*){0,2}$/u.test(text.slice(usable[last]!.end, usable[last + 1]!.start))) last += 1;
    const chain = usable.slice(at, last + 1);
    const parts = chain.map((word) => baseOf(word.key));
    const id = parts.join(" ");
    const final = chain.at(-1)!;
    const entry = names.get(id) ?? {
      parts,
      name: `${text.slice(chain[0]!.start, final.start)}${printed.get(parts.at(-1)!) ?? final.raw}`.replace(/\s+/g, " "),
      mentions: 0,
      first: chain[0]!.start,
    };
    entry.mentions += 1;
    names.set(id, entry);
    at = last + 1;
  }

  for (const [id, entry] of names) {
    if (entry.parts.length > 1) continue;
    const full = [...names.values()].filter((other) => other.parts.length > 1 && other.parts.includes(id));
    if (full.length !== 1) continue;
    full[0]!.mentions += entry.mentions;
    full[0]!.first = Math.min(full[0]!.first, entry.first);
    names.delete(id);
  }

  return [...names.values()]
    .sort((left, right) => right.mentions - left.mentions || left.first - right.first)
    .slice(0, limit)
    .map(({ name, mentions }) => ({ name, mentions }));
}

/**
 * Det laveste antallet mennesker en liste med navn kan være.
 *
 * «John H. Aam», «Bobo Aam» og «Aam» kan være én mann, og «Hollevik» og
 * «Jørgen Hollevik» likeså. Navn som deler et ledd telles derfor som én når
 * målscorerne regnes mot antall mål. Tellingen er en nedre grense: er den
 * høyere enn antall mål, kan ikke alle ha scoret, uansett hvem som er hvem.
 */
export function fewestPeople(names: string[]): number {
  const groups: Array<Set<string>> = [];
  for (const name of names) {
    const parts = new Set(normalizeName(name).split(" ").filter((part) => part.length >= 2).map(stripGenitive));
    const shared = groups.filter((group) => [...parts].some((part) => group.has(part)));
    for (const group of shared) {
      for (const part of group) parts.add(part);
      groups.splice(groups.indexOf(group), 1);
    }
    groups.push(parts);
  }
  return groups.length;
}

function stripGenitive(key: string): string {
  return key.length > 4 && key.endsWith("s") ? key.slice(0, -1) : key;
}

export const ARTICLE_QUESTIONS = {
  erReferat: "erReferat",
  navngirMaalscorer: "navngirMaalscorer",
  harLagoppstilling: "harLagoppstilling",
  navnErSkadet: "navnErSkadet",
  annetResultat: "annetResultat",
} as const;

/**
 * Andre kall: fem spørsmål om referatet og tre per navn.
 *
 * Alle går i samme kall fordi de deler samme tekst. Navnespørsmålene stilles
 * også når referatet kanskje ikke er et referat; koden leser dem bare når
 * artikkelspørsmålene sier at det er grunn til det.
 */
export function reportQuestions(match: ReportMatch, names: NameCandidate[]): Record<string, JevQuestion> {
  const questions: Record<string, JevQuestion> = {
    [ARTICLE_QUESTIONS.erReferat]: {
      type: "noul",
      instructions: `Forteller \`referat\` hvordan fotballkampen mellom Aalesund og ${match.opponent} gikk, etter at den er spilt?`,
      criteria: {
        true: "Teksten beskriver spillet i kampen eller forteller hva resultatet ble.",
        false: "Teksten er en forhåndsomtale, en terminliste, en tabell, eller handler om en annen kamp.",
      },
    },
    [ARTICLE_QUESTIONS.navngirMaalscorer]: {
      type: "noul",
      instructions: "Oppgir `referat` navnet på minst én spiller som scoret mål i kampen?",
      criteria: {
        true: "Minst ett mål er knyttet til en spiller som er nevnt med navn.",
        false: "Målene omtales uten at det står hvem som scoret, eller ingen mål omtales.",
      },
    },
    [ARTICLE_QUESTIONS.harLagoppstilling]: {
      type: "noul",
      instructions: "Regner `referat` opp laget Aalesund stilte med i kampen, spiller for spiller?",
      criteria: {
        true: "Teksten har en oppramsing av Aalesunds spillere, som en lagoppstilling.",
        false: "Spillerne nevnes bare enkeltvis i omtalen av spillet.",
      },
    },
    [ARTICLE_QUESTIONS.navnErSkadet]: {
      type: "noul",
      instructions: "Er personnavnene i `referat` så ødelagt av feil i tekstgjenkjenningen at de ikke kan leses sikkert?",
      criteria: {
        true: "Flere navn har byttede eller manglende bokstaver, eller teksten er blandet sammen med en annen spalte.",
        false: "Navnene står med vanlig stavemåte og kan leses uten tvil.",
      },
    },
    // Fire av de første tjueen referatene motsa resultatet arkivet har, og alle
    // fire ble funnet ved at et menneske leste teksten. Spørsmålet nevner mål
    // per lag og ikke «2–4», fordi avisa skriver vinneren først og arkivet
    // hjemmelaget først.
    [ARTICLE_QUESTIONS.annetResultat]: {
      type: "noul",
      instructions: `Sier \`referat\` at kampen endte med et annet resultat enn at Aalesund scoret ${match.aafkGoals} mål og ${match.opponent} scoret ${match.opponentGoals} mål?`,
      criteria: {
        true: `Teksten oppgir sluttresultatet, og det er ikke ${match.aafkGoals} mål til Aalesund og ${match.opponentGoals} mål til ${match.opponent}.`,
        false: `Teksten oppgir at Aalesund scoret ${match.aafkGoals} og ${match.opponent} scoret ${match.opponentGoals}, eller sier ikke hva kampen endte med.`,
      },
    },
  };

  for (const [index, { name }] of names.entries()) {
    // Koden kan ikke vite om «Skarbøvik» er spilleren eller klubben, eller om
    // «Rollon» er en mann. Å stryke alle klubbnavn ville strøket Skarbøvik, som
    // er begge deler. Derfor er det et eget spørsmål, ikke en liste.
    questions[personKey(index)] = {
      type: "noul",
      instructions: `Er ${name} navnet på en person i \`referat\`?`,
      criteria: {
        true: `${name} er navnet eller kallenavnet på et menneske som omtales.`,
        false: `${name} er en klubb, et sted, en avis eller et annet ord som ikke er et menneske.`,
      },
    };
    questions[scoredKey(index)] = {
      type: "noul",
      instructions: `Sier \`referat\` at ${name} scoret mål for Aalesund i denne kampen?`,
      criteria: {
        true: `Teksten knytter minst ett av Aalesunds mål til ${name}.`,
        false: `${name} nevnes uten å ha scoret, scoret for ${match.opponent}, eller er ikke en spiller.`,
      },
    };
    questions[playedKey(index)] = {
      type: "noul",
      instructions: `Omtaler \`referat\` ${name} som en spiller på Aalesunds lag i denne kampen?`,
      criteria: {
        true: `${name} er en av Aalesunds spillere i kampen.`,
        false: `${name} spiller for ${match.opponent}, er dommer, eller er ikke en person som deltok i kampen.`,
      },
    };
  }
  return questions;
}

export const personKey = (index: number) => `person_${index}`;
export const scoredKey = (index: number) => `scoret_${index}`;
export const playedKey = (index: number) => `spilte_${index}`;

export interface RegistryPerson {
  id: string;
  name: string;
  names: string[];
  /** År personen er kildeført som spiller, når registeret vet det. */
  playerFrom?: number;
  playerTo?: number;
}

export interface PersonSuggestion {
  personId: string;
  name: string;
  /** Hvorfor personen foreslås. Aldri en avgjørelse. */
  reason: "aktiv_spiller_i_perioden" | "navnelikhet";
}

/**
 * Personer i registeret som navnet kan være.
 *
 * Alle som passer foreslås, også når én av dem er mer sannsynlig. To forslag er
 * et spørsmål til en redaktør; ett forslag valgt av koden ville vært en
 * sammenslåing ingen hadde bekreftet.
 */
export function suggestPeople(name: string, year: number, registry: RegistryPerson[]): PersonSuggestion[] {
  const key = normalizeName(name);
  const stem = stripGenitive(key);
  const printed = key.split(" ");
  const suggestions: PersonSuggestion[] = [];

  for (const person of registry) {
    const matches = [person.name, ...person.names].some((form) => {
      const words = normalizeName(form).split(" ");
      const full = words.join(" ");
      if (full === key || full === stem) return true;
      // Avisa bruker etternavn, fornavn («Jørgen») eller kallenavn («Klakken»).
      if (printed.length === 1) return words.at(-1) === key || words.at(-1) === stem || words[0] === key;
      // Med både fornavn og etternavn på trykk må begge stemme. «Reidar
      // Skarbøvik» er ikke Olav, selv om etternavnet er det samme.
      return words[0] === printed[0] && (words.at(-1) === printed.at(-1) || words.at(-1) === stripGenitive(printed.at(-1)!));
    });
    if (!matches) continue;

    const active = person.playerFrom !== undefined
      && year >= person.playerFrom
      // Uten sluttår vet registeret bare når han begynte. Femten år er lengre
      // enn nesten alle karrierer, og en for vid ramme gir bare et forslag for mye.
      && year <= (person.playerTo ?? person.playerFrom + 15);
    suggestions.push({ personId: person.id, name: person.name, reason: active ? "aktiv_spiller_i_perioden" : "navnelikhet" });
  }

  return suggestions.sort((left, right) => left.reason.localeCompare(right.reason) || left.personId.localeCompare(right.personId));
}

export type ReportStatus =
  /** Referatet navngir målscorere som stemmer med antall mål. */
  | "candidates"
  /** Det er et referat, men det sier ikke hvem som scoret. */
  | "no_scorers_named"
  /** Noe modellen eller regnestykket ikke er enig med seg selv om. */
  | "needs_review"
  /** Teksten er ikke et referat fra kampen. */
  | "not_a_report";

export type ReportFlag =
  | "unsettled_report"
  | "unsettled_scorer"
  | "more_scorers_than_goals"
  | "scorer_in_scoreless_match"
  | "scorer_not_aafk_player"
  | "fewer_scorers_than_goals"
  | "names_damaged"
  | "result_conflict"
  | "factbox_disagrees"
  | "unsettled_result"
  | "factbox_confirms"
  | "lineup_listed";

export interface ScorerCandidate {
  name: string;
  mentions: number;
  person: number;
  scored: number;
  played: number;
  suggestions: PersonSuggestion[];
}

export interface ReportDecision {
  status: ReportStatus;
  flags: ReportFlag[];
  article: { isReport: number; namesScorer: number; hasLineup: number; namesDamaged: number; otherResult: number };
  /** Spillere teksten sier scoret for Aalesund. */
  goalscorers: ScorerCandidate[];
  /** Navn der scoringsspørsmålet ikke er avgjort. */
  unsettled: ScorerCandidate[];
  /** Andre navn teksten omtaler som Aalesund-spillere. */
  players: ScorerCandidate[];
  /**
   * Navn som ble spurt om og lagt bort: ikke en person, eller verken målscorer
   * eller Aalesund-spiller. Uten dem kan ingen se om en oversett målscorer
   * manglet i teksten eller ble avvist av modellen.
   */
  dismissed: ScorerCandidate[];
}

/**
 * Beslutningen, som en tabell over svarene.
 *
 * Modellen leverer vurderingene; alt som kan regnes ut, regnes ut her. Antall
 * målscorere mot antall mål er aritmetikk, og om kampen endte uten Aalesund-mål
 * står allerede i arkivet.
 *
 * | Er referat | Scoret | Følge                                              |
 * |------------|--------|----------------------------------------------------|
 * | nei        | –      | `not_a_report`, ingen navn leses                   |
 * | uavklart   | –      | `needs_review`, navn vises men er ikke kandidater  |
 * | ja         | ja     | målscorerkandidat                                  |
 * | ja         | uavkl. | `needs_review`, navnet står under `unsettled`      |
 * | ja         | nei    | spiller, hvis teksten sier han spilte for Aalesund |
 *
 * Et ord modellen sier ikke er et menneske, leses ikke i noen av radene.
 */
export function decideReport(
  match: ReportMatch,
  names: NameCandidate[],
  nouls: Map<string, number>,
  suggest: (name: string) => PersonSuggestion[],
  facts?: { complete: boolean; agreesWithArchive: boolean; aafkScorers: string[] },
): ReportDecision {
  const read = (key: string) => {
    const value = nouls.get(key);
    if (value === undefined) throw new Error(`Svaret mangler ${key}`);
    return value;
  };
  const article = {
    isReport: read(ARTICLE_QUESTIONS.erReferat),
    namesScorer: read(ARTICLE_QUESTIONS.navngirMaalscorer),
    hasLineup: read(ARTICLE_QUESTIONS.harLagoppstilling),
    namesDamaged: read(ARTICLE_QUESTIONS.navnErSkadet),
    otherResult: read(ARTICLE_QUESTIONS.annetResultat),
  };
  const empty = { goalscorers: [], unsettled: [], players: [], dismissed: [] };

  if (verdict(article.isReport) === "no") return { status: "not_a_report", flags: [], article, ...empty };

  const asked: ScorerCandidate[] = names.map((candidate, index) => ({
    ...candidate,
    person: read(personKey(index)),
    scored: read(scoredKey(index)),
    played: read(playedKey(index)),
    suggestions: suggest(candidate.name),
  }));
  // Et klart nei på om ordet er et menneske fjerner det helt. Alt annet
  // blir stående, også det uavklarte.
  const all = asked.filter((candidate) => verdict(candidate.person) !== "no");
  const goalscorers = all.filter((candidate) => verdict(candidate.scored) === "yes");
  const unsettled = all.filter((candidate) => verdict(candidate.scored) === "unsettled");
  const players = all.filter((candidate) => verdict(candidate.scored) === "no" && verdict(candidate.played) === "yes");
  const kept = new Set([...goalscorers, ...unsettled, ...players]);
  const dismissed = asked.filter((candidate) => !kept.has(candidate));

  const flags: ReportFlag[] = [];
  if (verdict(article.isReport) === "unsettled") flags.push("unsettled_report");
  if (unsettled.length > 0) flags.push("unsettled_scorer");
  if (match.aafkGoals === 0 && goalscorers.length > 0) flags.push("scorer_in_scoreless_match");
  // Flere målscorere enn mål kan ikke stemme. Færre kan: én spiller kan ha
  // scoret flere, eller avisa navngir ikke alle.
  const people = fewestPeople(goalscorers.map((candidate) => candidate.name));
  if (match.aafkGoals > 0 && people > match.aafkGoals) flags.push("more_scorers_than_goals");
  if (goalscorers.some((candidate) => verdict(candidate.played) === "no")) flags.push("scorer_not_aafk_player");
  if (verdict(article.namesDamaged) === "yes") flags.push("names_damaged");
  // Sier avisa et annet resultat enn arkivet, er regnestykket over gjort mot
  // feil tall, og et menneske må se på kampen før navnene.
  if (verdict(article.otherResult) === "yes" || facts?.agreesWithArchive === false) flags.push("result_conflict");
  // Faktaboksen er lest av kode og referatet av modellen. Når boksen er
  // fullstendig, skal de to gi de samme målscorerne.
  const boxed = facts?.complete && facts.agreesWithArchive ? sameScorers(facts.aafkScorers, goalscorers.map((candidate) => candidate.name)) : undefined;
  if (boxed === false) flags.push("factbox_disagrees");

  const blocking = flags.length > 0;
  if (boxed === true) flags.push("factbox_confirms");
  if (verdict(article.otherResult) === "unsettled") flags.push("unsettled_result");
  if (goalscorers.length > 0 && people < match.aafkGoals) flags.push("fewer_scorers_than_goals");
  if (verdict(article.hasLineup) === "yes") flags.push("lineup_listed");

  const status: ReportStatus = blocking
    ? "needs_review"
    : goalscorers.length > 0
      ? "candidates"
      : "no_scorers_named";
  return { status, flags, article, goalscorers, unsettled, players, dismissed };
}

/**
 * Om to lister med navn kan være de samme menneskene.
 *
 * Boksen skriver «Stig Kavli» og referatet «Kavli». Hvert navn i den ene lista
 * må dele et ledd med et navn i den andre.
 */
function sameScorers(left: string[], right: string[]): boolean {
  const parts = (name: string) => normalizeName(name).split(" ").filter((part) => part.length >= 2).map(stripGenitive);
  const covered = (from: string[], by: string[]) => from.every((name) => by.some((other) => parts(other).some((part) => parts(name).includes(part))));
  return covered(left, right) && covered(right, left);
}

/** Fasit for ett referat, lest uavhengig av modellens svar. */
export interface ReportLabel {
  matchId: string;
  /**
   * Utgaven og siden fasiten er lest fra. Står de der, gjelder fasiten bare
   * når piloten leste samme side; velger den en annen, finnes det ingen fasit.
   */
  issued?: string;
  page?: string;
  /** Om siden har et referat fra kampen. Utelatt betyr ja. */
  report?: boolean;
  /** Resultatet på trykk, sett fra Aalesund: [Aalesund, motstander]. */
  result?: [number, number];
  /**
   * Aalesunds målscorere slik referatet navngir dem. Tom når ingen navngis.
   * Én spiller kan stå med flere former skilt med `|`: «Hollevik|Jørgen».
   * En form med `~` foran er OCR-tekstens feillesing av navnet på trykk:
   * «Nedregård|~Neergård». Kandidaten har da rett mann, men feil stavemåte.
   */
  aafkScorers: string[];
  note?: string;
}

export interface LabelComparison {
  matchId: string;
  expected: string[];
  found: string[];
  missed: string[];
  extra: string[];
  /** Kandidater som er rett spiller, men stavet slik OCR-en feilleste navnet. */
  misspelled?: string[];
  /** Om fasiten og modellen er enige om at siden har et referat. */
  report?: { expected: boolean; found: boolean };
  /** Om trykt resultat avviker fra arkivet, og om resultatspørsmålet fanget det. */
  resultConflict?: { expected: boolean; flagged: boolean };
}

/**
 * Sammenligner kandidatene med fasiten, spiller for spiller.
 *
 * Avisa kaller samme mann «Hollevik» i én setning og «Jørgen» i neste. To
 * kandidater for samme spiller er ikke en feil, og telles derfor ikke som
 * «for mye» — men en kandidat som ikke er noen av fasitens spillere, gjør det.
 */
export function compareWithLabel(
  label: ReportLabel,
  // Uten avgjørelse fant piloten ingen avsnitt om kampen. Det er også et svar:
  // ingen kandidater, ikke noe referat, og intet avvik meldt.
  decision: ReportDecision | undefined,
  archive?: { aafkGoals: number; opponentGoals: number },
): LabelComparison {
  const key = (name: string) => stripGenitive(normalizeName(name));
  // «Jørgen Hollevik» er fasitens «Hollevik|Jørgen»: ett ledd som stemmer, holder.
  const parts = (name: string) => [key(name), ...normalizeName(name).split(" ").map(stripGenitive)];
  // Fasiten fra faksimile har fullt navn. Da er etternavnet alene samme mann,
  // men ikke fornavnet: «Kjell» kan være både Iversen og Lutentun.
  const withSurname = (form: string) => [key(form), stripGenitive(normalizeName(form).split(" ").at(-1) ?? "")];
  const players = label.aafkScorers.map((entry) => {
    const forms = entry.split("|").map((form) => form.trim());
    return {
      printed: forms.filter((form) => !form.startsWith("~")).flatMap(withSurname),
      ocr: forms.filter((form) => form.startsWith("~")).flatMap((form) => withSurname(form.slice(1))),
    };
  });
  const found = decision?.goalscorers.map((candidate) => candidate.name) ?? [];
  const matches = (name: string, forms: string[]) => parts(name).some((part) => forms.includes(part));
  const isPlayer = (name: string, player: (typeof players)[number]) => matches(name, player.printed) || matches(name, player.ocr);
  const misspelled = found.filter((name) => players.some((player) => matches(name, player.ocr)) && !players.some((player) => matches(name, player.printed)));
  return {
    matchId: label.matchId,
    expected: label.aafkScorers,
    found,
    missed: label.aafkScorers.filter((_entry, index) => !found.some((name) => isPlayer(name, players[index]!))),
    extra: found.filter((name) => !players.some((player) => isPlayer(name, player))),
    ...(misspelled.length > 0 ? { misspelled } : {}),
    ...(label.report !== undefined ? { report: { expected: label.report, found: decision !== undefined && verdict(decision.article.isReport) === "yes" } } : {}),
    ...(label.result && archive
      ? {
          resultConflict: {
            expected: label.result[0] !== archive.aafkGoals || label.result[1] !== archive.opponentGoals,
            flagged: decision?.flags.includes("result_conflict") ?? false,
          },
        }
      : {}),
  };
}
