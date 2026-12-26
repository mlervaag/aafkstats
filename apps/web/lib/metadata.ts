import { formatDate } from "@/lib/date";

/**
 * Titler og beskrivelser for de sidene som har noe eget å si.
 *
 * Alle kamp-, sesong- og motstandersider delte én tittel og én beskrivelse fra
 * rotoppsettet. Delte noen en kamp, fikk mottakeren «AaFK-arkivet» og en generell
 * prosjekttekst, uansett hvilken kamp det gjaldt. Det er også det en søkemotor
 * ser: tusen sider som ser identiske ut.
 *
 * Funksjonene her er rene, slik at de kan testes uten å rendre en side.
 */

export interface MatchMetaInput {
  homeName: string;
  awayName: string;
  homeScore: number | null;
  awayScore: number | null;
  date: string;
  status: string;
  competition: string;
  venue: string | null;
  attendance: number | null;
}

/** Om kampen har funnet sted. Samme regel som resten av arkivet. */
function isPlayed(status: string): boolean {
  return status === "played" || status === "awarded";
}

/**
 * «AaFK 2–1 Haugesund, 26. september 2010» eller «HamKam mot AaFK, 9. august 2026».
 *
 * En kamp som ikke er spilt får «mot», ikke et tomt resultat. Forskjellen er hele
 * poenget: en delt lenke skal ikke se ut som en kamp der noen har glemt tallet.
 */
export function matchTitle(m: MatchMetaInput): string {
  const when = formatDate(m.date);
  if (isPlayed(m.status) && m.homeScore !== null && m.awayScore !== null) {
    return `${m.homeName} ${m.homeScore}–${m.awayScore} ${m.awayName}, ${when}`;
  }
  return `${m.homeName} mot ${m.awayName}, ${when}`;
}

export function matchDescription(m: MatchMetaInput): string {
  const when = formatDate(m.date);
  const where = m.venue ? ` på ${m.venue}` : "";

  if (!isPlayed(m.status)) {
    if (m.status === "cancelled") return `${m.competition} ${when}. Kampen ble avlyst.`;
    if (m.status === "postponed") return `${m.competition} ${when}. Kampen er utsatt.`;
    // En avbrutt kamp ligger bak oss. «Ikke spilt ennå» lovet et resultat som
    // aldri kommer.
    if (m.status === "abandoned") return `${m.competition} ${when}${where}. Kampen ble avbrutt.`;
    return `${m.competition} ${when}${where}. Kampen er ikke spilt ennå.`;
  }

  if (m.homeScore === null || m.awayScore === null) {
    return `${m.competition} ${when}${where}. Arkivet har ikke resultatet.`;
  }

  const crowd = m.attendance ? ` ${m.attendance} tilskuere.` : "";
  return `${m.homeName} ${m.homeScore}–${m.awayScore} ${m.awayName} i ${m.competition} ${when}${where}.${crowd}`;
}

export interface PersonTitleInput {
  name: string;
  appearances: number;
  /** Antall verv i klubben. Spillere arkivet bare kjenner fra lagoppstillingene har ingen. */
  roleCount?: number;
}

/**
 * «Trond Fredriksen – 214 kamper for AaFK».
 *
 * Tittelen var bare navnet. I Search Console lå personsidene på plass 8–12 for
 * navnesøk uten å bli klikket på: et navn alene sier ikke hvorfor akkurat denne
 * siden er verdt å åpne, og mange av navnene deles med andre. Det arkivet vet om
 * personen, er det som skiller treffet fra de andre.
 */
export function personTitle(p: PersonTitleInput): string {
  if (p.appearances > 0) {
    return `${p.name} – ${p.appearances} ${p.appearances === 1 ? "kamp" : "kamper"} for AaFK`;
  }
  if ((p.roleCount ?? 0) > 0) return `${p.name} – verv i AaFK`;
  return p.name;
}

export interface SeasonMetaInput {
  year: number;
  /** Konkurransen som bærer året, som regel serien. */
  competition: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  finalPosition: number | null;
  scheduled: number;
}

export function seasonTitle(s: SeasonMetaInput): string {
  return `AaFK ${s.year}`;
}

export function seasonDescription(s: SeasonMetaInput): string {
  // «0 seire, 0 uavgjorte og 0 tap på 0 kamper» sier ingenting om en sesong som
  // ikke har begynt. Terminlista er det sida har.
  if (s.played === 0 && s.scheduled > 0) {
    return `${s.competition} ${s.year}: terminlista med alle ${s.scheduled} kampene til AaFK, hjemme og borte.`;
  }
  const record = `${s.wins} seire, ${s.draws} uavgjorte og ${s.losses} tap på ${s.played} kamper`;
  const place = s.finalPosition ? `, ${s.finalPosition}. plass` : "";
  const rest = s.scheduled > 0 ? ` ${s.scheduled} kamper står igjen på terminlista.` : "";
  return `${s.competition} ${s.year}: ${record}${place}.${rest}`;
}

export interface OpponentMetaInput {
  opponent: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  firstMeeting: string;
  lastMeeting: string | null;
}

export function opponentTitle(o: OpponentMetaInput): string {
  return `AaFK mot ${o.opponent}`;
}

export function opponentDescription(o: OpponentMetaInput): string {
  if (o.played === 0) {
    return `AaFK har ikke møtt ${o.opponent} ennå. Første kamp står på terminlista ${formatDate(o.firstMeeting)}.`;
  }
  const span = o.lastMeeting && o.lastMeeting !== o.firstMeeting
    ? ` fra ${o.firstMeeting.slice(0, 4)} til ${o.lastMeeting.slice(0, 4)}`
    : ` i ${o.firstMeeting.slice(0, 4)}`;
  return `${o.played} kamper mot ${o.opponent}${span}: ${o.wins} seire, ${o.draws} uavgjorte og ${o.losses} tap.`;
}

export interface SourceMetaInput {
  title: string;
  /** Kildens egen beskrivelse, når noen har skrevet en. */
  description: string | null;
  year: number | null;
  publisher: string | null;
  /** Antall utgaver, for en serie. */
  issues: number;
  /** Antall kamper kilden er brukt på. */
  usages: number;
}

/**
 * Beskrivelsen av en kilde, til søkemotorer og delingskort.
 *
 * Sto som «Fakta og historiske kamper dokumentert av [tittel]» på alle 99 sidene,
 * også de 80 kildene som ikke er brukt på en eneste kamp ennå. Det lovet mer enn
 * arkivet hadde. Grunnteksten er derfor generell og sann uansett, og suppleres med
 * dekning bare der det finnes dekning å oppgi.
 */
export function sourceDescription(s: SourceMetaInput): string {
  const base = s.description
    ? s.description.trim()
    : `Historisk kilde om Aalesunds Fotballklubb: ${s.title}.`;

  const facts: string[] = [];
  if (s.publisher) facts.push(s.year ? `Utgitt av ${s.publisher}, ${s.year}` : `Utgitt av ${s.publisher}`);
  else if (s.year) facts.push(`Utgitt ${s.year}`);
  if (s.issues > 0) facts.push(`${s.issues} ${s.issues === 1 ? "utgave" : "utgaver"} i arkivet`);
  if (s.usages > 0) facts.push(`Brukt på ${s.usages} ${s.usages === 1 ? "kamp" : "kamper"} i arkivet`);

  return facts.length > 0 ? `${base} ${facts.join(". ")}.` : base;
}

/**
 * Metadata-objektet Next forventer, med kanonisk adresse og delingskort.
 *
 * Sider med egen `opengraph-image.tsx` (kamp, sesong, motstander, person og
 * flere) tegner kortet av sidens egne data, og får ikke noe bilde herfra (se
 * OWN_SHARE_IMAGE). De andre sidene får forsidebildet. De arver det ikke av
 * seg selv: når en side setter sitt eget `openGraph`-objekt, erstatter Next
 * hele objektet fra rotoppsettet, og /om, /rekorder, /trenere og kildesidene
 * ble delt uten bilde.
 */
/** Forsidebildet (app/opengraph-image.tsx), for sider uten eget kort. */
const DEFAULT_SHARE_IMAGE = {
  url: "/opengraph-image",
  // Samme mål som OG_SIZE i lib/og/card.tsx. Importeres ikke derfra, så
  // metadata for hver side slipper å dra med seg tegnekoden for kortene.
  width: 1200,
  height: 630,
  alt: "AaFK-arkivet: Aalesunds Fotballklubbs kamper, sesonger og personer i et åpent, kildeført arkiv",
};

/**
 * Adresser som har sitt eget delingskort (en `opengraph-image.tsx` i mappa).
 *
 * Et bilde satt i metadata-objektet vinner over fila, så forsidebildet må
 * holdes unna disse, ellers ville hver kamp blitt delt med forsidebildet.
 * `metadata.test.ts` kontrollerer lista mot mappene i app/.
 */
export const OWN_SHARE_IMAGE = /^\/((kamp|sesong|personer|motstander|rekorder|pa-denne-dagen|etterlyst|mangler|historier)\/[^/]+|historier$|quiz$)/;

export function pageMetadata(
  title: string,
  description: string,
  path: string,
  /**
   * `article` for en enkeltside om én kamp, én person eller én kilde; `website`
   * for registrene og de faste sidene. Et register over 700 personer er ikke en
   * artikkel, og et delingskort som sier det, sier feil.
   */
  type: "article" | "website" = "article",
) {
  const images = OWN_SHARE_IMAGE.test(path) ? undefined : [DEFAULT_SHARE_IMAGE];
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, type, locale: "nb_NO", siteName: "AaFK-arkivet", ...(images ? { images } : {}) },
    twitter: { card: "summary_large_image" as const, title, description, ...(images ? { images } : {}) },
  };
}
