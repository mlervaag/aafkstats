import React from "react";
import { Eyebrow, Headline, OG, OgFrame, SERIF, renderOg } from "@/lib/og/card";
import { formatDayMonth } from "@/lib/date";
import { dayPath } from "@/lib/day-path";
import { dayDescription, loadDay } from "@/lib/og/day";
import { SOCIAL_IMAGE_SIZE, SocialCard } from "@/lib/social-card";

export const runtime = "nodejs";
export const size = SOCIAL_IMAGE_SIZE;
export const contentType = "image/png";

type Params = { dato: string };
type ParamsArg = Params | Promise<Params>;

export async function generateImageMetadata({ params }: { params: ParamsArg }) {
  const { dato } = await params;
  const data = loadDay(dato);
  return [{ id: "kort", alt: data ? dayDescription(data.day, data.iso) : "På denne dagen i AaFK-arkivet", size, contentType }];
}

const RESULT_COLOR = { S: OG.win, U: OG.draw, T: OG.loss };

export default async function Image({ params }: { params: ParamsArg }) {
  const { dato } = await params;
  const data = loadDay(dato);

  if (!data) {
    return renderOg(<SocialCard kind="PÅ DENNE DAGEN" title="Datoen finnes ikke" subtitle="Se forsiden for dagens dato i AaFK-historien." path="/" />);
  }

  const { day, iso, monthDay } = data;
  const label = formatDayMonth(iso);
  // Finaler og semifinaler først; ellers i utvalgets rekkefølge, nyest først.
  const matches = [...(day?.highlights ?? [])]
    .sort((a, b) => Number(b.stage !== null) - Number(a.stage !== null))
    .slice(0, 3)
    .sort((a, b) => b.date.localeCompare(a.date));

  return renderOg(
    <OgFrame kind="PÅ DENNE DAGEN" path={dayPath(monthDay)}>
      <Eyebrow>{day?.scope === "week" ? "Denne uka i AaFK-historien" : "På denne dagen i AaFK-historien"}</Eyebrow>
      <Headline size={96}>{label}</Headline>
      <div style={{ display: "flex", marginTop: 12, fontSize: 28, color: OG.muted, maxWidth: 1040 }}>
        {dayDescription(day, iso)}
      </div>
      <div style={{ display: "flex", flex: 1 }} />
      {matches.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", marginTop: 20, marginBottom: 22, borderTop: `1px solid ${OG.line}` }}>
          {matches.map((m) => (
            <div key={m.matchId} style={{ display: "flex", alignItems: "center", gap: 20, padding: "10px 0", borderBottom: `1px solid ${OG.line}` }}>
              <span style={{ width: 84, fontFamily: SERIF, fontWeight: 700, fontSize: 34 }}>{m.date.slice(0, 4)}</span>
              {/* Avgjort på straffer: åpen stolpe i vinnerens farge, som merket på sidene. */}
              <div style={m.shootout
                ? { width: 14, height: 30, borderRadius: 2, border: `3px solid ${m.shootout === "won" ? OG.win : OG.loss}` }
                : { width: 14, height: 30, borderRadius: 2, background: m.result ? RESULT_COLOR[m.result] : OG.line }} />
              <span style={{ width: 110, fontSize: 32, fontWeight: 700 }}>{`${m.aafkScore}–${m.opponentScore}`}</span>
              <span style={{ fontSize: 27, color: OG.ink }}>{`${m.isHome ? "hjemme mot" : "borte mot"} ${m.opponent}`}</span>
              <span style={{ fontSize: 22, color: OG.muted }}>{[m.competition, m.stage, m.shootout ? `${m.shootout === "won" ? "vant" : "tapte"} på straffer` : null].filter(Boolean).join(" · ")}</span>
            </div>
          ))}
        </div>
      ) : null}
    </OgFrame>,
  );
}
