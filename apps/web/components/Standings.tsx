import type { StandingsRow } from "@/lib/archive";

/**
 * Hva en plassering førte til, som en kort merkelapp.
 *
 * Bare det som endret divisjon. Kilden skriver også europacupplasser, og de
 * står i `note` på raden — de er en opplysning, men ikke en tabellskjebne.
 */
const OUTCOMES: Record<string, string> = {
  promoted: "Opprykk",
  relegated: "Nedrykk",
  promotion_playoff: "Opprykkskval.",
  relegation_playoff: "Nedrykkskval.",
  playoff: "Kvalifisering",
};

/**
 * Sluttabellen for sesongen.
 *
 * Lagnavnet er kildens eget, med unntak for registernavn og forkortelser, se
 * `StandingsRow.displayName`. Radene for lag arkivet kjenner blir lenker; resten
 * står som tekst, og det er en normal tilstand — AaFK har ikke møtt alle lagene
 * i hver divisjon de har spilt i.
 */
export function StandingsTable({ rows, season }: { rows: StandingsRow[]; season: number }) {
  if (rows.length === 0) return null;
  // På telefon vises AaFK og de nærmeste lagene først. Radene lenger unna får
  // en klasse som sesongsida skjuler til leseren ber om hele tabellen.
  const ours = rows.find((row) => row.clubId === "aalesunds-fk")?.position ?? null;
  const far = (position: number) => ours !== null && Math.abs(position - ours) > 2;

  return (
    <div className="table-scroll">
      <table className="standings-table">
        <caption className="sr-only">Sluttabell for {season}</caption>
        <thead>
          <tr>
            <th scope="col" className="col-pos">#</th>
            <th scope="col">Lag</th>
            <th scope="col" className="num">K</th>
            <th scope="col" className="num">S</th>
            <th scope="col" className="num">U</th>
            <th scope="col" className="num">T</th>
            <th scope="col" className="num">Mål</th>
            <th scope="col" className="num col-diff">±</th>
            <th scope="col" className="num">P</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isAafk = row.clubId === "aalesunds-fk";
            return (
            <tr key={row.position} className={[isAafk ? "is-aafk" : "", far(row.position) ? "is-far" : ""].join(" ").trim() || undefined}>
              <td className="num col-pos">{row.position}</td>
              <th scope="row">
                {/* Egen klubb lenkes ikke. Lenka går til «AaFK mot …», og AaFK
                    er ikke sin egen motstander — raden er allerede markert som
                    oss, så en lenke derfra lover noe som ikke finnes. */}
                {/* Kildens skrivemåte står i tittelen når tabellen viser
                    klubbens navn, så ingenting av kilden går tapt. */}
                {row.url && !isAafk
                  ? <a href={row.url} title={row.displayName !== row.team ? `I kilden: ${row.team}` : undefined}>{row.displayName}</a>
                  : <span title={row.displayName !== row.team ? `I kilden: ${row.team}` : undefined}>{row.displayName}</span>}
                {OUTCOMES[row.outcome] && (
                  <span className={`outcome outcome-${row.outcome}`}> {OUTCOMES[row.outcome]}</span>
                )}
              </th>
              <td className="num">{row.played}</td>
              <td className="num">{row.wins}</td>
              <td className="num">{row.draws}</td>
              <td className="num">{row.losses}</td>
              <td className="num">{row.goalsFor}–{row.goalsAgainst}</td>
              {/* Fortegnet skrives ut. «5» og «-5» ved siden av hverandre i en
                  kolonne uten fortegn leses feil av alle som skummer. */}
              <td className="num col-diff">{row.goalDifference > 0 ? "+" : ""}{row.goalDifference}</td>
              <td className="num"><strong>{row.points}</strong></td>
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
