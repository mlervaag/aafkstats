import Link from "next/link";
import type { DatabaseSync } from "node:sqlite";
import { getPlayerMatches } from "@aafkstats/query/services/player-matches";
import { ResultBadge } from "@/components/ResultBadge";
import { SourceChips, type CitedRef } from "@/components/SourceChips";
import { formatDayMonth } from "@/lib/date";
import { playedSeasonSpan, totals } from "@/lib/player-career";
import { keepScores, shootoutFrom } from "@/lib/score";
import {
  loadHomeMatches, loadScorerGoals, loadSeasonAttendance, loadSeasonFlow, loadSeasonFlows, loadSeasonXg, loadStoryMatches,
  matchTotals, parseInline, PERIOD_LABELS,
  type SeasonAttendance, type SeasonFlow, type SeasonXg, type StoryBlock, type StoryMatch,
} from "@/lib/stories";
import styles from "./Stories.module.css";

const count = (n: number) => n.toLocaleString("nb-NO");

/**
 * Løpende tekst med lenkene inn i arkivet.
 *
 * Mellomrommet i tusentall («2 300») blir hardt, og resultatene holdes samlet, så
 * ingen av dem deles over to linjer på mobil. Teksten endres etter at lenkene er
 * lest ut, så adressene står urørt.
 */
export function Inline({ text }: { text: string }) {
  return <>{parseInline(text.trim().replace(/(\d) (\d{3})(?!\d)/g, "$1\u00a0$2")).map((part, i) => part.href
    ? <Link key={i} href={part.href}>{keepScores(part.text)}</Link>
    : <span key={i}>{keepScores(part.text)}</span>)}</>;
}

/** Kildene bak et avsnitt: observasjonenes kilder og eventuelle direkte kilder. */
export function citedRefs(block: StoryBlock, observationSources: Map<string, CitedRef[]>): CitedRef[] {
  if (!("observations" in block) && !("sources" in block)) return [];
  const refs: CitedRef[] = [];
  if ("observations" in block) for (const id of block.observations ?? []) refs.push(...(observationSources.get(id) ?? []));
  if ("sources" in block) refs.push(...(block.sources ?? []));
  return refs;
}

/** Det en blokk trenger fra arkivet, hentet før siden tegnes. */
export interface BlockData {
  matches?: StoryMatch[];
  /** Målkolonnene: navn (etternavn) og mål per kamp. */
  scorers?: { id: string; label: string; goals: Record<string, number> }[];
  rows?: { label: string; matches: StoryMatch[] }[];
  player?: { name: string; played: number; goals: number; seasons: number; span: { first: number; last: number } | null };
  seasons?: SeasonAttendance[];
  flows?: SeasonFlow[];
  flow?: SeasonFlow;
  xg?: SeasonXg[];
}

/**
 * Henter dataene for alle blokkene med én åpen tilkobling.
 *
 * React tegner komponentene etter at sidefunksjonen har returnert, så
 * tilkoblingen kan ikke sendes ned og lukkes i `finally`: da er den lukket
 * når tabellene skal fylles.
 */
export function resolveBlocks(db: DatabaseSync, blocks: StoryBlock[]): BlockData[] {
  return blocks.map((block) => {
    switch (block.type) {
      case "matches": {
        const scorerGoals = loadScorerGoals(db, block.matchIds, block.scorers ?? []);
        const scorers = (block.scorers ?? []).map((id) => {
          const person = db.prepare("SELECT name FROM core_people WHERE id = ?").get(id) as { name: string } | undefined;
          const name = person?.name ?? id;
          const goals: Record<string, number> = {};
          for (const matchId of block.matchIds) goals[matchId] = scorerGoals.get(matchId)?.get(id) ?? 0;
          return { id, label: name.split(" ").at(-1)!, goals };
        });
        return { matches: loadStoryMatches(db, block.matchIds), scorers };
      }
      case "compare": return { rows: block.rows.map((row) => ({ label: row.label, matches: loadStoryMatches(db, row.matchIds) })) };
      case "player": {
        const matches = getPlayerMatches({ personId: block.personId });
        const t = totals(matches);
        const person = db.prepare("SELECT name FROM core_people WHERE id = ?").get(block.personId) as { name: string } | undefined;
        return { player: { name: person?.name ?? block.personId, played: t.played, goals: t.goals, seasons: t.seasons, span: playedSeasonSpan(matches) } };
      }
      case "attendance":
        return block.seasons
          ? { seasons: loadSeasonAttendance(db, block.seasons.from, block.seasons.to) }
          : { matches: loadHomeMatches(db, block.season!) };
      case "flow": return { flows: loadSeasonFlows(db, block.from, block.to).filter((f) => f.complete) };
      case "goalMinutes": return { flow: loadSeasonFlow(db, block.season) };
      case "xg": return { xg: loadSeasonXg(db) };
      default: return {};
    }
  });
}

export function StoryBlockView({ block, data, observationSources, titles }: {
  block: StoryBlock; data: BlockData; observationSources: Map<string, CitedRef[]>; titles: Map<string, string>;
}) {
  switch (block.type) {
    case "heading":
      return <h2 className={styles.heading}>{block.text}</h2>;
    case "text": {
      const refs = citedRefs(block, observationSources);
      return (
        <div className={styles.paragraph}>
          <p><Inline text={block.text} /></p>
          {refs.length > 0 && <div className={styles.cited}><span className="sr-only">Kilder: </span><SourceChips refs={refs} titles={titles} /></div>}
        </div>
      );
    }
    case "question": {
      const refs = citedRefs(block, observationSources);
      return (
        <aside className={styles.question} aria-label="Tolkning">
          <p className={styles.questionLabel}>Tolkning</p>
          <p className={styles.questionText}>{block.text}</p>
          {block.body && <p><Inline text={block.body} /></p>}
          {refs.length > 0 && <SourceChips refs={refs} titles={titles} />}
        </aside>
      );
    }
    case "matches":
      return <MatchTable caption={block.caption} matches={data.matches ?? []} attendance={block.attendance ?? false} scorers={data.scorers ?? []} />;
    case "compare":
      return <CompareTable caption={block.caption} rows={data.rows ?? []} />;
    case "player":
      return data.player ? <PlayerFacts personId={block.personId} note={block.note} player={data.player} /> : null;
    case "attendance":
      return block.seasons
        ? <SeasonBars caption={block.caption} seasons={data.seasons ?? []} highlight={block.highlight ?? []} />
        : <MatchBars caption={block.caption} matches={data.matches ?? []} highlight={block.highlight ?? []} />;
    case "flow":
      return <Bars caption={block.caption} rows={(data.flows ?? []).map((f) => ({
        key: String(f.season),
        label: <Link href={`/sesong/${f.season}`}>{f.season}</Link>,
        title: `${f.season}: ${f[block.metric]}`,
        value: f[block.metric],
        highlight: (block.highlight ?? []).includes(f.season),
      }))} />;
    case "goalMinutes":
      return data.flow ? <GoalMinutes caption={block.caption} flow={data.flow} /> : null;
    case "xg":
      return <XgTable caption={block.caption} rows={data.xg ?? []} highlight={block.highlight ?? []} />;
  }
}

/**
 * Mål for og mot per kvarter, som søyler ut fra midten: scoret mot venstre,
 * sluppet inn mot høyre. Kolonneoverskriftene navngir begge seriene, og
 * tallet står alltid ved søylen.
 */
function GoalMinutes({ caption, flow }: { caption: string; flow: SeasonFlow }) {
  const max = Math.max(1, ...flow.scoredByPeriod, ...flow.concededByPeriod);
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  return (
    <figure className={styles.figure}>
      <figcaption className={styles.caption}>{caption}</figcaption>
      <div className={styles.split} role="table" aria-label={caption}>
        <div className={`${styles.splitRow} ${styles.splitHead}`} role="row">
          <span role="columnheader" className={styles.splitFor}><span className={styles.swatchFor} aria-hidden="true" />Scoret</span>
          <span role="columnheader" className={styles.splitLabel}>Minutt</span>
          <span role="columnheader" className={styles.splitAgainst}><span className={styles.swatchAgainst} aria-hidden="true" />Sluppet inn</span>
        </div>
        {PERIOD_LABELS.map((label, i) => (
          <div key={label} className={styles.splitRow} role="row">
            <span role="cell" className={styles.splitFor}>
              <span className={styles.splitValue}>{flow.scoredByPeriod[i]}</span>
              <span className={styles.splitTrack} aria-hidden="true"><span className={styles.barFor} style={{ width: `${(flow.scoredByPeriod[i] / max) * 100}%` }} /></span>
            </span>
            <span role="rowheader" className={styles.splitLabel}>{label}</span>
            <span role="cell" className={styles.splitAgainst}>
              <span className={styles.splitTrack} aria-hidden="true"><span className={styles.barAgainst} style={{ width: `${(flow.concededByPeriod[i] / max) * 100}%` }} /></span>
              <span className={styles.splitValue}>{flow.concededByPeriod[i]}</span>
            </span>
          </div>
        ))}
        <div className={`${styles.splitRow} ${styles.splitFoot}`} role="row">
          <span role="cell" className={styles.splitFor}><span className={styles.splitValue}>{sum(flow.scoredByPeriod)}</span><span className={styles.splitTrack} aria-hidden="true" /></span>
          <span role="rowheader" className={styles.splitLabel}>Sum</span>
          <span role="cell" className={styles.splitAgainst}><span className={styles.splitTrack} aria-hidden="true" /><span className={styles.splitValue}>{sum(flow.concededByPeriod)}</span></span>
        </div>
      </div>
    </figure>
  );
}

function XgTable({ caption, rows, highlight }: { caption: string; rows: SeasonXg[]; highlight: number[] }) {
  const one = (n: number) => n.toLocaleString("nb-NO", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <figure className={styles.figure}>
      <figcaption className={styles.caption}>{caption}</figcaption>
      <div className="table-scroll" tabIndex={0} role="region" aria-label={caption}>
        <table className={styles.matchTable}>
          <thead>
            <tr>
              <th scope="col">Sesong</th>
              <th scope="col" className={styles.num}>Mål</th>
              <th scope="col" className={styles.num}>xG</th>
              <th scope="col" className={styles.num}><span className={styles.wide}>Mål mot</span><span className={styles.narrow}>Mot</span></th>
              <th scope="col" className={styles.num}>xG mot</th>
              <th scope="col" className={`${styles.num} ${styles.wideCell}`}>Skudd</th>
              <th scope="col" className={`${styles.num} ${styles.wideCell}`}>Skudd mot</th>
              <th scope="col" className={`${styles.num} ${styles.wideCell}`}>Ballbesittelse</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.season} className={highlight.includes(r.season) ? styles.rowHighlight : undefined}>
                <th scope="row"><Link href={`/sesong/${r.season}`}>{r.season}</Link></th>
                <td className={styles.num}>{r.goalsFor}</td>
                <td className={styles.num}>{one(r.xgFor)}</td>
                <td className={styles.num}>{r.goalsAgainst}</td>
                <td className={styles.num}>{one(r.xgAgainst)}</td>
                <td className={`${styles.num} ${styles.wideCell}`}>{r.shotsFor ?? "–"}</td>
                <td className={`${styles.num} ${styles.wideCell}`}>{r.shotsAgainst ?? "–"}</td>
                <td className={`${styles.num} ${styles.wideCell}`}>{r.possession === null ? "–" : `${r.possession} %`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

/** «13.8.» til smale skjermer, der «13. august» presser tabellen ut av bredden. */
function numericDate(iso: string): string {
  const [, month, day] = iso.split("-");
  return `${Number(day)}.${Number(month)}.`;
}

function where(match: StoryMatch) {
  return match.isHome ? "hjemme" : "borte";
}

function MatchTable({ caption, matches, attendance, scorers }: {
  caption: string; matches: StoryMatch[]; attendance: boolean; scorers: NonNullable<BlockData["scorers"]>;
}) {
  const t = matchTotals(matches);
  return (
    <figure className={styles.figure}>
      <figcaption className={styles.caption}>{caption}</figcaption>
      <div className="table-scroll" tabIndex={0} role="region" aria-label={caption}>
        <table className={styles.matchTable}>
          <thead>
            <tr>
              <th scope="col">Dato</th>
              <th scope="col">Motstander</th>
              <th scope="col" className={styles.num}><span className={styles.wide}>Resultat</span><span className={styles.narrow}>Res.</span></th>
              {scorers.map((p) => <th key={p.id} scope="col" className={styles.num}><Link href={`/personer/${p.id}`}><span className={styles.wide}>{p.label}</span><abbr className={styles.narrow} title={p.label}>{p.label.slice(0, 3)}.</abbr></Link></th>)}
              {attendance && <th scope="col" className={styles.num}><span className={styles.wide}>Tilskuere</span><span className={styles.narrow}>Tilsk.</span></th>}
            </tr>
          </thead>
          <tbody>
            {matches.map((m) => (
              <tr key={m.id}>
                <td className={styles.date}>
                  <span className={styles.wide}>{formatDayMonth(m.date)}</span>
                  <span className={styles.narrow}>{numericDate(m.date)}</span>
                </td>
                <th scope="row">
                  <Link href={`/kamp/${m.id}`}>{m.opponent}</Link>{" "}
                  <span className={styles.where}>
                    <span className={styles.wide}>{where(m)}</span>
                    <abbr className={styles.narrow} title={where(m)}>{m.isHome ? "H" : "B"}</abbr>
                  </span>
                </th>
                <td className={styles.num}>
                  <span className={styles.score}>
                    <ResultBadge result={m.result} shootout={shootoutFrom(m)} />
                    {m.aafkScore}–{m.opponentScore}
                  </span>
                </td>
                {scorers.map((p) => <td key={p.id} className={`${styles.num} ${p.goals[m.id] ? "" : styles.zero}`}>{p.goals[m.id] || "·"}</td>)}
                {attendance && <td className={styles.num}>{m.attendance === null ? "–" : count(m.attendance)}</td>}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={2}>
                {t.played} kamper: {t.wins} seire, {t.draws} uavgjort, {t.losses} tap
              </th>
              <td className={styles.num}>{t.goalsFor}–{t.goalsAgainst}</td>
              {scorers.map((p) => <td key={p.id} className={styles.num}>{Object.values(p.goals).reduce((a, b) => a + b, 0)}</td>)}
              {attendance && <td />}
            </tr>
          </tfoot>
        </table>
      </div>
    </figure>
  );
}

function CompareTable({ caption, rows }: { caption: string; rows: { label: string; matches: StoryMatch[] }[] }) {
  const perMatch = (n: number, played: number) => (played === 0 ? "–" : (n / played).toLocaleString("nb-NO", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  return (
    <figure className={styles.figure}>
      <figcaption className={styles.caption}>{caption}</figcaption>
      <div className="table-scroll" tabIndex={0} role="region" aria-label={caption}>
        <table className={styles.matchTable}>
          <thead>
            <tr>
              <th scope="col">Kamper</th>
              <th scope="col" className={styles.num}>S–U–T</th>
              <th scope="col" className={styles.num}>Mål</th>
              <th scope="col" className={`${styles.num} ${styles.wideCell}`}>Scoret per kamp</th>
              <th scope="col" className={`${styles.num} ${styles.wideCell}`}>Sluppet inn per kamp</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const t = matchTotals(row.matches);
              return (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  <td className={styles.num}>{t.wins}–{t.draws}–{t.losses}</td>
                  <td className={styles.num}>{t.goalsFor}–{t.goalsAgainst}</td>
                  <td className={`${styles.num} ${styles.wideCell}`}>{perMatch(t.goalsFor, t.played)}</td>
                  <td className={`${styles.num} ${styles.wideCell}`}>{perMatch(t.goalsAgainst, t.played)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

/** Spillerens tall, regnet på samme måte som på spillersiden. */
function PlayerFacts({ personId, note, player }: { personId: string; note?: string; player: NonNullable<BlockData["player"]> }) {
  const t = player;
  const span = player.span;
  return (
    <figure className={styles.player}>
      <figcaption>
        <Link href={`/personer/${personId}`} className={styles.playerName}>{player.name}</Link>
        {span && <span className={styles.playerSpan}>{span.first}–{span.last}</span>}
      </figcaption>
      <dl className={styles.playerFacts}>
        <div><dt>Kamper</dt><dd>{count(t.played)}</dd></div>
        <div><dt>Mål</dt><dd>{count(t.goals)}</dd></div>
        <div><dt>Sesonger</dt><dd>{t.seasons}</dd></div>
      </dl>
      {note && <p className={styles.playerNote}>{note.trim()}</p>}
    </figure>
  );
}

/**
 * Vannrette søyler, én per rad, med tallet ved siden av.
 *
 * Én serie, så ingen forklaring: aksentfargen markerer bare radene teksten
 * handler om, resten står dempet. Tallet står alltid som tekst, så søylen er
 * aldri eneste bærer av verdien.
 */
function Bars({ caption, rows }: { caption: string; rows: { key: string; label: React.ReactNode; title: string; value: number | null; highlight: boolean; note?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value ?? 0));
  return (
    <figure className={styles.figure}>
      <figcaption className={styles.caption}>{caption}</figcaption>
      <ol className={styles.bars}>
        {rows.map((row) => (
          <li key={row.key} className={row.highlight ? styles.barHighlight : undefined} title={row.title}>
            <span className={styles.barLabel}>{row.label}</span>
            <span className={styles.barTrack} aria-hidden="true">
              {row.value !== null && <span className={styles.bar} style={{ width: `${(row.value / max) * 100}%` }} />}
            </span>
            <span className={styles.barValue}>{row.value === null ? "ukjent" : count(row.value)}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

function SeasonBars({ caption, seasons, highlight }: { caption: string; seasons: SeasonAttendance[]; highlight: (string | number)[] }) {
  return <Bars caption={caption} rows={seasons.map((s) => ({
    key: String(s.season),
    label: <Link href={`/sesong/${s.season}`}>{s.season}</Link>,
    title: `${s.season}, ${s.competition ?? ""}: ${s.average === null ? "ukjent" : count(s.average)} i snitt`,
    value: s.average,
    highlight: highlight.includes(s.season),
  }))} />;
}

function MatchBars({ caption, matches, highlight }: { caption: string; matches: StoryMatch[]; highlight: (string | number)[] }) {
  return <Bars caption={caption} rows={matches.map((m) => ({
    key: m.id,
    label: <Link href={`/kamp/${m.id}`}><span className={styles.wide}>{formatDayMonth(m.date)}</span><span className={styles.narrow}>{numericDate(m.date)}</span> <span className={styles.barOpponent}>{m.opponent}{m.competition.startsWith("Norgesmesterskapet") ? " (cup)" : ""}</span></Link>,
    title: `${formatDayMonth(m.date)}: ${m.opponent}, ${m.aafkScore}–${m.opponentScore}`,
    value: m.attendance,
    highlight: highlight.includes(m.id),
  }))} />;
}
