import React from "react";
import { Eyebrow, Headline, OG, OgFrame, renderOg } from "@/lib/og/card";
import { QUESTIONS_PER_DAY } from "@/lib/quiz";
import { SOCIAL_IMAGE_SIZE } from "@/lib/social-card";

export const runtime = "nodejs";
export const size = SOCIAL_IMAGE_SIZE;
export const contentType = "image/png";
export const alt = "Dagens AaFK-quiz: fem nye spørsmål hver dag, laget av AaFK-arkivet";

/** Likt hver dag. Et spørsmål på bildet ville vært gårsdagens i alle delinger som allerede er gjort. */
export default function Image() {
  return renderOg(
    <OgFrame kind="QUIZ" path="/quiz">
      <Eyebrow>Nye spørsmål hver dag</Eyebrow>
      <div style={{ display: "flex", marginTop: 18 }}>
        <Headline size={110}>Dagens AaFK-quiz</Headline>
      </div>
      <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 36 }}>
        <span style={{ fontSize: 210, fontWeight: 700, lineHeight: 0.9, letterSpacing: "-0.04em", color: OG.accent }}>
          {QUESTIONS_PER_DAY}
        </span>
        <span style={{ fontSize: 34, fontWeight: 500, color: OG.muted, maxWidth: 620, lineHeight: 1.25 }}>
          spørsmål om kampene, spillerne og sesongene. Hvert svar står i arkivet.
        </span>
      </div>
    </OgFrame>,
  );
}
