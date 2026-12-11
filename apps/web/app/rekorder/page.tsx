import type { Metadata } from "next";
import { ContributionButton } from "@/components/ContributionButton";
import type { ReactNode } from "react";
import {
  getMatchFlow,
  getRecords,
  type PlayerRef,
  type RecordMatch,
  type Scope,
  type SeasonRecord,
  type Streak,
} from "@aafkstats/query";
import { JsonLd } from "@/components/JsonLd";
import { MatchFlow } from "@/components/MatchFlow";
import { SectionIndex } from "@/components/SectionIndex";
import { ShareButton } from "@/components/ShareButton";
import { STREAK_RECORDS } from "@/lib/record-share";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { pageMetadata } from "@/lib/metadata";
import { formatDateShort } from "@/lib/date";
import styles from "./Records.module.css";

const DESCRIPTION =
  "AaFKs rekorder regnet ut av arkivet: største seire og tap, lengste rekker, toppscorere, flest kamper og publikumsrekorder. Hvert tall viser hvilke år det er regnet over.";

export const metadata: Metadata = pageMetadata("Rekorder", DESCRIPTION, "/rekorder", "website");

const STREAK_LABEL: Record<Streak["kind"], string> = {
  unbeaten: "seriekamper på rad uten tap",
  wins: "seire på rad i serien",
  winless: "seriekamper på rad uten seier",
  losses: "tap på rad i serien",
};

const number = (n: number) => n.toLocaleString("nb-NO");
const score = (m: RecordMatch) => `${m.aafkScore}–${m.opponentScore}`;
const venueWord = (m: RecordMatch) => (m.isHome ? "hjemme mot" : "borte mot");
const years = (from: number, to: number) => (from === to ? `${from}` : `${from}–${to}`);

/**
 * Omfanget står rett under overskriften, ikke i en fotnote. Det er den delen av
 * en rekord som avgjør om den kan brukes, og den skal leses før tallet.
 */
function ScopeNote({ scope }: { scope: Scope }) {
  return (
    <p className={styles.scope}>
      <span className={styles.scopeLabel}>Regnet over</span> {scope.label}.
    </p>
  );
}

function Section({ id, title, scope, children }: { id: string; title: string; scope?: Scope; children: ReactNode }) {
  return (
    <section className="content-section" id={id} aria-labelledby={`${id}-tittel`}>
      <h2 id={`${id}-tittel`}>{title}</h2>
      {scope && <ScopeNote scope={scope} />}
      {children}
    </section>
  );
}

/**
 * Overskriften på et rekordkort, med «Del» når rekorden har egen adresse.
 *
 * Knappen deler `/rekorder/<id>`, ikke denne siden: den som får lenken, skal se
 * akkurat denne rekorden på delingskortet.
 */
function CardTitle({ title, shareId }: { title: string; shareId?: string }) {
  return (
    <div className={styles.cardHead}>
      <h3>{shareId ? <a href={`/rekorder/${shareId}`}>{title}</a> : title}</h3>
      {shareId ? <ShareButton path={`/rekorder/${shareId}`} title={title} /> : null}
    </div>
  );
}

function Player({ player }: { player: PlayerRef }) {
  return player.url ? <a href={player.url}>{player.name}</a> : <span>{player.name}</span>;
}

function MatchRanking({ title, matches, note, shareId }: { title: string; matches: RecordMatch[]; note?: ReactNode; shareId?: string }) {
  if (matches.length === 0) return null;
  return (
    <article className={styles.card}>
      <CardTitle title={title} shareId={shareId} />
      <ol className={styles.ranking}>
        {matches.map((m) => (
          <li key={m.matchId}>
            <a href={m.url}>
              <span className={styles.value}>{score(m)}</span>
              <span className={styles.what}>
                {venueWord(m)} {m.opponent}
                <span className={styles.meta}>{formatDateShort(m.date)} · {m.competition}</span>
              </span>
            </a>
          </li>
        ))}
      </ol>
      {note && <p className={styles.cardNote}>{note}</p>}
    </article>
  );
}

function SeasonRanking({ title, rows, unit, shareId }: { title: string; rows: SeasonRecord[]; unit: string; shareId?: string }) {
  if (rows.length === 0) return null;
  return (
    <article className={styles.card}>
      <CardTitle title={title} shareId={shareId} />
      <ol className={styles.ranking}>
        {rows.map((r) => (
          <li key={`${r.season}-${r.competition}`}>
            <a href={r.url}>
              <span className={styles.value}>{r.perMatch.toLocaleString("nb-NO", { minimumFractionDigits: 2 })}</span>
              <span className={styles.what}>
                {r.season}, {r.competition}
                <span className={styles.meta}>{r.value} {unit} på {r.played} kamper</span>
              </span>
            </a>
          </li>
        ))}
      </ol>
    </article>
  );
}

function StreakCard({ streak }: { streak: Streak }) {
  const share = STREAK_RECORDS[streak.kind];
  return (
    <article className={styles.streak}>
      <div className={styles.cardShare}><ShareButton path={`/rekorder/${share.id}`} title={share.title} /></div>
      <p className={styles.big}>{streak.length}</p>
      <p className={styles.streakLabel}>{STREAK_LABEL[streak.kind]}</p>
      <p className={styles.meta}>
        Fra <a href={streak.from.url}>{formatDateShort(streak.from.date)}</a> ({streak.from.opponent} {score(streak.from)})
        {" "}til <a href={streak.to.url}>{formatDateShort(streak.to.date)}</a> ({streak.to.opponent} {score(streak.to)})
        {streak.ongoing ? ". Rekka pågår." : "."}
      </p>
    </article>
  );
}

export default function RecordsPage() {
  const r = getRecords();
  const flow = getMatchFlow();
  const sections = [
    { id: "rekker", label: "Rekker", count: r.streaks.length },
    { id: "kampforlop", label: "Kampforløp", count: flow.analysed },
    { id: "kamper", label: "Kamper", count: r.biggestWins.length },
    { id: "sesonger", label: "Sesonger", count: r.mostLeagueGoalsSeason.length },
    { id: "malscorere", label: "Målscorere", count: r.topScorers.length },
    { id: "flest-kamper", label: "Flest kamper", count: r.mostAppearances.length },
    { id: "publikum", label: "Publikum", count: r.attendanceAny ? 1 : 0 },
  ];

  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Rekorder", path: "/rekorder" }])} />
      <header className="page-intro">
        <p className="eyebrow">Regnet ut av arkivet</p>
        <h1>Rekorder</h1>
        <p className="lede">
          Største seire, lengste rekker og klubbens toppscorere. Alt er regnet ut av kampene i arkivet,
          og under hver overskrift står hvilke kamper og år tallet bygger på. Et tall er aldri bedre
          enn dataene bak det.
        </p>
      </header>
      <SectionIndex sections={sections} label="Rekordene på denne sida" />

      {r.streaks.length > 0 && (
        <Section id="rekker" title="Rekker i serien" scope={r.streakScope}>
          <div className={styles.streaks}>
            {r.streaks.map((s) => <StreakCard key={s.kind} streak={s} />)}
          </div>
        </Section>
      )}

      {flow.analysed > 0 && (
        <Section id="kampforlop" title="Kampforløp">
          <MatchFlow flow={flow} showComebacks />
        </Section>
      )}

      <Section id="kamper" title="Kamper" scope={r.matchScope}>
        <div className={styles.grid}>
          <MatchRanking
            title="Største seire"
            shareId="storste-seier"
            matches={r.biggestWins}
            note={r.biggestFriendlyWin && (
              <>
                Med treningskamper er den største seieren{" "}
                <a href={r.biggestFriendlyWin.url}>{score(r.biggestFriendlyWin)} {venueWord(r.biggestFriendlyWin)} {r.biggestFriendlyWin.opponent}</a>{" "}
                i {r.biggestFriendlyWin.season}.
              </>
            )}
          />
          <MatchRanking title="Største seire i serien" shareId="storste-seier-i-serien" matches={r.biggestLeagueWins} />
          <MatchRanking title="Største tap" shareId="storste-tap" matches={r.biggestDefeats} />
        </div>
      </Section>

      {r.mostLeagueGoalsSeason.length > 0 && (
        <Section id="sesonger" title="Sesonger" scope={r.seasonScope}>
          <div className={styles.grid}>
            <SeasonRanking title="Flest scorede mål per seriekamp" shareId="flest-mal-per-seriekamp" rows={r.mostLeagueGoalsSeason} unit="mål" />
            <SeasonRanking title="Færrest innslupne mål per seriekamp" rows={r.fewestLeagueConcededSeason} unit="innslupne" />
          </div>
        </Section>
      )}

      <Section id="malscorere" title="Målscorere" scope={r.scorerScope}>
        <div className={styles.grid}>
          <article className={`${styles.card} ${styles.wide}`}>
            <CardTitle title="Flest mål totalt" shareId="flest-mal" />
            <div className="table-scroll">
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col" className="num">#</th>
                    <th scope="col">Spiller</th>
                    <th scope="col" className="num">Mål</th>
                    <th scope="col">År</th>
                  </tr>
                </thead>
                <tbody>
                  {r.topScorers.map((p, index) => (
                    <tr key={`${p.name}-${p.firstSeason}`}>
                      <td className="num">{index + 1}</td>
                      <th scope="row"><Player player={p} /></th>
                      <td className="num">{p.value}</td>
                      <td>{years(p.firstSeason, p.lastSeason)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
          <article className={styles.card}>
            <CardTitle title="Flest mål i én sesong" shareId="flest-mal-i-en-sesong" />
            <ol className={styles.ranking}>
              {r.topScorersSeason.map((p) => (
                <li key={`${p.name}-${p.season}`}>
                  <div className={styles.row}>
                    <span className={styles.value}>{p.value}</span>
                    <span className={styles.what}>
                      <Player player={p} />
                      <span className={styles.meta}><a href={`/sesong/${p.season}`}>{p.season}</a></span>
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </article>
          <article className={styles.card}>
            <CardTitle title="Flest mål i én kamp" shareId="flest-mal-i-en-kamp" />
            <ol className={styles.ranking}>
              {r.mostGoalsPlayerMatch.map((p) => (
                <li key={`${p.name}-${p.match.matchId}`}>
                  <div className={styles.row}>
                    <span className={styles.value}>{p.value}</span>
                    <span className={styles.what}>
                      <Player player={p} />
                      <span className={styles.meta}>
                        <a href={p.match.url}>{score(p.match)} {venueWord(p.match)} {p.match.opponent}</a>, {formatDateShort(p.match.date)}
                      </span>
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </article>
        </div>
        <p className={styles.footnote}>
          {number(r.scorerScope.unnamedGoals)} mål står uten navngitt målscorer, fordi kilden ikke oppgir det.
          Noen eldre referater gir bare etternavnet, og de målene er ikke fordelt på noen. Kjenner du en
          målscorer vi mangler,{" "}
          <ContributionButton
            scope="archive"
            targetId="arkivet"
            title="Målscorere arkivet mangler"
            kind="missing"
            variant="inline"
            prompt="Hvilken målscorer mangler arkivet? Skriv kampen, minuttet om du vet det, og hvem som scoret."
            label="si fra"
          />.
        </p>
      </Section>

      <Section id="flest-kamper" title="Flest kamper" scope={r.appearanceScope}>
        <article className={`${styles.card} ${styles.wide}`}>
          <CardTitle title="Flest kamper" shareId="flest-kamper" />
          <div className="table-scroll">
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col" className="num">#</th>
                  <th scope="col">Spiller</th>
                  <th scope="col" className="num">Kamper</th>
                  <th scope="col">År</th>
                </tr>
              </thead>
              <tbody>
                {r.mostAppearances.map((p, index) => (
                  <tr key={`${p.name}-${p.firstSeason}`}>
                    <td className="num">{index + 1}</td>
                    <th scope="row"><Player player={p} /></th>
                    <td className="num">{p.value}</td>
                    <td>{years(p.firstSeason, p.lastSeason)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </Section>

      {r.attendanceAny && (
        <Section id="publikum" title="Publikum" scope={r.attendanceScope}>
          <div className={styles.streaks}>
            {r.attendanceHome && (
              <article className={styles.streak}>
                {r.attendanceAny.matchId === r.attendanceHome.matchId && (
                  <div className={styles.cardShare}><ShareButton path="/rekorder/publikumsrekord" title="Flest tilskuere på en AaFK-kamp" /></div>
                )}
                <p className={styles.big}>{number(r.attendanceHome.attendance)}</p>
                <p className={styles.streakLabel}>flest tilskuere på hjemmekamp</p>
                <p className={styles.meta}>
                  <a href={r.attendanceHome.url}>{score(r.attendanceHome)} mot {r.attendanceHome.opponent}</a>,{" "}
                  {formatDateShort(r.attendanceHome.date)}{r.attendanceHome.venue ? `, ${r.attendanceHome.venue}` : ""}
                </p>
              </article>
            )}
            {r.attendanceAny.matchId !== r.attendanceHome?.matchId && (
              <article className={styles.streak}>
                <div className={styles.cardShare}><ShareButton path="/rekorder/publikumsrekord" title="Flest tilskuere på en AaFK-kamp" /></div>
                <p className={styles.big}>{number(r.attendanceAny.attendance)}</p>
                <p className={styles.streakLabel}>flest tilskuere på en AaFK-kamp</p>
                <p className={styles.meta}>
                  <a href={r.attendanceAny.url}>{score(r.attendanceAny)} mot {r.attendanceAny.opponent}</a>,{" "}
                  {formatDateShort(r.attendanceAny.date)}{r.attendanceAny.venue ? `, ${r.attendanceAny.venue}` : ""}
                </p>
              </article>
            )}
          </div>
          <p className={styles.footnote}>
            Hjemmebanenes egne publikumsrekorder, også fra før tilskuertallene ble ført kamp for kamp,
            står på <a href="/hjemmebaner">hjemmebanesida</a>.
          </p>
        </Section>
      )}
    </>
  );
}
