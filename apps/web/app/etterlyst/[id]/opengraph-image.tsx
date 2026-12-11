import React from "react";
import { OG, renderOg } from "@/lib/og/card";
import { SOCIAL_IMAGE_SIZE, SocialCard } from "@/lib/social-card";
import { loadWantedAsk } from "@/lib/wanted";

export const runtime = "nodejs";
export const alt = "Etterlyst: vet du svaret?";
export const size = SOCIAL_IMAGE_SIZE;
export const contentType = "image/png";

/** Spørsmålet er det eneste som skal leses på kortet, så det får plassen. */
function questionFontSize(question: string): number {
  if (question.length <= 58) return 70;
  if (question.length <= 92) return 59;
  if (question.length <= 132) return 50;
  return 42;
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ask = loadWantedAsk(id);

  if (!ask) {
    return renderOg(
      <SocialCard
        kind="ETTERLYST"
        title="Vet du svaret?"
        subtitle="Spørsmål AaFK-arkivet ikke kan svare på selv."
        path="/etterlyst"
      />,
    );
  }

  return renderOg(
    <SocialCard
      kind="ETTERLYST"
      eyebrow={ask.context}
      title={<span style={{ fontSize: questionFontSize(ask.question) }}>{ask.question}</span>}
      subtitle={<span style={{ color: OG.accent, fontSize: 36, fontWeight: 700 }}>Vet du svaret? Ingen konto trengs.</span>}
      path={`/etterlyst/${ask.id}`}
    />,
  );
}
