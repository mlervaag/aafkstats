import type { MatchEvent } from "@aafkstats/schema";

/**
 * RSSSFs rundestatistikk for toppserien: `rsssf.no/{år}/{runde}s`.
 *
 * ## Hva sidene er
 *
 * Sesongsiden (`Premier.html`) har dato og resultat, og den er lest fra før.
 * Hver runde har i tillegg en egen tekstside med det sesongsiden mangler:
 * pauseresultat, bane, tilskuertall, målscorere med minutt, og fra 2007 dommer.
 * En blokk per kamp, skilt med blank linje:
 *
 * ```
 * Aalesund - Molde 1-4 (0-1)
 * Color Line stadion
 * Att: 10.775
 * 0-1 Tommy Eide Møster (37)
 * 1-2 Tor Hogne Aarøy (69)
 * Referee: Kjell Alseth, Stjørdals-Blink.
 * Yellow card: Trond Fredriksen, Aalesund, Stian Ohr, Molde.
 * ```
 *
 * ## Hva vi ikke leser
 *
 * Kortene står uten minutt, og arkivets hendelser krever et. De hoppes over
 * framfor å få et oppdiktet tidspunkt. Sidene har heller ikke dato; den eier
 * kampen i arkivet allerede.
 *
 * ## Etternavn alene
 *
 * Scorer samme spiller to ganger, skriver RSSSF hele navnet første gang og
 * bare etternavnet etterpå («Gamst Pedersen»). Det fulle navnet settes inn
 * igjen når nøyaktig én tidligere målscorer i samme kamp slutter på
 * kortformen. Ellers står kortformen som kilden skrev den, og blokka får en
 * merknad — en gjetning her ville gitt et mål til feil mann.
 */

export interface RoundStatsGoal {
  minute: number;
  stoppage?: number;
  type: Extract<MatchEvent["type"], "goal" | "penalty_goal" | "own_goal">;
  /** Laget som fikk målet. Ved selvmål er det motstanderen til spilleren. */
  team: "home" | "away";
  player: string;
}

export interface RoundStatsMatch {
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  homeHalfTime?: number;
  awayHalfTime?: number;
  venue?: string;
  attendance?: number;
  referee?: string;
  goals: RoundStatsGoal[];
  /** Resultatet er etter ekstraomganger. */
  afterExtraTime?: boolean;
  /** Straffesparkkonkurransen, hjemmelaget først. */
  shootout?: { home: number; away: number };
  /** Linjer og forhold parseren ikke kunne stå inne for. Tom betyr ren blokk. */
  issues: string[];
  /** Ting et menneske kan ville se på, men som ikke gjør blokka upålitelig. */
  remarks: string[];
}

// 2012-sidene skriver tankestrek mellom lagene («Molde — Aalesund»), resten bindestrek.
// Cupsidene har en hale etter resultatet: «aet», «aet, 5-4 on pen.».
const HEADER = /^(.+?) [-–—] (.+?) (\d+)-(\d+)(?:\s*\((\d+)-(\d+)\))?\s*(?:\(\*+\))?\s*((?:aet|a\.e\.t\.?)?,?\s*(?:\d+\s*-\s*\d+\s*on pen\.?)?)\s*$/i;
const SHOOTOUT = /(\d+)\s*-\s*(\d+)\s*on pen/i;
/** «Cup final in Oslo, November 8, 2009» med understreking: overskrift, ikke kamp. */
const UNDERLINE = /^[=-]{3,}$/;
const ATTENDANCE = /^Att(?:endance)?\.?:\s*(.*)$/i;
const GOAL = /^(\d+)-(\d+)\s+(.+?)\s*\(\s*(?:(pen|o\.?\s?g|own goal)\.?,?\s*)?(\d{1,3})(?:\s*\+\s*(\d{1,2}))?\s*(?:,\s*(pen|o\.?\s?g)\.?)?\s*\)\s*\.?$/i;
const REFEREE = /^Referee:\s*(.+)$/i;
// Straffesparkkonkurransen står som en liste over flere linjer, som kortene, og
// leses heller ikke: resultatet av den står i overskriften.
const CARD_START = /^(?:Yellow card|Red card|Yellow\/red card|Second yellow card|Sent off|No cards?|Penalties|Penalty shoot-?out)\b/i;

/** Tallet slik kilden skriver det: «10.775», «8713», «10 775». */
function readAttendance(raw: string): number | undefined {
  const digits = raw.replace(/[.\s,]/g, "");
  if (!/^\d+$/.test(digits)) return undefined;
  const value = Number(digits);
  return value > 0 ? value : undefined;
}

function goalType(marker: string | undefined): RoundStatsGoal["type"] {
  if (!marker) return "goal";
  return /^pen/i.test(marker) ? "penalty_goal" : "own_goal";
}

/**
 * Leser én rundeside. Alle kampene på sida kommer med, ikke bare AaFKs — det er
 * antallet som viser at parsingen traff, og kallet velger selv hva det vil ha.
 */
export function parseRoundStats(text: string): RoundStatsMatch[] {
  const blocks = text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((block) => block.split("\n").map((line) => line.trim()).filter((line) => line !== ""))
    .filter((lines) => lines.length > 0);

  const matches: RoundStatsMatch[] = [];
  for (const lines of blocks) {
    // Finalen har en overskrift og en understreking over kamplinja. Det er det
    // eneste som får stå foran den; alt annet som ikke begynner med en kamp, er
    // en overskrift, en fotnote eller en lagoppstilling, og ikke en feil.
    const start = lines.length > 2 && UNDERLINE.test(lines[1]!) ? 2 : 0;
    const header = HEADER.exec(lines[start]!);
    if (!header) continue;

    const match: RoundStatsMatch = {
      home: header[1]!.trim(),
      away: header[2]!.trim(),
      homeScore: Number(header[3]),
      awayScore: Number(header[4]),
      goals: [],
      issues: [],
      remarks: [],
    };
    if (header[5] !== undefined && header[6] !== undefined) {
      match.homeHalfTime = Number(header[5]);
      match.awayHalfTime = Number(header[6]);
    }
    const tail = header[7] ?? "";
    if (/aet|a\.e\.t/i.test(tail)) match.afterExtraTime = true;
    const shootout = SHOOTOUT.exec(tail);
    if (shootout) match.shootout = { home: Number(shootout[1]), away: Number(shootout[2]) };

    let running = { home: 0, away: 0 };
    let inCards = false;
    for (const [index, line] of lines.slice(start + 1).entries()) {
      if (CARD_START.test(line)) { inCards = true; continue; }

      const referee = REFEREE.exec(line);
      if (referee) {
        inCards = false;
        // «Kjell Alseth, Stjørdals-Blink.» — klubben etter kommaet er dommerens,
        // og den er ikke en del av navnet.
        const name = referee[1]!.split(",")[0]!.replace(/\.$/, "").trim();
        if (name !== "") match.referee = name;
        continue;
      }

      const attendance = ATTENDANCE.exec(line);
      if (attendance) {
        inCards = false;
        const value = readAttendance(attendance[1]!);
        if (value !== undefined) match.attendance = value;
        else if (/^(?:appr|approx|ca|c)\b\.?/i.test(attendance[1]!.trim())) {
          // «appr. 6000» er et anslag, og kampfeltet har ikke plass til å si det.
          // Tallet føres ikke som om det var talt opp; resten av blokka er like god.
          match.remarks.push(`tilskuertallet er et anslag og er ikke ført: «${line}»`);
        } else if (attendance[1]!.trim() !== "" && !/^[?-]+$/.test(attendance[1]!.trim())) {
          match.issues.push(`uleselig tilskuertall: «${line}»`);
        }
        continue;
      }

      const goal = GOAL.exec(line);
      if (goal) {
        inCards = false;
        const home = Number(goal[1]);
        const away = Number(goal[2]);
        let team: "home" | "away";
        if (home === running.home + 1 && away === running.away) team = "home";
        else if (away === running.away + 1 && home === running.home) team = "away";
        else {
          match.issues.push(`stillingen «${home}-${away}» følger ikke av «${running.home}-${running.away}»: «${line}»`);
          running = { home, away };
          continue;
        }
        running = { home, away };
        const entry: RoundStatsGoal = {
          minute: Number(goal[5]),
          type: goalType(goal[4] ?? goal[7]),
          team,
          player: goal[3]!.trim(),
        };
        if (goal[6] !== undefined) entry.stoppage = Number(goal[6]);
        match.goals.push(entry);
        continue;
      }

      // Kortlistene går over flere linjer, og fortsettelsen ser ut som hva som
      // helst. Alt etter «Yellow card:» til neste kjente linje er kort.
      if (inCards) continue;

      // Første linje etter overskriften som ikke er noe annet, er banen.
      if (index === 0) { match.venue = line; continue; }

      match.issues.push(`ukjent linje: «${line}»`);
    }

    if (running.home !== match.homeScore || running.away !== match.awayScore) {
      // 0–0 uten mållinjer er riktig. Alt annet betyr at en mållinje ikke ble lest.
      if (!(match.goals.length === 0 && match.homeScore === 0 && match.awayScore === 0)) {
        match.issues.push(
          `mållinjene ender på ${running.home}-${running.away}, resultatet er ${match.homeScore}-${match.awayScore}`,
        );
      }
    }

    expandShortNames(match);
    matches.push(match);
  }
  return matches;
}

/**
 * Setter fullt navn tilbake der kilden bare skrev etternavnet.
 *
 * Kortformen må være en hel hale av navnet, på ordgrense: «Helstad» treffer
 * «Thorstein Helstad», men «Olsen» treffer ikke «Olsenius». Treffer den flere
 * ulike navn, er det ikke vårt å velge.
 */
function expandShortNames(match: RoundStatsMatch): void {
  const seen: string[] = [];
  for (const goal of match.goals) {
    const short = goal.player;
    const candidates = [...new Set(seen.filter((full) => full !== short && full.endsWith(` ${short}`)))];
    if (candidates.length === 1) {
      goal.player = candidates[0]!;
    } else if (candidates.length > 1) {
      match.issues.push(`«${short}» kan være flere av målscorerne: ${candidates.join(", ")}`);
    } else if (!short.includes(" ") && !seen.includes(short)) {
      // Ett ord uten en tidligere fullform. Brasilianske spillere heter slik,
      // og da er det riktig — men det kan også være et etternavn fra en kamp
      // der fullformen aldri sto. Det sies fra om, uten å stoppe noe.
      match.remarks.push(`«${short}» står med ett navn og har ingen fullform tidligere i kampen`);
    }
    seen.push(goal.player);
  }
}

/** Hendelsene slik arkivet fører dem. */
export function goalsToEvents(goals: RoundStatsGoal[]): MatchEvent[] {
  return goals.map((goal) => {
    const event: MatchEvent = { minute: goal.minute, type: goal.type, team: goal.team, player: goal.player };
    if (goal.stoppage !== undefined) event.stoppage = goal.stoppage;
    return event;
  });
}
