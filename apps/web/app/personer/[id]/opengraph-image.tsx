import React from "react";
import { CareerStrip, Eyebrow, Headline, OG, OgFrame, StatRow, headlineSize, renderOg } from "@/lib/og/card";
import { loadPlayerCard } from "@/lib/og/player";
import { SOCIAL_IMAGE_SIZE, SocialCard } from "@/lib/social-card";

export const runtime = "nodejs";
export const size = SOCIAL_IMAGE_SIZE;
export const contentType = "image/png";

type Params = { id: string };
type ParamsArg = Params | Promise<Params>;

export async function generateImageMetadata({ params }: { params: ParamsArg }) {
  const { id } = await params;
  const card = loadPlayerCard(id);
  return [{ id: "kort", alt: card?.alt ?? "Person i AaFK-arkivet", size, contentType }];
}

export default async function Image({ params }: { params: ParamsArg }) {
  const { id } = await params;
  const card = loadPlayerCard(id);

  if (!card) {
    return renderOg(<SocialCard kind="PERSON" title="Personen finnes ikke" subtitle="Se alle personene i AaFK-arkivet." path="/personer" />);
  }

  return renderOg(
    <OgFrame kind={card.kind} path={`/personer/${id}`}>
      {card.eyebrow ? <Eyebrow>{card.eyebrow}</Eyebrow> : null}
      <Headline size={headlineSize(card.name, 100)}>{card.name}</Headline>
      {card.lines.map((line) => (
        <div key={line} style={{ display: "flex", marginTop: 8, fontSize: 28, lineHeight: 1.3, color: OG.muted, maxWidth: 1040 }}>
          {line}
        </div>
      ))}
      <div style={{ display: "flex", flex: 1 }} />
      {card.stats.length > 0 || card.bars.length > 0 ? (
        <div style={{ display: "flex", alignItems: "flex-end", gap: 48, marginBottom: 26 }}>
          {card.stats.length > 0 ? (
            <div style={{ display: "flex", width: card.bars.length > 0 ? 560 : 1056 }}>
              <StatRow stats={card.stats} />
            </div>
          ) : null}
          {card.bars.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
              <CareerStrip bars={card.bars} height={100} width={448} />
              {card.barsCaption ? (
                <span style={{ marginTop: 2, fontSize: 17, fontWeight: 500, color: OG.muted }}>{card.barsCaption}</span>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </OgFrame>,
  );
}
