import { Fragment } from "react";
import { getOpponentInsights } from "@aafkstats/query";
import { getPendingMilestones } from "@aafkstats/query/services/match-insights";
import { CalendarLinks } from "@/components/CalendarLinks";
import { LineView } from "@/components/MatchInsights";
import { MatchList } from "@/components/MatchList";
import { trackOnward } from "@/lib/analytics-attrs";
import { loadCountingMeetings } from "@/lib/archive";
import type { MatchDetail } from "@/lib/match-detail";
import { preMatchRows, preMatchScope } from "@/lib/pre-match";

/** Så mange tidligere møter står i lista. Resten er ett klikk unna. */
const LATEST = 5;

/** Oppgjøret slik arkivet kjenner det, på siden til en kamp som ikke er spilt. */
export function PreMatch({ match }: { match: MatchDetail }) {
  const insights = getOpponentInsights(match.opponent_club_id);
  const pending = getPendingMilestones();
  const rows = preMatchRows({
    opponent: match.opponent_name,
    isHome: match.is_home === 1,
    neutralVenue: match.neutral_venue === 1,
    insights,
    milestones: pending?.matchId === match.id ? pending.milestones : [],
  });
  const meetings = loadCountingMeetings(match.opponent_club_id);
  const latest = meetings.slice(0, LATEST);

  return (
    <section aria-labelledby="for-kampen" {...trackOnward("pre-match")}>
      <h2 id="for-kampen">Før kampen</h2>
      <p className="small muted">{preMatchScope(match.opponent_name, insights.counted, meetings.some((meeting) => meeting.decidedOnPenalties))}</p>
      {rows.length > 0 && (
        <dl className="facts">
          {rows.map((row) => (
            <Fragment key={row.label}>
              <dt>{row.label}</dt>
              <dd>
                {row.lines.map((line, i) => (
                  <span key={i} className="match-insight-line"><LineView line={line} /></span>
                ))}
              </dd>
            </Fragment>
          ))}
        </dl>
      )}
      {latest.length > 0 && (
        <>
          <h3 className="subsection-heading">{latest.length === 1 ? "Forrige møte" : "De siste møtene"}</h3>
          <MatchList matches={latest} />
        </>
      )}
      <CalendarLinks />
    </section>
  );
}
