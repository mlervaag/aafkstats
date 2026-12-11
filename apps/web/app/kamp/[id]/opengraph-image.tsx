import React from "react";
import { Badge, Eyebrow, OG, OgFrame, SERIF, renderOg } from "@/lib/og/card";
import { loadMatchCard, type MatchCard } from "@/lib/og/match";
import { SOCIAL_IMAGE_SIZE, SocialCard } from "@/lib/social-card";

export const runtime = "nodejs";
export const size = SOCIAL_IMAGE_SIZE;
export const contentType = "image/png";

type Params = { id: string };
type ParamsArg = Params | Promise<Params>;

export async function generateImageMetadata({ params }: { params: ParamsArg }) {
  const { id } = await params;
  const card = loadMatchCard(id);
  return [{ id: "kort", alt: card?.alt ?? "Kamp i AaFK-arkivet", size, contentType }];
}

/** Lagnavnet i resultattavla. Lange navn krymper, så resultatet holder seg i midten. */
function nameSize(name: string): number {
  if (name.length <= 10) return 58;
  if (name.length <= 16) return 50;
  if (name.length <= 22) return 42;
  return 36;
}

const TONE = { win: OG.win, draw: OG.draw, loss: OG.loss };

function Team({ name, scorers, align }: { name: string; scorers: string[] | null; align: "left" | "right" }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        flex: 1,
        alignItems: align === "right" ? "flex-end" : "flex-start",
        textAlign: align,
      }}
    >
      <span
        style={{
          fontFamily: SERIF,
          fontWeight: 700,
          fontSize: nameSize(name),
          lineHeight: 1.05,
          letterSpacing: "-0.01em",
        }}
      >
        {name}
      </span>
      {scorers && scorers.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: align === "right" ? "flex-end" : "flex-start", marginTop: 14 }}>
          {scorers.slice(0, 4).map((line) => (
            <span key={line} style={{ fontSize: 23, lineHeight: 1.35, color: OG.muted }}>{line}</span>
          ))}
          {scorers.length > 4 ? <span style={{ fontSize: 23, color: OG.muted }}>{`+ ${scorers.length - 4} til`}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

function Board({ card }: { card: MatchCard }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-start", width: "100%", gap: 36 }}>
      <Team name={card.home} scorers={card.scorers?.home ?? null} align="right" />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          minWidth: 220,
        }}
      >
        <span
          style={{
            fontSize: card.score ? 120 : 64,
            fontWeight: 700,
            lineHeight: 0.9,
            letterSpacing: "-0.03em",
            color: card.score ? OG.ink : OG.muted,
            marginTop: card.score ? -6 : 0,
          }}
        >
          {card.score ?? "mot"}
        </span>
      </div>
      <Team name={card.away} scorers={card.scorers?.away ?? null} align="left" />
    </div>
  );
}

export default async function Image({ params }: { params: ParamsArg }) {
  const { id } = await params;
  const card = loadMatchCard(id);

  if (!card) {
    return renderOg(<SocialCard kind="KAMP" title="Kampen finnes ikke" subtitle="Se kampene i AaFK-arkivet." path="/sesonger" />);
  }

  return renderOg(
    <OgFrame kind="KAMP" path={`/kamp/${id}`}>
      <Eyebrow>{card.eyebrow}</Eyebrow>
      <div style={{ display: "flex", flex: 1, alignItems: "center", paddingBottom: 12 }}>
        <Board card={card} />
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 22, marginBottom: 26, fontSize: 24, color: OG.muted }}>
        {card.outcome ? <Badge color={TONE[card.outcome.tone]}>{card.outcome.text}</Badge> : null}
        <span style={{ display: "flex" }}>{[card.scoreNote, ...card.facts].filter(Boolean).join("  ·  ")}</span>
      </div>
    </OgFrame>,
  );
}
