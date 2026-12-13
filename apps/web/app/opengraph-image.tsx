import React from "react";
import { loadOverview } from "@/lib/archive";
import { Eyebrow, Headline, OG, OgFrame, StatRow, renderOg } from "@/lib/og/card";
import { SOCIAL_IMAGE_SIZE } from "@/lib/social-card";

export const runtime = "nodejs";
export const alt = "AaFK-arkivet: Aalesunds Fotballklubbs kamper, sesonger og personer i et åpent, kildeført arkiv";
export const size = SOCIAL_IMAGE_SIZE;
export const contentType = "image/png";

/**
 * Forsidebildet, og bildet for alle sider uten eget.
 *
 * Det arves av registrene og de faste sidene (sesonger, personer, om arkivet),
 * så det skal si hva arkivet er og hvor mye det rommer, ikke vise noe som bare
 * gjelder én side.
 */
export default function Image() {
  const { totals } = loadOverview();
  const first = totals.first ? totals.first.slice(0, 4) : null;

  return renderOg(
    <OgFrame kind="ARKIVET" path="/">
      <Eyebrow>Aalesunds Fotballklubb{first ? ` · ${first} til i dag` : ""}</Eyebrow>
      <Headline size={86}>
        <span>Klubbhistorien,&nbsp;</span>
        <span style={{ color: OG.accent }}>kildeført</span>
      </Headline>
      <div style={{ display: "flex", marginTop: 20, fontSize: 31, lineHeight: 1.3, color: OG.muted, maxWidth: 980 }}>
        Kamper, sesonger, motstandere, spillere og historiske kilder, samlet og søkbart.
      </div>
      <div style={{ display: "flex", flex: 1 }} />
      <div style={{ display: "flex", marginBottom: 30 }}>
        <StatRow
          stats={[
            totals.played > 0 && { label: "Kamper", value: totals.played.toLocaleString("nb-NO") },
            totals.seasons > 0 && { label: "Sesonger", value: totals.seasons },
            totals.opponents > 0 && { label: "Motstandere", value: totals.opponents },
          ]}
        />
      </div>
    </OgFrame>,
  );
}
