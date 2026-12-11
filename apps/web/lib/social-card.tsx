import React, { type ReactNode } from "react";
import { Eyebrow, Headline, OG, OgFrame, StatRow, headlineSize, type OgStat } from "./og/card";

export { OG_SIZE as SOCIAL_IMAGE_SIZE } from "./og/card";

type SocialCardProps = {
  /** Sidetypen øverst til høyre, f.eks. «ARKIVSAK». */
  kind?: string;
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  stats?: Array<OgStat | null | undefined | false>;
  /** Stien til siden, vises som adresse nederst. */
  path?: string;
};

/**
 * Det enkle delingskortet: overskrift, en linje under og eventuelt nøkkeltall.
 *
 * Brukes der en side ikke har noe eget å vise fram, og som reservebilde når en
 * adresse ikke finnes. Sidene med egne data (spiller, sesong, kamp, motstander)
 * har egne oppsett i `app/**\/opengraph-image.tsx`.
 */
export function SocialCard({ kind = "ARKIVET", eyebrow, title, subtitle, stats = [], path }: SocialCardProps) {
  const size = typeof title === "string" ? headlineSize(title, 92) : 84;
  return (
    <OgFrame kind={kind} path={path}>
      {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
      <Headline size={size}>{title}</Headline>
      {subtitle ? (
        <div style={{ display: "flex", marginTop: 22, fontSize: 32, lineHeight: 1.3, color: OG.muted, maxWidth: 1000 }}>
          {subtitle}
        </div>
      ) : null}
      <div style={{ display: "flex", flex: 1 }} />
      {stats.length > 0 ? (
        <div style={{ display: "flex", marginBottom: 30 }}>
          <StatRow stats={stats} />
        </div>
      ) : null}
    </OgFrame>
  );
}
