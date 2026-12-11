import Link from "next/link";
import { ContributionButton } from "@/components/ContributionButton";
import type { CoachPlayer, CoachSpell, LeagueSeason, SharedSeason } from "@aafkstats/query/services/coach-matches";
import { formatDate, formatDateShort } from "@/lib/date";
import {
  coachTotals,
  counts,
  decimal,
  extremes,
  fixtureText,
  longestUnbeaten,
  percent,
  scoreText,
  wonFinal,
  type CoachMatch,
} from "@/lib/coach-career";
import { CoachMatchLog } from "./CoachMatchLog";
import styles from "./CoachCareer.module.css";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Trenerdelen av personsiden.
 *
 * Alt telles fra `match_coaches`, der byggesteget har avgjort treneren i hver
 * kamp. Grunnlaget står først, før tallene, fordi et tall regnet ut fra en
 * trenerperiode ikke er det samme som et tall fra laguttakene, og leseren skal
 * vite hvilket hen ser på før hen leser det.
 */
export function CoachSection({
  name,
  matches,
  spells,
  neighbours,
  leagueSeasons,
  players,
  alsoPlayer = false,
  shared,
  current,
}: {
  name: string;
  /** Treneren har jobben nå: den siste perioden står åpen i kilden. */
  current: boolean;
  matches: CoachMatch[];
  spells: CoachSpell[];
  /** Trenerne før og etter hver periode, i samme rekkefølge som `spells`. */
  neighbours: { before: CoachSpell | null; after: CoachSpell | null }[];
  leagueSeasons: LeagueSeason[];
  players: CoachPlayer[];
  /** Personen har også en spillerkarriere på siden, med egne filtre i adressen. */
  alsoPlayer?: boolean;
  shared: SharedSeason[];
}) {
  const counted = matches.filter(counts);
  const sum = coachTotals(counted);
  const basis = { registered: 0, adjacent: 0, period: 0 };
  for (const match of counted) basis[match.basis]++;
  const friendlies = matches.length - counted.length;
  const finals = counted.filter(wonFinal);
  const run = longestUnbeaten(counted);
  const { win, loss } = extremes(counted);
  const home = coachTotals(counted.filter((m) => m.isHome));
  const away = coachTotals(counted.filter((m) => !m.isHome));
  // Etternavnet, slik sportsjournalistikk omtaler en trener: «Rekdal», ikke «Kjetil».
  const surname = name.split(" ").at(-1) ?? name;

  const span = spells.length === 0 ? "" : spells
    .map((spell, i) => {
      const ongoing = current && i === spells.length - 1;
      if (ongoing) return `fra ${spell.fromSeason}`;
      return spell.fromSeason === spell.toSeason ? String(spell.fromSeason) : `${spell.fromSeason}–${spell.toSeason}`;
    })
    .join(" og ");

  const bySeason = new Map<number, CoachMatch[]>();
  for (const match of counted) bySeason.set(match.season, [...(bySeason.get(match.season) ?? []), match]);
  const league = new Map<number, LeagueSeason>();
  for (const row of leagueSeasons) {
    const known = league.get(row.season);
    if (!known || row.played > known.played) league.set(row.season, row);
  }

  const tiles: { label: string; value: string; detail: string }[] = [
    { label: "Kamper", value: String(sum.matches), detail: friendlies > 0 ? `og ${plural(friendlies, "treningskamp", "treningskamper")}` : "serie, cup og europacup" },
    { label: "Seire", value: String(sum.wins), detail: `${percent(sum.wins, sum.matches)} % av kampene` },
    { label: "Uavgjort", value: String(sum.draws), detail: `${percent(sum.draws, sum.matches)} %` },
    { label: "Tap", value: String(sum.losses), detail: `${percent(sum.losses, sum.matches)} %` },
    {
      label: "Mål",
      value: `${sum.goalsFor}–${sum.goalsAgainst}`,
      detail: `${sum.goalsFor - sum.goalsAgainst > 0 ? "+" : ""}${sum.goalsFor - sum.goalsAgainst} i målforskjell`,
    },
  ];
  if (sum.leagueMatches > 0) {
    tiles.push({
      label: "Poeng per seriekamp",
      value: decimal(sum.leaguePoints / sum.leagueMatches),
      detail: `${plural(sum.leagueMatches, "seriekamp", "seriekamper")}, tre poeng for seier`,
    });
  }
  if (finals.length > 0) {
    tiles.push({
      label: finals.length === 1 ? "Cuptittel" : "Cuptitler",
      value: String(finals.length),
      detail: `NM ${finals.map((m) => m.season).join(" og ")}`,
    });
  }

  // Troppslista sier noe bare der laguttakene finnes for de fleste kampene.
  // Før 1982 har arkivet nesten ingen, og da er det målscorerne som står igjen.
  // Norsk genitiv: «Rekdals», men «Tollås'».
  const owner = /[sxz]$/i.test(surname) ? `${surname}'` : `${surname}s`;
  const withLineup = counted.filter((m) => m.hasLineup).length;
  const squad = withLineup >= counted.length / 2 ? players.filter((p) => p.starts + p.bench > 0) : [];
  const shownPlayers = squad.slice(0, 10);
  const maxStarts = Math.max(1, ...shownPlayers.map((p) => p.starts));
  const scorers = [...players].filter((p) => p.goals > 0).sort((a, b) => b.goals - a.goals).slice(0, 5);
  const debutants = players.filter((p) => p.debut !== null).sort((a, b) => a.debut!.localeCompare(b.debut!));

  if (counted.length === 0) {
    const seasons = shared.map((s) => s.season);
    return (
      <section className={styles.coach} aria-labelledby="hovedtrener">
        <div className={styles.heading}>
          <h2 id="hovedtrener">Hovedtrener {seasons.length === 1 ? seasons[0] : `${seasons[0]}–${seasons.at(-1)}`}</h2>
          <Link href="/trenere" className="small">Alle hovedtrenere</Link>
        </div>
        <div className={styles.basisBox}>
          <h3>Kampene kan ikke fordeles ennå</h3>
          <SharedNote shared={shared} name={name} />
        </div>
      </section>
    );
  }

  return (
    <section className={styles.coach} aria-labelledby="hovedtrener">
      <div className={styles.heading}>
        <h2 id="hovedtrener">Hovedtrener {span}</h2>
        <Link href="/trenere" className="small">Alle hovedtrenere</Link>
      </div>

      <div className={styles.basisBox}>
        <h3>Hvor tallene kommer fra</h3>
        <div className={styles.basisBar} role="img" aria-label={`${sum.matches} tellende kamper: ${basis.registered} registrert på kampen, ${basis.adjacent} fra kampene rundt, ${basis.period} fra perioden`}>
          <span className={styles.registered} style={{ width: `${(100 * basis.registered) / Math.max(1, sum.matches)}%` }} />
          <span className={styles.adjacent} style={{ width: `${(100 * basis.adjacent) / Math.max(1, sum.matches)}%` }} />
          <span className={styles.period} style={{ width: `${(100 * basis.period) / Math.max(1, sum.matches)}%` }} />
        </div>
        <ul className={styles.basisList}>
          {basis.registered > 0 ? (
            <li><i className={styles.registered} aria-hidden="true" /><span><b>{basis.registered} registrert på kampen.</b> {name} står som trener i laguttaket.</span></li>
          ) : null}
          {basis.adjacent > 0 ? (
            <li><i className={styles.adjacent} aria-hidden="true" /><span><b>{basis.adjacent} fra kampene rundt.</b> Kampen mangler trener, men {surname} står på kampen før og kampen etter.</span></li>
          ) : null}
          {basis.period > 0 ? (
            <li><i className={styles.period} aria-hidden="true" /><span><b>{basis.period} fra perioden.</b> Arkivet vet hvilke år {surname} hadde jobben, men ikke hvem som sto på hver kamp. Kampene er gitt til den eneste treneren med en periode som dekker dem.</span></li>
          ) : null}
        </ul>
        {shared.length > 0 ? <SharedNote shared={shared} name={name} /> : null}
      </div>

      <dl className={styles.tiles}>
        {tiles.map((tile) => (
          <div key={tile.label}>
            <dt>{tile.label}</dt>
            <dd>{tile.value}</dd>
            <dd className={styles.tileDetail}>{tile.detail}</dd>
          </div>
        ))}
      </dl>

      {spells.length > 0 ? (
        <div className={styles.block}>
          <h3>{spells.length === 1 ? "Perioden" : `${spells.length} perioder`}</h3>
          <div className={styles.spells}>
            {spells.map((spell, i) => {
              const before = neighbours[i]?.before;
              const after = neighbours[i]?.after;
              const spellMatches = counted.filter((m) => m.date >= spell.fromDate && m.date <= spell.toDate);
              const t = coachTotals(spellMatches);
              return (
                <article key={spell.fromDate} className={styles.spell}>
                  <p className={styles.eyebrow}>{spell.fromSeason === spell.toSeason ? spell.fromSeason : `${spell.fromSeason}–${spell.toSeason}`}</p>
                  <p className={styles.spellDates}>
                    Første kamp {formatDate(spell.fromDate)}, {current && i === spells.length - 1 ? "siste registrerte" : "siste"} {formatDate(spell.toDate)}
                  </p>
                  <p className={styles.spellStats}>
                    <span><b>{t.matches}</b> kamper</span>
                    <span><b>{t.wins}–{t.draws}–{t.losses}</b></span>
                    <span><b>{percent(t.wins, t.matches)} %</b> seire</span>
                    {t.leagueMatches > 0 ? <span><b>{decimal(t.leaguePoints / t.leagueMatches)}</b> poeng per seriekamp</span> : null}
                  </p>
                  {before || after ? (
                    <p className="small muted">
                      {before ? <>Etter <CoachName spell={before} /></> : null}
                      {before && after ? ", før " : after ? "Før " : null}
                      {after ? <CoachName spell={after} /> : null}
                    </p>
                  ) : null}
                </article>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className={styles.block}>
        <h3>Sesong for sesong</h3>
        <div className="table-scroll">
          <table className={styles.seasonTable}>
            <thead>
              <tr>
                <th scope="col">Sesong</th>
                <th scope="col" className={styles.wide}>Serie</th>
                <th scope="col" className="num">Kamper</th>
                <th scope="col" className="num">S–U–T</th>
                <th scope="col" className={`num ${styles.wide}`}>Mål</th>
                <th scope="col">Plassering</th>
                <th scope="col" className={styles.wide}>Grunnlag</th>
              </tr>
            </thead>
            <tbody>
              {[...bySeason.entries()].map(([season, list]) => {
                const t = coachTotals(list);
                const row = league.get(season);
                const leagueHere = list.filter((m) => m.competitionType === "league" && m.stage === "regular_season").length;
                const partial = row && row.played > 0 && leagueHere < row.played;
                const b = { registered: 0, adjacent: 0, period: 0 };
                for (const m of list) b[m.basis]++;
                const basisText = b.period === list.length
                  ? "Fra perioden"
                  : b.registered === list.length
                    ? "Registrert"
                    : [b.registered ? `${b.registered} registrert` : null, b.adjacent ? `${b.adjacent} fra kampene rundt` : null, b.period ? `${b.period} fra perioden` : null].filter(Boolean).join(", ");
                return (
                  <tr key={season}>
                    <th scope="row"><Link href={`/sesong/${season}`}>{season}</Link></th>
                    <td className={styles.wide}>{row ? row.competition : "–"}</td>
                    <td className="num">{t.matches}</td>
                    <td className="num">{t.wins}–{t.draws}–{t.losses}</td>
                    <td className={`num ${styles.wide}`}>{t.goalsFor}–{t.goalsAgainst}</td>
                    <td>
                      {row?.position ? `${row.position}.${row.teams ? ` av ${row.teams}` : ""}` : "–"}
                      {row?.promoted ? <span className={styles.badge}>Opprykk</span> : null}
                      {row?.relegated ? <span className={styles.badge}>Nedrykk</span> : null}
                      {partial ? <span className="small muted"> · {leagueHere} av {row.played} seriekamper</span> : null}
                    </td>
                    <td className={styles.wide}><span className={b.period === list.length ? styles.tagPeriod : styles.tag}>{basisText}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="small muted">
          Plasseringen er lagets i serien den sesongen, også når {surname} bare hadde laget en del av den.
          Treningskamper er ikke med.
        </p>
      </div>

      <div className={styles.twoCol}>
        <div className={styles.block}>
          <h3>Høydepunkter</h3>
          <ul className={styles.highlights}>
            {finals.map((m) => (
              <li key={m.matchId}>
                <span className="small muted">{formatDateShort(m.date)} · NM-finale</span>
                <Link href={m.url}>{fixtureText(m)} {scoreText(m)}{m.decidedOnPenalties ? ", seier på straffer" : ""}</Link>
              </li>
            ))}
            {run && run.length >= 5 ? (
              <li>
                <span className="small muted">{formatDateShort(run.from)} – {formatDateShort(run.to)}</span>
                <strong>{run.length} kamper på rad uten tap</strong>
              </li>
            ) : null}
            {win ? (
              <li>
                <span className="small muted">{formatDateShort(win.date)} · {win.competition}</span>
                <Link href={win.url}>Største seier: {fixtureText(win)} {scoreText(win)}</Link>
              </li>
            ) : null}
            {loss ? (
              <li>
                <span className="small muted">{formatDateShort(loss.date)} · {loss.competition}</span>
                <Link href={loss.url}>Største tap: {fixtureText(loss)} {scoreText(loss)}</Link>
              </li>
            ) : null}
          </ul>
          <div className={styles.split}>
            <div><dt>Hjemme</dt><dd>{percent(home.wins, home.matches)} % seire</dd><dd className="small muted">{home.matches} kamper, {home.wins}–{home.draws}–{home.losses}</dd></div>
            <div><dt>Borte</dt><dd>{percent(away.wins, away.matches)} % seire</dd><dd className="small muted">{away.matches} kamper, {away.wins}–{away.draws}–{away.losses}</dd></div>
          </div>
        </div>

        {squad.length > 0 || scorers.length > 0 ? (
          <div className={styles.block}>
            <h3>{squad.length > 0 ? "Spillerne i troppen" : "Målscorerne"}</h3>
            {squad.length > 0 ? (
              <p className="small muted">{plural(squad.length, "spiller", "spillere")} sto i troppen i {withLineup === counted.length ? `${owner} ${counted.length} tellende kamper` : `de ${withLineup} av ${owner} ${counted.length} tellende kamper som har laguttak`}. Flest kamper fra start:</p>
            ) : (
              <p className="small muted">Arkivet har laguttak for {withLineup === 0 ? "ingen" : `bare ${withLineup}`} av {owner} {counted.length} tellende kamper, så troppen er ukjent. Målscorerne står i kampreferatene.</p>
            )}
            {squad.length > 0 ? <ol className={styles.players}>
              {shownPlayers.map((player) => (
                <li key={player.id}>
                  <Link href={`/personer/${player.id}`}>{player.name}</Link>
                  <span className={styles.playerBar} aria-hidden="true"><span style={{ width: `${(100 * player.starts) / maxStarts}%` }} /></span>
                  <span className="num">{player.starts}</span>
                </li>
              ))}
            </ol> : null}
            {scorers.length > 0 ? (
              <p className="small"><b>Flest mål:</b> {scorers.map((p, i) => (
                <span key={p.id}>{i > 0 ? ", " : ""}{p.linked ? <Link href={`/personer/${p.id}`}>{p.name}</Link> : p.name} {p.goals}</span>
              ))}.</p>
            ) : null}
            {debutants.length > 0 ? (
              <details className={styles.debuts}>
                <summary>{plural(debutants.length, "spiller", "spillere")} debuterte for AaFK med {surname} som trener</summary>
                <ul>
                  {debutants.map((p) => (
                    <li key={p.id}><Link href={`/personer/${p.id}`}>{p.name}</Link> <span className="small muted">{formatDateShort(p.debut!)}</span></li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>
        ) : null}
      </div>

      <CoachMatchLog matches={matches} prefix={alsoPlayer ? "trener-" : ""} />
    </section>
  );
}

/**
 * Sesongene treneren delte med andre, med et spørsmål om datoen for skiftet.
 * Spørsmålet lenket til /bidra, som ikke hadde noen vei for en trenerdato.
 * Nå åpner det skjemaet med året og navnene allerede på plass.
 */
function SharedNote({ shared, name }: { shared: SharedSeason[]; name: string }) {
  return (
    <p className={styles.shared}>
      {shared.map((s, i) => {
        const names = [name, ...s.others.map((o) => o.name)];
        const joined = `${names.slice(0, -1).join(", ")} og ${names.at(-1)}`;
        return (
          <span key={s.season}>
            {i > 0 ? " " : ""}I {s.season} hadde også {s.others.map((o, j) => (
              <span key={o.id}>{j > 0 ? (j === s.others.length - 1 ? " og " : ", ") : ""}<Link href={`/personer/${o.id}`}>{o.name}</Link></span>
            ))} jobben, uten at arkivet vet når de byttet. De {s.matches} kampene står ikke på noen av dem.{" "}
            <ContributionButton
              scope="season"
              targetId={String(s.season)}
              title={`Sesongen ${s.season}`}
              kind="missing"
              variant="inline"
              prompt={`Når byttet AaFK trener i ${s.season}? Arkivet har ${joined} samme år, uten dato for skiftet.`}
              label="Vet du når?"
            />
          </span>
        );
      })}
    </p>
  );
}

function CoachName({ spell }: { spell: CoachSpell }) {
  if (spell.candidates.length > 0) return <>{spell.candidates.map((c) => c.name).join(" eller ")}</>;
  return spell.personId ? <Link href={`/personer/${spell.personId}`}>{spell.name}</Link> : <>{spell.name}</>;
}

