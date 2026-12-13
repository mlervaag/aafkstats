import type { RegisterDecade, RegisterYear, SeasonRegister as Register } from "@/lib/season-register";
import { tierName } from "@/lib/tier";
import styles from "./SeasonRegister.module.css";

/**
 * Alle årene som ett register, med en stige ved siden av årstallet.
 *
 * Stigen har ett spor per nivå i seriesystemet, med øverste nivå lengst til
 * høyre. Prikken står der AaFK endte i serien: 1. plass ytterst til høyre i
 * sporet, sisteplass ytterst til venstre. Linja mellom prikkene går fra år til
 * år, så opprykk og nedrykk blir et hopp mellom sporene, og en lang periode på
 * ett nivå blir en farget stripe nedover sida. Det er den samme grafen som
 * «Opp og ned i seriesystemet» nederst, snudd på høykant, slik at hvert år får
 * plass til tekst ved siden av seg.
 *
 * Linja tegnes bit for bit i hver rad (fra midt mellom denne og raden over,
 * via prikken, til midt mellom denne og raden under). Da tåler den at radene
 * har ulik høyde, noe de får på mobil når et år har mange merknader.
 */
export function SeasonRegister({ register }: { register: Register }) {
  const { decades, maxTier } = register;
  const byYear = new Map<number, RegisterYear>();
  for (const d of decades) for (const r of d.rows) if (r.kind === "year") byYear.set(r.entry.year, r.entry);
  const geometry = new Geometry(maxTier);
  const xOf = (year: number) => {
    const league = byYear.get(year)?.league;
    return league ? geometry.x(league) : null;
  };
  const tierOf = (year: number) => byYear.get(year)?.league?.tier ?? null;

  return (
    <div className={styles.register} style={{ ["--tiers" as string]: maxTier }}>
      <div className={styles.columns} aria-hidden="true">
        <span>År</span>
        <span className={styles.laneHead}>
          {geometry.lanes.map((tier) => <span key={tier} data-short={tier}>{tier === 1 ? "Øverst" : `Nivå ${tier}`}</span>)}
        </span>
        <span>Serie og plass</span>
        <span className={styles.numHead}>S–U–T</span>
        <span className={styles.numHead}>Mål</span>
        <span>Utfall og cup</span>
      </div>
      {decades.map((decade) => (
        <Decade
          key={decade.decade}
          decade={decade}
          geometry={geometry}
          xOf={xOf}
          tierOf={tierOf}
        />
      ))}
    </div>
  );
}

class Geometry {
  readonly lanes: number[];
  constructor(readonly maxTier: number) {
    // Venstre til høyre: laveste nivå først, øverste nivå sist.
    this.lanes = Array.from({ length: maxTier }, (_, i) => maxTier - i);
  }
  laneStart(tier: number) {
    return ((this.maxTier - tier) / this.maxTier) * 100;
  }
  get laneWidth() {
    return 100 / this.maxTier;
  }
  x(league: NonNullable<RegisterYear["league"]>): number | null {
    const { tier, position, teams } = league;
    if (!tier || !position || !teams || tier > this.maxTier) return null;
    const pad = this.laneWidth * 0.16;
    const share = teams > 1 ? (position - 1) / (teams - 1) : 0;
    return this.laneStart(tier) + pad + (1 - share) * (this.laneWidth - 2 * pad);
  }
}

function Decade({
  decade, geometry, xOf, tierOf,
}: {
  decade: RegisterDecade;
  geometry: Geometry;
  xOf: (year: number) => number | null;
  tierOf: (year: number) => number | null;
}) {
  const above = decade.decade + 10;
  const below = decade.decade + 9;
  const a = xOf(above);
  const b = xOf(below);
  const through = a !== null && b !== null ? (a + b) / 2 : null;
  const sameTier = tierOf(above) !== null && tierOf(above) === tierOf(below) ? tierOf(above) : null;
  return (
    <section className={styles.decade} id={`tiar-${decade.decade}`} aria-labelledby={`tiar-${decade.decade}-tittel`}>
      <div className={styles.decadeHead}>
        <h2 className={styles.decadeTitle} id={`tiar-${decade.decade}-tittel`}>
          <span className="num">{decade.decade}</span>-tallet
        </h2>
        <Ladder geometry={geometry} tier={sameTier} path={through === null ? null : [through, through, through]} dot={false} />
        <p className={styles.decadeSummary}>{decade.summary}</p>
      </div>
      <ol className={styles.rows}>
        {decade.rows.map((row) =>
          row.kind === "gap" ? (
            <li key={`gap-${row.gap.from}`} className={styles.gap}>
              <span className={styles.year}>
                <span className="num">{row.gap.from === row.gap.to ? row.gap.from : `${row.gap.from}–${row.gap.to}`}</span>
              </span>
              <Ladder geometry={geometry} tier={null} path={null} />
              <span className={styles.gapText}>Ingen kamper i arkivet</span>
            </li>
          ) : (
            <YearRow key={row.entry.year} entry={row.entry} geometry={geometry} xOf={xOf} />
          ),
        )}
      </ol>
    </section>
  );
}

function YearRow({ entry, geometry, xOf }: { entry: RegisterYear; geometry: Geometry; xOf: (year: number) => number | null }) {
  const { year, league, notes } = entry;
  const x = xOf(year);
  const up = xOf(year + 1);
  const down = xOf(year - 1);
  const path: [number | null, number, number | null] | null = x === null
    ? null
    : [up === null ? null : (x + up) / 2, x, down === null ? null : (x + down) / 2];

  return (
    <li className={styles.row}>
      <a className={styles.year} href={entry.url}>
        <span className="num">{year}</span>
      </a>
      <Ladder geometry={geometry} tier={league?.tier ?? null} path={path} hollow={league?.inProgress ?? false} />
      <div className={styles.body}>
        {league ? (
          <>
            <span className={styles.league}>
              <span className={styles.competition}>{league.competition}</span>
              {league.position ? (
                <span className={styles.position}>
                  {" "}<span className="num">{league.position}.</span>
                  {league.teams ? <span className={styles.of}> av {league.teams}</span> : null}
                  {league.inProgress ? <span className={styles.of}> nå</span> : null}
                </span>
              ) : null}
              {league.tier ? <span className="sr-only">, {tierName(league.tier)}</span> : null}
            </span>
            {league.counted ? (
              <>
                <span className={styles.record}>
                  <span className="sr-only">Seire, uavgjort og tap: </span>
                  <span className="num">{league.wins}–{league.draws}–{league.losses}</span>
                </span>
                <span className={styles.goals}>
                  <span className="sr-only">Mål: </span>
                  <span className="num">{league.goalsFor}–{league.goalsAgainst}</span>
                  <span className={styles.goalsUnit}> mål</span>
                </span>
              </>
            ) : (
              <span className={styles.partial}>{entry.caveat}</span>
            )}
          </>
        ) : (
          <span className={styles.summary}>{entry.summary ?? "Ingen kamper registrert"}</span>
        )}
        <span className={styles.notes}>
          {notes.map((note) => (
            <span key={note.text} className={note.tone ? styles[note.tone] : styles.note}>
              {note.tone === "up" ? <span aria-hidden="true">↑ </span> : null}
              {note.tone === "down" ? <span aria-hidden="true">↓ </span> : null}
              {note.text}
            </span>
          ))}
          {league?.counted && entry.caveat ? <span className={styles.note}>{entry.caveat}</span> : null}
        </span>
      </div>
    </li>
  );
}

/**
 * Stigen i én rad: sporene, fargen på nivået AaFK spilte på, og linjebiten.
 * SVG-en strekkes til radens høyde, så strekene har fast tykkelse uansett.
 */
function Ladder({
  geometry, tier, path, hollow = false, dot = true,
}: {
  geometry: Geometry;
  tier: number | null;
  path: [number | null, number, number | null] | null;
  hollow?: boolean;
  dot?: boolean;
}) {
  const w = geometry.laneWidth;
  const points: string[] = [];
  if (path) {
    const [top, mid, bottom] = path;
    if (top !== null) points.push(`${top},0`);
    points.push(`${mid},50`);
    if (bottom !== null) points.push(`${bottom},100`);
  }
  return (
    <span className={styles.ladder} aria-hidden="true">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        {tier !== null && tier <= geometry.maxTier ? (
          <rect x={geometry.laneStart(tier)} y="0" width={w} height="100" className={styles[`lane${Math.min(tier, 3)}`]} />
        ) : null}
        {geometry.lanes.slice(1).map((t) => (
          <line key={t} x1={geometry.laneStart(t)} x2={geometry.laneStart(t)} y1="0" y2="100" className={styles.rule} vectorEffect="non-scaling-stroke" />
        ))}
        {points.length > 1 ? (
          <polyline points={points.join(" ")} className={styles.line} vectorEffect="non-scaling-stroke" />
        ) : null}
      </svg>
      {path && dot ? (
        <span className={hollow ? styles.dotHollow : styles.dot} style={{ left: `${path[1]}%` }} />
      ) : null}
    </span>
  );
}
