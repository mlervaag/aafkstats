import React from "react";
import { Eyebrow, Headline, OG, OgFrame, ResultStrip, StatRow, headlineSize, renderOg } from "@/lib/og/card";
import { loadOpponentCard } from "@/lib/og/opponent";
import { SOCIAL_IMAGE_SIZE, SocialCard } from "@/lib/social-card";

export const runtime = "nodejs";
export const size = SOCIAL_IMAGE_SIZE;
export const contentType = "image/png";

type Params = { id: string };
type ParamsArg = Params | Promise<Params>;

export async function generateImageMetadata({ params }: { params: ParamsArg }) {
  const { id } = await params;
  const card = loadOpponentCard(id);
  return [{ id: "kort", alt: card?.alt ?? "Innbyrdes oppgjør i AaFK-arkivet", size, contentType }];
}

export default async function Image({ params }: { params: ParamsArg }) {
  const { id } = await params;
  const card = loadOpponentCard(id);

  if (!card) {
    return renderOg(
      <SocialCard kind="MOTSTANDER" title="Motstanderen finnes ikke" subtitle="Se alle motstanderne i AaFK-arkivet." path="/motstandere" />,
    );
  }

  const lines = [card.lastMeeting, card.nextMeeting].filter((line): line is string => Boolean(line));

  return renderOg(
    <OgFrame kind="MOTSTANDER" path={`/motstander/${id}`}>
      <Eyebrow>{card.eyebrow}</Eyebrow>
      <Headline size={headlineSize(`AaFK mot ${card.opponent}`, 100)}>
        <span>AaFK mot&nbsp;</span>
        <span style={{ color: OG.accent }}>{card.opponent}</span>
      </Headline>
      {lines.map((line) => (
        <div key={line} style={{ display: "flex", marginTop: 8, fontSize: 28, color: OG.muted }}>{line}</div>
      ))}
      <div style={{ display: "flex", flex: 1 }} />
      {card.strip.length >= 3 ? (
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
