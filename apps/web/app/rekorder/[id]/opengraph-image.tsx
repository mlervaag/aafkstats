import React from "react";
import { getRecords } from "@aafkstats/query";
import { Eyebrow, Headline, OG, OgFrame, SERIF, headlineSize, renderOg } from "@/lib/og/card";
import { recordFact } from "@/lib/record-share";
import { SOCIAL_IMAGE_SIZE, SocialCard } from "@/lib/social-card";

export const runtime = "nodejs";
export const size = SOCIAL_IMAGE_SIZE;
export const contentType = "image/png";

type Params = { id: string };
type ParamsArg = Params | Promise<Params>;

export async function generateImageMetadata({ params }: { params: ParamsArg }) {
  const { id } = await params;
  const fact = recordFact(id, getRecords());
  const alt = fact
    ? `${fact.title}: ${fact.holder}, ${fact.value}${fact.unit ? ` ${fact.unit}` : ""}.`
    : "Rekord i AaFK-arkivet";
  return [{ id: "kort", alt, size, contentType }];
}

/** Tallet krymper med lengden, så «0,99» og «25 109» får plass ved siden av navnet. */
function valueSize(value: string): number {
  if (value.length <= 3) return 200;
  if (value.length <= 5) return 150;
  return 118;
}

export default async function Image({ params }: { params: ParamsArg }) {
  const { id } = await params;
  const fact = recordFact(id, getRecords());

  if (!fact) {
    return renderOg(<SocialCard kind="REKORD" title="Rekorden finnes ikke" subtitle="Se alle rekordene i AaFK-arkivet." path="/rekorder" />);
  }

  // Plassen regnes som i en tabell: lik verdi gir lik plass. Ellers står en delt
  // rekord som om nummer to var dårligere.
  const ranked = fact.ranking.map((row, index) => ({
    ...row,
    place: fact.ranking.findIndex((other) => other.value === row.value) + 1 || index + 1,
  }));
  const runnersUp = ranked.slice(1, 4);

  return renderOg(
    <OgFrame kind="REKORD" path={`/rekorder/${id}`}>
      <Eyebrow>{fact.title}</Eyebrow>
      <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 48 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
          <span style={{ fontSize: valueSize(fact.value), fontWeight: 700, lineHeight: 0.9, letterSpacing: "-0.04em", color: OG.accent }}>
            {fact.value}
          </span>
          {fact.unit ? (
            <span style={{ marginTop: 10, fontSize: 28, fontWeight: 500, color: OG.muted, maxWidth: 360 }}>{fact.unit}</span>
          ) : null}
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <Headline size={headlineSize(fact.holder, 76)}>{fact.holder}</Headline>
          <span style={{ marginTop: 12, fontSize: 28, color: OG.muted }}>{fact.detail}</span>
          {runnersUp.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", marginTop: 22, borderTop: `1px solid ${OG.line}`, paddingTop: 12 }}>
              {runnersUp.map((row) => (
                <div key={`${row.label}-${row.detail}`} style={{ display: "flex", gap: 14, fontSize: 23, lineHeight: 1.45, color: OG.muted }}>
                  <span style={{ width: 28 }}>{`${row.place}.`}</span>
                  <span style={{ fontFamily: SERIF, fontWeight: 600, color: OG.ink }}>{row.label}</span>
                  <span>{row.value}</span>
                  {/* Samme spiller kan stå flere ganger; kampen eller året skiller dem. */}
                  {row.detail ? <span style={{ color: OG.faint }}>{row.detail}</span> : null}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <div style={{ display: "flex", marginBottom: 22, fontSize: 19, color: OG.muted }}>
        {`Regnet over: ${fact.scope.label}.`}
      </div>
    </OgFrame>,
  );
}
