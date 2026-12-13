import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/lib/metadata";
import { CenturyLine } from "@/components/CenturyLine";
import { contributionIssueUrl, pageReference } from "@/lib/contribution-links";
import { displayDate, getClubHistory, type ClubHistory, type Era } from "@/lib/club-history";
import styles from "./History.module.css";

export const metadata: Metadata = pageMetadata(
  "Klubbens historie",
  "Aalesunds Fotballklubb fra stiftelsen i 1914 til i dag: kretsfotball på Nørvebana, Aksla og Kråmyra, heisen mellom nivåene, to norgesmesterskap og Color Line Stadion. Bygd på arkivets egne kilder.",
  "/historie",
  "website",
);

const count = (n: number) => n.toLocaleString("nb-NO");

/** «1967, 1978 og 1981». */
function list(items: (string | number)[]): string {
  const s = items.map(String);
  if (s.length <= 1) return s.join("");
  return `${s.slice(0, -1).join(", ")} og ${s.at(-1)}`;
}

const WORDS = ["null", "én", "to", "tre", "fire", "fem", "seks", "sju", "åtte", "ni", "ti", "elleve", "tolv"];
/** Små tall med bokstaver, som i løpende tekst. */
const word = (n: number) => WORDS[n] ?? String(n);
const times = (n: number) => (n === 1 ? "én gang" : `${word(n)} ganger`);

export default function HistoryPage() {
  const history = getClubHistory();
  const { eras, totals, firstYear, lastYear } = history;
  const golds = history.cupRuns.filter((r) => r.stage === "final" && r.won);

  return (
    <article className={styles.page}>
      <header className={`page-intro ${styles.intro}`}>
        <p className="eyebrow">{firstYear}–{lastYear}</p>
        <h1>Klubbens historie</h1>
        <p className="lede">
          Fra kretsfotball på Nørvebana til {golds.length === 2 ? "to" : count(golds.length)} norgesmesterskap
          og {totals.topTierSeasons} sesonger på øverste nivå. Hundreårslinja viser hele løpet. Under følger fem kapitler,
          der hvert tall og hver hendelse leder videre inn i arkivet.
        </p>
      </header>

      <section aria-labelledby="linja" className={styles.century}>
        <h2 id="linja" className="sr-only">Hundreårslinja</h2>
        <CenturyLine history={history} />
      </section>

      <nav className={styles.toc} aria-label="Kapitler">
        <ol>
          {eras.map((era) => (
            <li key={era.id}>
              <a href={`#${era.id}`}>
                <span className={styles.tocYears}>{era.from}–{era.to >= lastYear ? "" : era.to}</span>
                <span>{era.title}</span>
              </a>
            </li>
          ))}
          <li><a href="#titler"><span className={styles.tocYears}>Titler</span><span>NM, serier og krets</span></a></li>
        </ol>
      </nav>

      {eras.map((era) => <Chapter key={era.id} era={era} history={history} />)}

      <Honours history={history} />

      <section className={`content-section ${styles.gaps}`} aria-labelledby="mangler">
        <h2 id="mangler">Det arkivet ikke vet ennå</h2>
        <ul>
          <li>
            Arkivet har ingen serieplassering for AaFK før Norgesserien 1947–48. Kretsseriene før krigen er bare
            delvis registrert.
          </li>
          <li>
            Kretsmesterskapene er hentet fra NFFs årbøker, og observasjonene derfra går foreløpig til 1935.
            Mesterskap etter det kan finnes, men står ikke her.
          </li>
          <li>
            Klubbnavnet er ført som Aalesunds Fotballklub fram til 1927 og Aalesunds FK etter, men skiftet mangler
            kilde.
          </li>
          <li>
            Hovedtreneren er knyttet til hver enkelt kamp bare i nyere sesonger. Eldre trenerperioder står
            på <Link href="/trenere">trenersiden</Link> slik kildene oppgir dem.
          </li>
        </ul>
        <p>
          <a className="button-link" href={contributionIssueUrl("datafeil", "Klubbens historie", {
            sted: pageReference("Klubbens historie", "/historie"),
          })}>
            Vet du mer? Send en opplysning
          </a>
        </p>
      </section>

      <section className={`content-section ${styles.further}`} aria-labelledby="videre">
        <h2 id="videre">Les videre</h2>
        <ul>
          <li><Link href="/historier">Historier fra arkivet</Link> <span>Enkeltsesonger og rekker av kamper fortalt i dybden, med kontrollerte tall.</span></li>
          <li><Link href="/sesonger">Sesongene</Link> <span>Alle sesongene, med tabell, kamper og målscorere.</span></li>
          <li><Link href="/trenere">Trenerne</Link> <span>Hovedtrenerne og kampene under hver av dem.</span></li>
          <li><Link href="/organisasjon">Organisasjonen</Link> <span>Formenn, styrer og æresmedlemmer fra 1914.</span></li>
          <li><Link href="/hjemmebaner">Hjemmebanene</Link> <span>Nørvebana, Aksla, Kråmyra og Color Line Stadion.</span></li>
          <li><Link href="/rekorder">Rekordene</Link> <span>Største seire, flest mål og flest kamper.</span></li>
          <li><Link href="/kilder">Kildene</Link> <span>Jubileumsbøkene, medlemsbladene og avisene historien bygger på.</span></li>
        </ul>
      </section>
    </article>
  );
}

function Chapter({ era, history }: { era: Era; history: ClubHistory }) {
  const open = era.to >= history.lastYear;
  return (
    <section id={era.id} className={styles.chapter} aria-labelledby={`${era.id}-tittel`}>
      <div className={styles.margin}>
        <p className={styles.years}>
          <span>{era.from}</span>
          <span className={styles.dash} aria-hidden="true" />
          <span>{open ? "i dag" : era.to}</span>
        </p>
        <dl className={styles.facts}>
          {[1, 2, 3].filter((t) => era.tierSeasons[t]).map((t) => (
            <div key={t}>
              <dt>{t === 1 ? "Øverste nivå" : `Nivå ${t}`}</dt>
              <dd>{era.tierSeasons[t]} {era.tierSeasons[t] === 1 ? "sesong" : "sesonger"}</dd>
            </div>
          ))}
          {(era.promotions.length > 0 || era.relegations.length > 0) && (
            <div>
              <dt>Opp / ned</dt>
              <dd>{era.promotions.length} / {era.relegations.length}</dd>
            </div>
          )}
          <div><dt>Kamper i arkivet</dt><dd>{count(era.matches)}</dd></div>
        </dl>
      </div>
      <div className={styles.body}>
        <h2 id={`${era.id}-tittel`}>{era.title}</h2>
        <div className={styles.prose}>{chapterText(era, history)}</div>
        {era.milestones.length > 0 && (
          <ol className={styles.milestones} aria-label={`Milepæler ${era.from}–${era.to}`}>
            {era.milestones.map((m) => (
              <li key={m.key}>
                <time dateTime={m.date}>{m.when}</time>
                <div>
                  <Link href={m.href} className={styles.milestoneTitle}>{m.title}</Link>
                  {m.detail && <p>{m.detail}</p>}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

/**
 * Teksten til hvert kapittel. Tallene regnes ut fra dataene; det som står med
 * ord uten tall, er belagt av milepælene under teksten.
 */
function chapterText(era: Era, h: ClubHistory) {
  const span = h.years.filter((y) => y.year >= era.from && y.year <= era.to);
  const wins = h.leagueWins.filter((w) => w.year >= era.from && w.year <= era.to);
  const ground = (id: string) => h.grounds.find((g) => g.id === id);

  if (era.id === "norvebana") {
    const krets = h.kretsmester;
    const quarter = span.filter((y) => y.cup === "quarter_final").map((y) => y.year);
    const gap = longestRun(span.map((y) => y.matches === 0));
    const silent = span.slice(gap.start, gap.start + gap.length).map((y) => y.year);
    const norve = ground("norvebana");
    return (
      <>
        <p>
          Aalesunds Fotballklub ble stiftet {h.founded ? displayDate(h.founded) : firstOf(era)}.
          {norve && <> Fra {norve.from} var Nørvebana hjemmebanen, og den forble det til {norve.to}.</>}
        </p>
        {krets.length > 0 && (
          <p>
            Før det fantes et nasjonalt seriesystem, var kretsen og NM det som gjaldt. NFFs årbøker fører AaFK som
            kretsmester {word(krets.length)} ganger fra {krets[0]!.year} til {krets.at(-1)!.year}.
            {quarter.length > 0 && <> I NM gikk klubben lengst i {list(quarter)}, da det ble tap i kvartfinalen.</>}
          </p>
        )}
        {silent.length > 1 && (
          <p>Fra {silent[0]} til {silent.at(-1)} har arkivet ingen kamper.</p>
        )}
      </>
    );
  }

  if (era.id === "aksla") {
    const aksla = ground("aksla-stadion");
    const tier2 = era.tierSeasons[2] ?? 0;
    const stopped = wins.filter((w) => !w.promoted).map((w) => w.year);
    return (
      <>
        <p>
          AaFK spilte Norgesserien 1947–48, som da var det øverste nivået, men havnet på nivå 2 da serien ble lagt om.
          {tier2 > 0 && <> Der ble klubben værende resten av perioden, {tier2} sesonger i strekk.</>}
          {aksla && <> Aksla Stadion åpnet i {aksla.from} og var hjemmebane til {aksla.to}.</>}
        </p>
        {stopped.length > 0 && (
          <p>
            AaFK vant avdelingen {times(stopped.length)}, i {list(stopped)}, uten at det ga opprykk. Den siste
            kvalifiseringskampen, mot Gjøvik/Lyn i november 1962, samlet 12 000 tilskuere på Aksla.
          </p>
        )}
        <p>
          Samtidig bygde klubben ut Kråmyra, med første spadestikk i 1950, treningsbane i 1955 og klubbhus i 1961.
          Det første byggetrinnet av klubbhuset alene kostet over 6 000 dugnadstimer.
        </p>
      </>
    );
  }

  if (era.id === "heisen") {
    const moves = era.promotions.length + era.relegations.length;
    const seasons = Object.values(era.tierSeasons).reduce((a, b) => a + b, 0);
    const kramyra = ground("kramyra-stadion");
    const won3 = wins.filter((w) => w.tier === 3);
    const missed = won3.filter((w) => !w.promoted).map((w) => w.year);
    return (
      <>
        <p>
          Nedrykket i {era.relegations[0]} begynte nesten fire tiår på nivå 2 og 3. Over {seasons} sesonger skiftet
          AaFK nivå {moves} ganger, med {era.promotions.length} opprykk og {era.relegations.length} nedrykk.
          {era.tierSeasons[2] && era.tierSeasons[3] && <> {era.tierSeasons[2]} av sesongene var på nivå 2 og {era.tierSeasons[3]} på nivå 3.</>}
        </p>
        {won3.length > 0 && (
          <p>
            På nivå 3 vant AaFK serien {times(won3.length)}.
            {missed.length > 0 && <> Bare i {list(missed)} ga det ikke opprykk, etter tap i kvalifiseringen.</>}
          </p>
        )}
        {kramyra && (
          <p>
            I {kramyra.from} flyttet A-laget til Kråmyra, der klubben hadde bygd treningsbane og klubbhus, og ble der til {kramyra.to}.
          </p>
        )}
      </>
    );
  }

  if (era.id === "toppen") {
    const run = longestRun(span.map((y) => y.tier === 1));
    const runStart = run.length ? span[run.start]!.year : null;
    const cl = ground("color-line-stadion");
    const eraGolds = h.cupRuns.filter((r) => r.stage === "final" && r.won && Number(r.date.slice(0, 4)) <= era.to);
    const eu = h.european;
    return (
      <>
        <p>
          I {era.promotions[0]} kom det første opprykket til Tippeligaen. De første årene gikk det opp og ned, med
          nedrykk i {list(era.relegations.filter((y) => runStart === null || y < runStart))}.
          {runStart !== null && <> Fra {runStart} ble AaFK værende {word(run.length)} sesonger på rad på øverste nivå.</>}
        </p>
        <p>
          {cl && <>Color Line Stadion ble hjemmebane i {cl.from}. </>}
          {eraGolds.length > 0 && <>AaFK vant NM i {list(eraGolds.map((g) => g.edition))}, </>}
          {eu.matches > 0 && <>og spilte {eu.matches} europacupkamper i {list(eu.seasons)}.</>}
          {h.bestTopTier && <> Beste serieplassering er {h.bestTopTier.position}. plass, i {list(h.bestTopTier.years)}.</>}
        </p>
      </>
    );
  }

  // Siste kapittel er åpent og skrives fra det som står i dataene i dag.
  const current = span.at(-1);
  return (
    <>
      <p>
        Siden nedrykket etter {era.from - 1} har AaFK pendlet mellom de to øverste nivåene: {era.promotions.length} opprykk
        ({list(era.promotions)}) og {era.relegations.length} nedrykk ({list(era.relegations)}).
        {wins.length > 0 && <> I {list(wins.map((w) => w.year))} vant klubben 1. divisjon.</>}
      </p>
      {current?.inProgress && current.position && current.league && (
        <p>
          Sesongen {current.year} pågår. Etter {current.played ?? "?"} seriekamper står AaFK på {current.position}. plass
          i {current.league}.
        </p>
      )}
    </>
  );
}

function firstOf(era: Era) {
  return String(era.from);
}

/** Lengste sammenhengende rekke av sanne verdier. */
function longestRun(flags: boolean[]): { start: number; length: number } {
  let best = { start: 0, length: 0 };
  let start = -1;
  flags.forEach((f, i) => {
    if (f && start < 0) start = i;
    if (f && i - start + 1 > best.length) best = { start, length: i - start + 1 };
    if (!f) start = -1;
  });
  return best;
}

function Honours({ history }: { history: ClubHistory }) {
  const finals = history.cupRuns.filter((r) => r.stage === "final");
  const semis = history.cupRuns.filter((r) => r.stage === "semi_final");
  const eu = history.european;
  return (
    <section id="titler" className={`content-section ${styles.honours}`} aria-labelledby="titler-tittel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Det som er vunnet</p>
          <h2 id="titler-tittel">Titler og meritter</h2>
        </div>
      </div>

      {finals.length > 0 && (
        <div className={styles.finals}>
          {finals.map((f) => (
            <Link key={f.matchId} href={f.url} className={styles.final}>
              <span className={styles.finalYear}>{f.edition}</span>
              <span className={styles.finalLabel}>{f.won ? "Norgesmester" : "NM-finale"}</span>
              <span className={styles.finalScore}>{f.score} mot {f.opponent}</span>
              <span className={styles.finalWhere}>
                {f.venue}{f.attendance ? `, ${count(f.attendance)} tilskuere` : ""}
              </span>
            </Link>
          ))}
        </div>
      )}

      <dl className={styles.ledger}>
        {semis.length > 0 && (
          <div>
            <dt>Semifinaler i NM</dt>
            <dd>
              {semis.map((s, i) => (
                <span key={s.matchId}>
                  {i > 0 && ", "}
                  <Link href={s.url}>{s.edition}</Link> <span className={styles.aside}>({s.score} mot {s.opponent})</span>
                </span>
              ))}
            </dd>
          </div>
        )}
        {history.leagueWins.length > 0 && (
          <div>
            <dt>Vant serien eller avdelingen</dt>
            <dd>
              <ul className={styles.wins}>
                {history.leagueWins.map((w) => (
                  <li key={w.year}>
                    <Link href={`/sesong/${w.year}`}>{w.year}</Link>
                    <span>{w.league}, {w.tier === 1 ? "øverste nivå" : `nivå ${w.tier}`}</span>
                    <span className={w.promoted ? styles.up : styles.aside}>{w.promoted ? "↑ opprykk" : "ikke opprykk"}</span>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
        {history.bestTopTier && (
          <div>
            <dt>Beste plassering på øverste nivå</dt>
            <dd>
              {history.bestTopTier.position}. plass i{" "}
              {history.bestTopTier.years.map((y, i) => (
                <span key={y}>{i > 0 && (i === history.bestTopTier!.years.length - 1 ? " og " : ", ")}<Link href={`/sesong/${y}`}>{y}</Link></span>
              ))}
            </dd>
          </div>
        )}
        {eu.matches > 0 && (
          <div>
            <dt>Europacupen</dt>
            <dd>
              {eu.matches} kamper i {list(eu.seasons)}: {eu.wins} seire, {eu.draws} uavgjort og {eu.losses} tap.
            </dd>
          </div>
        )}
        {history.kretsmester.length > 0 && (
          <div>
            <dt>Kretsmester</dt>
            <dd>
              {history.kretsmester.map((k, i) => (
                <span key={k.year}>{i > 0 && ", "}<Link href={k.href}>{k.year}</Link></span>
              ))}
              <span className={styles.aside}> · ifølge NFFs årbøker</span>
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}
