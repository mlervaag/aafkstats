import React from "react";
import { Badge, Eyebrow, Headline, OG, OgFrame, ResultStrip, StatRow, renderOg } from "@/lib/og/card";
import { loadSeasonCard } from "@/lib/og/season";
import { SOCIAL_IMAGE_SIZE, SocialCard } from "@/lib/social-card";

export const runtime = "nodejs";
export const size = SOCIAL_IMAGE_SIZE;
export const contentType = "image/png";

type Params = { year: string };
type ParamsArg = Params | Promise<Params>;

function cardFor(rawYear: string) {
  const year = Number(rawYear);
  return Number.isInteger(year) ? loadSeasonCard(year) : null;
}

/**
 * Alt-teksten følger bildet. En skjermleser i en feed får da det samme som den
 * seende: plassering, seire, tap og toppscorer, ikke bare «Sesong i AaFK-arkivet».
 */
export async function generateImageMetadata({ params }: { params: ParamsArg }) {
  const { year } = await params;
  const card = cardFor(year);
  return [{ id: "kort", alt: card?.alt ?? "Sesong i AaFK-arkivet", size, contentType }];
}

export default async function Image({ params }: { params: ParamsArg }) {
  const { year: rawYear } = await params;
  const card = cardFor(rawYear);

  if (!card) {
    return renderOg(
      <SocialCard kind="SESONG" title="Sesongen finnes ikke" subtitle="Se alle sesongene i AaFK-arkivet." path="/sesonger" />,
    );
  }

  return renderOg(
    <OgFrame kind="SESONG" path={`/sesong/${rawYear}`}>
      <Eyebrow>{card.eyebrow}</Eyebrow>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Headline size={112}>
          <span>AaFK&nbsp;</span>
          <span style={{ color: OG.accent }}>{rawYear}</span>
        </Headline>
        {card.badge ? (
          <Badge color={card.badge.tone === "accent" ? OG.accent : OG.muted}>{card.badge.text}</Badge>
        ) : null}
      </div>
      {card.lines.map((line) => (
        <div key={line} style={{ display: "flex", marginTop: 6, fontSize: 28, color: OG.muted }}>
          {line}
        </div>
      ))}
      <div style={{ display: "flex", flex: 1 }} />
      {card.strip.length >= 4 ? (
        <div style={{ display: "flex", flexDirection: "column", marginBottom: 24 }}>
          <ResultStrip results={card.strip} />
          {card.stripCaption ? (
            <span style={{ marginTop: 8, fontSize: 18, fontWeight: 500, color: OG.muted }}>{card.stripCaption}</span>
          ) : null}
        </div>
      ) : null}
      <div style={{ display: "flex", marginBottom: 26 }}>
        <StatRow stats={card.stats} />
      </div>
    </OgFrame>,
  );
}
