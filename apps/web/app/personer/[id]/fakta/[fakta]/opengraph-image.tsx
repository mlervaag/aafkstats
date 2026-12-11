import React from "react";
import { Eyebrow, Headline, OG, OgFrame, headlineSize, renderOg } from "@/lib/og/card";
import { loadPlayerFact, playerFactPath } from "@/lib/player-fact";
import { SOCIAL_IMAGE_SIZE, SocialCard } from "@/lib/social-card";

export const runtime = "nodejs";
export const size = SOCIAL_IMAGE_SIZE;
export const contentType = "image/png";

type Params = { id: string; fakta: string };
type ParamsArg = Params | Promise<Params>;

export async function generateImageMetadata({ params }: { params: ParamsArg }) {
  const { id, fakta } = await params;
  const data = loadPlayerFact(id, fakta);
  const alt = data
    ? `${data.name}, ${data.fact.label.toLowerCase()}: ${data.fact.value}, ${data.fact.detail}.`
    : "Spiller i AaFK-arkivet";
  return [{ id: "kort", alt, size, contentType }];
}

/** Verdien er alt fra «3 mål» til «41 seire, 22 uavgjort, 30 tap»; den krymper med lengden. */
function valueSize(value: string): number {
  if (value.length <= 8) return 112;
  if (value.length <= 16) return 84;
  if (value.length <= 24) return 64;
  return 50;
}

export default async function Image({ params }: { params: ParamsArg }) {
  const { id, fakta } = await params;
  const data = loadPlayerFact(id, fakta);

  if (!data) {
    return renderOg(<SocialCard kind="SPILLER" title="Fant ikke faktumet" subtitle="Se spilleren i AaFK-arkivet." path={`/personer/${id}`} />);
  }
  const { fact, name } = data;

  return renderOg(
    <OgFrame kind="VERDT Å VITE" path={playerFactPath(id, fact.id)}>
      <Eyebrow>{fact.label}</Eyebrow>
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
        <Headline size={headlineSize(name, 72)}>{name}</Headline>
        <span
          style={{
            marginTop: 18,
            fontSize: valueSize(fact.value),
            fontWeight: 700,
            lineHeight: 1,
            letterSpacing: "-0.03em",
            color: OG.accent,
          }}
        >
          {fact.value}
        </span>
        <span style={{ marginTop: 16, fontSize: 30, color: OG.ink }}>{fact.detail}</span>
        {data.matchLine ? <span style={{ marginTop: 6, fontSize: 24, color: OG.muted }}>{data.matchLine}</span> : null}
      </div>
      {data.caveat ? (
        <div style={{ display: "flex", marginBottom: 22, fontSize: 19, color: OG.muted }}>{data.caveat}</div>
      ) : null}
    </OgFrame>,
  );
}
