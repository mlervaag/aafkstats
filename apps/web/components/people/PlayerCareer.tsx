"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatDateShort } from "@/lib/date";
import { trackFilterOnce, type FilterKey } from "@/lib/analytics";
import {
  ASSISTS_FROM_SEASON,
  CARDS_FROM_SEASON,
  COMPETITION_GROUPS,
  LINEUPS_FROM_SEASON,
  EVENT_FILTERS,
  GOAL_PERIODS,
  ROLE_FILTERS,
  VENUE_FILTERS,
  competitionGroup,
  filterMatches,
  filtersFromSearch,
  filtersToSearch,
  formatMinute,
  goalPeriods,
  highlights,
  opponentKey,
  pitchSpan,
  played,
  roleText,
  seasonBars,
  totals,
  type CareerFilters,
  type PlayerMatch,
} from "@/lib/player-career";
import { ShareButton } from "@/components/ShareButton";
import styles from "./PlayerCareer.module.css";
import { ResultBadge } from "@/components/ResultBadge";

/** Filternavnene i adressen er norske; i målingen står de på samme form som resten. */
const CAREER_FILTER_KEYS: Record<keyof CareerFilters, FilterKey> = {
  sesong: "season",
  turnering: "competition",
  rolle: "role",
  hendelse: "event",
  bane: "venue",
  motstander: "opponent",
};

/**
 * Kampene til en spiller: nøkkeltall, sesongstripe, filtre og kamplista.
 *
 * Første visning rendres på serveren uten filtre, så hele lista finnes i HTML-en
 * også uten JavaScript. Filtrene legges i adressen (`?sesong=2008&hendelse=mal`)
 * slik at et utvalg kan deles som lenke.
 */
export function PlayerCareer({
  name,
  matches,
  squadNumbers = {},
  personPath,
}: {
  name: string;
  /** Spillersiden, f.eks. `/personer/tor-hogne-aaroy`. Gir «Del» på hvert faktum. */
  personPath?: string;
  matches: PlayerMatch[];
  /** Draktnummer per sesong, der personfila har det. */
  squadNumbers?: Record<number, number | null>;
}) {
  const [filters, setFilters] = useState<CareerFilters>({});
  const stripeRef = useRef<HTMLDivElement>(null);

  // På en smal skjerm får ikke alle sesongene plass. Da skal stripa åpne på de
  // nyeste sesongene, slik lista under gjør, ikke på de eldste.
  useEffect(() => {
    const stripe = stripeRef.current;
    if (stripe) stripe.scrollLeft = stripe.scrollWidth;
  }, []);

  useEffect(() => {
    const fromUrl = filtersFromSearch(window.location.search);
    if (Object.keys(fromUrl).length > 0) setFilters(fromUrl);
  }, []);

  const update = (next: CareerFilters) => {
    setFilters(next);
    const url = `${window.location.pathname}${filtersToSearch(next)}${window.location.hash}`;
    window.history.replaceState(null, "", url);
  };
  const toggle = <K extends keyof CareerFilters>(key: K, value: CareerFilters[K]) => {
    const next = { ...filters };
    if (next[key] === value || value === undefined) delete next[key];
    else {
      next[key] = value;
      trackFilterOnce("player-career", CAREER_FILTER_KEYS[key]);
    }
    update(next);
  };

  const shown = useMemo(() => filterMatches(matches, filters), [matches, filters]);
  const withoutSeason = useMemo(() => filterMatches(matches, { ...filters, sesong: undefined }), [matches, filters]);
  const sum = totals(shown);
  const all = totals(matches);
  const bars = seasonBars(matches, withoutSeason);
  const maxBar = Math.max(1, ...bars.map((bar) => bar.starts + bar.subs + bar.unlisted + bar.bench));
  const facts = highlights(shown, { formatDate: formatDateShort });
  const periods = goalPeriods(shown);
  const maxPeriod = Math.max(1, ...periods.counts);
  const goalsHome = shown.filter((match) => match.isHome).reduce((n, match) => n + match.goals.length, 0);
  const filtered = Object.keys(filters).length > 0;

  const groups = useMemo(() => {
    const bySeason = new Map<number, PlayerMatch[]>();
    for (const match of shown) {
      const list = bySeason.get(match.season) ?? [];
      list.push(match);
      bySeason.set(match.season, list);
    }
    return [...bySeason.entries()].sort((a, b) => b[0] - a[0]);
  }, [shown]);

  const opponents = useMemo(() => {
    const byKey = new Map<string, { name: string; count: number }>();
    for (const match of matches) {
      const key = opponentKey(match);
      const entry = byKey.get(key) ?? { name: match.opponent, count: 0 };
      entry.count++;
      byKey.set(key, entry);
    }
    return [...byKey.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name, "nb"));
  }, [matches]);

  const groupsPresent = new Set(matches.map(competitionGroup));
  const hasAssistData = matches.some((match) => match.season >= ASSISTS_FROM_SEASON);
  const hasCardData = matches.some((match) => match.season >= CARDS_FROM_SEASON);
  const eventOptions = EVENT_FILTERS.filter((option) =>
    option.value === "mal" || (option.value === "malgivende" ? hasAssistData : hasCardData));

  const tiles: { label: string; value: string; detail: string }[] = [
    {
      label: "Kamper spilt",
      value: String(sum.played),
      detail: sum.friendliesPlayed > 0 && filters.turnering !== "trening"
        ? `${sum.friendliesPlayed} av dem treningskamper`
        : "",
    },
    {
      label: "Fra start",
      value: String(sum.starts),
      detail: [
        sum.subs > 0 || sum.unlisted === 0 ? `${sum.subs} som innbytter` : null,
        sum.unlisted > 0 ? `${sum.unlisted} med ukjent rolle` : null,
      ].filter(Boolean).join(", "),
    },
    {
      label: "Mål",
      value: String(sum.goals),
      // Snittet per kamp gir bare mening når kampene uten mål også er kjent. Før
      // oppstillingene er de det ikke, og snittet ville blitt kunstig høyt.
      detail: sum.penalties > 0 ? `${sum.penalties} på straffe` : sum.played > 0 && sum.goals > 0 &&
        shown.every((match) => !played(match) || match.lineupKnown)
        ? `${(sum.goals / sum.played).toFixed(2).replace(".", ",")} per kamp`
        : "",
    },
  ];
  if (hasAssistData) {
    tiles.push({ label: "Målgivende", value: String(sum.assists), detail: `registrert fra ${ASSISTS_FROM_SEASON}` });
  }
  if (hasCardData) {
    tiles.push({
      label: "Kort",
      value: `${sum.yellowCards} / ${sum.redCards}`,
      detail: `gule / røde, fra ${CARDS_FROM_SEASON}`,
    });
  }
  tiles.push({ label: "Sesonger", value: String(sum.seasons), detail: "med minst én kamp" });

  const benchTotal = sum.bench + sum.benchUnknown;
  const summary = [
    `${shown.length} ${shown.length === 1 ? "kamp" : "kamper"}`,
    `${sum.played} spilt`,
    benchTotal > 0 ? `${benchTotal} på benken` : null,
    `${sum.goals} mål`,
  ].filter(Boolean).join(" · ");

  const notes: string[] = [];
  if (matches.some((match) => match.season < LINEUPS_FROM_SEASON)) {
    notes.push(`Før ${LINEUPS_FROM_SEASON} kjenner arkivet bare enkelte lagoppstillinger. Kampene herfra er de der ${name} står i en oppstilling eller har et mål eller en annen hendelse. Kamper uten mål mangler derfor for de årene, mens målene er med der referatet navngir målscoreren.`);
  }
  if (all.benchUnknown > 0) {
    notes.push(`${all.benchUnknown} ${all.benchUnknown === 1 ? "kamp" : "kamper"} der ${name} sto på benken, men kilden ikke viser om det ble et innbytte. De telles ikke som spilt.`);
  }
  if (matches.some((match) => played(match) && match.season < CARDS_FROM_SEASON)) {
    notes.push(`Kort er registrert fra ${CARDS_FROM_SEASON} og målgivende fra ${ASSISTS_FROM_SEASON}. Før det betyr null «ukjent», ikke «ingen».`);
  } else if (matches.some((match) => played(match) && match.season < ASSISTS_FROM_SEASON)) {
    notes.push(`Målgivende er registrert fra ${ASSISTS_FROM_SEASON}, og bare i omtrent halvparten av kampene.`);
  }
  const unlisted = matches.filter((match) => match.role === "unlisted" && match.lineupKnown).length;
  if (unlisted > 0) {
    notes.push(`${unlisted} ${unlisted === 1 ? "kamp" : "kamper"} der ${name} har en hendelse, men mangler i oppstillingen. De telles som spilt.`);
  }
  if (periods.withoutMinute > 0) {
    notes.push(`${periods.withoutMinute} mål mangler minutt og er ikke med i fordelingen over.`);
  }

  return (
    <section className={styles.career} aria-labelledby="kampene">
      <div className={styles.heading}>
        <h2 id="kampene">Kampene</h2>
        <p className="small muted">Talt fra lagoppstillinger og kamphendelser i arkivet.</p>
      </div>

      <dl className={styles.tiles}>
        {tiles.map((tile) => (
          <div key={tile.label}>
            <dt>{tile.label}</dt>
            <dd>{tile.value}</dd>
            {tile.detail ? <dd className={styles.tileDetail}>{tile.detail}</dd> : null}
          </div>
        ))}
      </dl>

      {bars.length > 1 ? (
        <div className={styles.stripeBlock}>
          <div className={styles.legend} aria-hidden="true">
            <span><i className={styles.swatchStart} />Startet</span>
            <span><i className={styles.swatchSub} />Byttet inn</span>
            {all.unlisted > 0 ? <span><i className={styles.swatchUnlisted} />Spilte, rolle ukjent</span> : null}
            <span><i className={styles.swatchBench} />På benken</span>
            {/* Ikke et eksempeltall her: «3 mål» ble lest som spillerens eget tall. */}
            {all.goals > 0 ? <span><b className={styles.goalMark}>Tall over søylen</b>mål i sesongen</span> : null}
          </div>
          <div className={styles.stripeScroll} ref={stripeRef}>
            <ol className={styles.stripe} aria-label="Sesonger. Velg en sesong for å se kampene.">
              {bars.map((bar) => {
                const selected = filters.sesong === bar.season;
                const total = bar.starts + bar.subs + bar.unlisted + bar.bench;
                const label = bar.empty
                  ? `${bar.season}: ingen kamper i arkivet`
                  : `${bar.season}: ${bar.starts} fra start, ${bar.subs} som innbytter, ${bar.unlisted > 0 ? `${bar.unlisted} med ukjent rolle, ` : ""}${bar.bench} på benken, ${bar.goals} mål`;
                return (
                  <li key={bar.season}>
                    <button
                      type="button"
                      className={styles.bar}
                      aria-pressed={selected}
                      aria-label={label}
                      title={label}
                      disabled={bar.empty}
                      onClick={() => toggle("sesong", bar.season)}
                    >
                      <span className={styles.barGoals}>{bar.goals > 0 ? bar.goals : ""}</span>
                      <span className={styles.barTrack}>
                        {bar.empty ? <span className={styles.barEmpty} /> : null}
                        {total > 0 ? (
                          <>
                            <span className={styles.barBench} style={{ height: `${(bar.bench / maxBar) * 100}%` }} />
                            <span className={styles.barUnlisted} style={{ height: `${(bar.unlisted / maxBar) * 100}%` }} />
                            <span className={styles.barSub} style={{ height: `${(bar.subs / maxBar) * 100}%` }} />
                            <span className={styles.barStart} style={{ height: `${(bar.starts / maxBar) * 100}%` }} />
                          </>
                        ) : null}
                      </span>
                      <span className={styles.barYear}>{String(bar.season).slice(2)}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      ) : null}

      <div className={styles.filters} role="group" aria-label="Filtrer kampene">
        {groupsPresent.size > 1 ? (
          <FilterRow label="Turnering">
            {COMPETITION_GROUPS.filter((option) => groupsPresent.has(option.value)).map((option) => (
              <Chip key={option.value} on={filters.turnering === option.value} onClick={() => toggle("turnering", option.value)}>
                {option.label}
              </Chip>
            ))}
          </FilterRow>
        ) : null}
        <FilterRow label="Rolle">
          {ROLE_FILTERS.filter((option) =>
            (option.value !== "benk" || all.bench + all.benchUnknown > 0) &&
            (option.value !== "innbytter" || all.subs > 0)).map((option) => (
            <Chip key={option.value} on={filters.rolle === option.value} onClick={() => toggle("rolle", option.value)}>
              {option.label}
            </Chip>
          ))}
        </FilterRow>
        <FilterRow label="Hendelse">
          {eventOptions.map((option) => (
            <Chip key={option.value} on={filters.hendelse === option.value} onClick={() => toggle("hendelse", option.value)}>
              {option.label}
            </Chip>
          ))}
        </FilterRow>
        <FilterRow label="Bane">
          {VENUE_FILTERS.map((option) => (
            <Chip key={option.value} on={filters.bane === option.value} onClick={() => toggle("bane", option.value)}>
              {option.label}
            </Chip>
          ))}
        </FilterRow>
        <div className={styles.filterRow}>
          <label htmlFor="career-opponent" className={styles.filterLabel}>Motstander</label>
          <select
            id="career-opponent"
            className={styles.select}
            value={filters.motstander ?? ""}
            onChange={(event) => toggle("motstander", event.target.value || undefined)}
          >
            <option value="">Alle motstandere</option>
            {opponents.map(([key, entry]) => (
              <option key={key} value={key}>{entry.name} ({entry.count})</option>
            ))}
          </select>
        </div>
      </div>

      <div className={styles.status}>
        <p aria-live="polite">
          {filters.sesong !== undefined ? `${filters.sesong}: ` : ""}{summary}
        </p>
        {filtered ? (
          <button type="button" className={styles.reset} onClick={() => update({})}>Vis alle kampene</button>
        ) : null}
      </div>

      <div className={styles.layout}>
        <div className={styles.list}>
          {groups.length === 0 ? (
            <p className={styles.empty}>Ingen kamper passer filtrene. Prøv å fjerne ett av dem.</p>
          ) : groups.map(([season, list], index) => {
            const seasonSum = totals(list);
            const number = squadNumbers[season];
            return (
              <details key={season} className={styles.season} open={filtered || index === 0}>
                <summary>
                  <span className={styles.seasonYear}>{season}</span>
                  <span className={styles.seasonStats}>
                    {seasonSum.played} spilt · {seasonSum.starts} fra start · {seasonSum.goals} mål
                    {number ? ` · nr. ${number}` : ""}
                  </span>
                </summary>
                <ol className={styles.matches}>
                  {list.map((match) => <MatchRow key={match.matchId} match={match} />)}
                </ol>
                {/* Kampene er spillerens. Resten av sesongen, tabellen og stallen
                    står på sesongsiden, som ikke var lenket herfra. */}
                <p className={styles.seasonLink}><a href={`/sesong/${season}`}>Hele sesongen {season} →</a></p>
              </details>
            );
          })}
        </div>

        <aside className={styles.side}>
          {facts.length > 0 ? (
            <section className={styles.card}>
              <h3>Verdt å vite</h3>
              <p className="small muted">Regnet ut fra kampene som vises.</p>
              <dl className={styles.facts}>
                {facts.map((fact) => (
                  <div key={fact.label}>
                    <dt className={styles.factHead}>
                      <span>{fact.label}</span>
                      {/* Den delte lenken viser faktumet for hele karrieren. Med
                          filter står noe annet her, og da deles det ikke. */}
                      {personPath && !filtered ? (
                        <ShareButton
                          path={`${personPath}/fakta/${fact.id}`}
                          title={`${name}: ${fact.label.toLowerCase()}`}
                          text={`${name}, ${fact.label.toLowerCase()}: ${fact.value}.`}
                          className={styles.factShare}
                        />
                      ) : null}
                    </dt>
                    <dd>{fact.href ? <a href={fact.href}>{fact.value}</a> : fact.value}</dd>
                    <dd className="small muted">{fact.detail}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          {sum.goals >= 3 ? (
            <section className={styles.card}>
              <h3>Når målene kom</h3>
              <ol className={styles.periods} aria-label="Mål per kvarter">
                {periods.counts.map((count, index) => (
                  <li key={GOAL_PERIODS[index]} aria-label={`${GOAL_PERIODS[index]}. minutt: ${count} mål`}>
                    <span className={styles.periodCount}>{count}</span>
                    <span className={styles.periodBar} style={{ height: `${(count / maxPeriod) * 100}%` }} />
                    <span className={styles.periodLabel}>{GOAL_PERIODS[index]}</span>
                  </li>
                ))}
              </ol>
              <p className="small muted">
                {goalsHome} mål hjemme, {sum.goals - goalsHome} borte.
                {periods.extraTime > 0 ? ` ${periods.extraTime} i ekstraomganger.` : ""}
              </p>
            </section>
          ) : null}

          {notes.length > 0 ? (
            <section className={`${styles.card} ${styles.coverage}`}>
              <h3>Hva arkivet vet</h3>
              <ul>
                {notes.map((note) => <li key={note}>{note}</li>)}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </section>
  );
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className={styles.filterRow} role="group" aria-label={label}>
      <span className={styles.filterLabel} aria-hidden="true">{label}</span>
      <div className={styles.chips}>{children}</div>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className={styles.chip} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}

function MatchRow({ match }: { match: PlayerMatch }) {
  const span = pitchSpan(match);
  const score = match.aafkScore === null || match.opponentScore === null
    ? "–"
    : match.isHome ? `${match.aafkScore}–${match.opponentScore}` : `${match.opponentScore}–${match.aafkScore}`;
  const events: { key: string; label: string; kind: string }[] = [];
  match.goals.forEach((goal, i) => events.push({ key: `g${i}`, kind: styles.goal!, label: `Mål ${formatMinute(goal)}${goal.penalty ? " (str.)" : ""}`.trim() }));
  match.ownGoals.forEach((goal, i) => events.push({ key: `o${i}`, kind: styles.ownGoal!, label: `Selvmål ${formatMinute(goal)}`.trim() }));
  match.assists.forEach((assist, i) => events.push({ key: `a${i}`, kind: styles.assist!, label: `Målgivende ${formatMinute(assist)}`.trim() }));
  match.yellowCards.forEach((card, i) => events.push({ key: `y${i}`, kind: styles.yellow!, label: `Gult ${formatMinute(card)}`.trim() }));
  match.redCards.forEach((card, i) => events.push({ key: `r${i}`, kind: styles.red!, label: `Rødt ${formatMinute(card)}`.trim() }));
  const benched = !played(match);

  return (
    <li className={benched ? styles.benched : undefined}>
      <a href={match.url} className={styles.match}>
        <span className={`${styles.date} num`}>
          {formatDateShort(match.date)}
          <span className={styles.dateCompetition}> · {match.competition}</span>
        </span>
        <span className={styles.opponent}>
          <strong>{match.isHome ? `AaFK – ${match.opponent}` : `${match.opponent} – AaFK`}</strong>
          <span className={`small muted ${styles.competition}`}>{match.competition}</span>
        </span>
        <span className={styles.score}>
          <ResultBadge result={match.result} shootout={match.shootout} />
          <span className="score num">{score}{match.shootout ? <span className="score-qualifier"> str.</span> : null}</span>
        </span>
        <span className={styles.role}>
          <span>{roleText(match)}</span>
          {span ? (
            <span className={styles.pitch} aria-hidden="true">
              <span style={{
                // Et innbytte i det 90. minutt har ingen bredde. Streken trekkes
                // da inn fra høyre kant, så den likevel synes.
                left: span.to - span.from < 3 ? `calc(${span.from}% - 3px)` : `${span.from}%`,
                width: `${span.to - span.from}%`,
              }} />
            </span>
          ) : null}
        </span>
        <span className={styles.events}>
          {events.map((event) => <span key={event.key} className={`${styles.event} ${event.kind}`}>{event.label}</span>)}
        </span>
      </a>
    </li>
  );
}
