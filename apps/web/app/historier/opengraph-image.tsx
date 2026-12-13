import React from "react";
import { Eyebrow, Headline, OG, OgFrame, SERIF, renderOg } from "@/lib/og/card";
import { loadStories } from "@/lib/stories";
import { SOCIAL_IMAGE_SIZE } from "@/lib/social-card";

export const runtime = "nodejs";
export const size = SOCIAL_IMAGE_SIZE;
export const contentType = "image/png";
export const alt = "Historier fra AaFK-arkivet";

/** Oversikten: tittelen og de nyeste historiene, slik lista på siden begynner. */
export default function Image() {
  const stories = loadStories();
  return renderOg(
    <OgFrame kind="HISTORIER" path="/historier">
      <Eyebrow>{`${stories.length} historier`}</Eyebrow>
      <div style={{ display: "flex", marginTop: 18 }}>
        <Headline size={84}>Historier fra arkivet</Headline>
      </div>
      <div style={{ display: "flex", flexDirection: "column", marginTop: 26, borderTop: `1px solid ${OG.line}`, paddingTop: 14 }}>
        {stories.slice(0, 4).map((story) => (
          <div key={story.slug} style={{ display: "flex", gap: 18, fontSize: 26, lineHeight: 1.55 }}>
            <span style={{ width: 300, color: OG.muted }}>{story.period}</span>
            <span style={{ fontFamily: SERIF, fontWeight: 600, color: OG.ink }}>{story.title}</span>
          </div>
        ))}
      </div>
    </OgFrame>,
  );
}
