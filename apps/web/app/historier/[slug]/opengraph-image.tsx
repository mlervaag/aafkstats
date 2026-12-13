import React from "react";
import { Eyebrow, Headline, OG, OgFrame, headlineSize, renderOg } from "@/lib/og/card";
import { getStory, loadStories } from "@/lib/stories";
import { SOCIAL_IMAGE_SIZE, SocialCard } from "@/lib/social-card";

export const runtime = "nodejs";
export const size = SOCIAL_IMAGE_SIZE;
export const contentType = "image/png";

type Params = { slug: string };
type ParamsArg = Params | Promise<Params>;

export function generateStaticParams() {
  return loadStories().map((story) => ({ slug: story.slug }));
}

export async function generateImageMetadata({ params }: { params: ParamsArg }) {
  const { slug } = await params;
  const story = getStory(slug);
  const alt = story ? `${story.title}. ${story.card.value} ${story.card.label}.` : "Historie i AaFK-arkivet";
  // Ny id gir ny adresse. Bildene sendes som uforanderlige i et år, og den første
  // utgaven sa «Historien finnes ikke» fordi historiefilene manglet i bunten. Med
  // samme adresse ville nettlesere og delingstjenester beholdt det bildet.
  return [{ id: "delingskort", alt, size, contentType }];
}

/** Tallet krymper med lengden, så «12» og «12 000» begge får plass. */
function valueSize(value: string): number {
  if (value.length <= 2) return 210;
  if (value.length <= 4) return 170;
  return 140;
}

/**
 * Tittelen og ett nøkkeltall fra historien. Tallet er skrevet for hånd i
 * historiefila, men testen krever at det står i teksten, der kontrollene
 * dekker det.
 */
export default async function Image({ params }: { params: ParamsArg }) {
  const { slug } = await params;
  const story = getStory(slug);
  if (!story) {
    return renderOg(<SocialCard kind="HISTORIE" title="Historien finnes ikke" subtitle="Se alle historiene i AaFK-arkivet." path="/historier" />);
  }
  return renderOg(
    <OgFrame kind="HISTORIE" path={`/historier/${story.slug}`}>
      <Eyebrow>{story.period}</Eyebrow>
      <div style={{ display: "flex", marginTop: 18 }}>
        <Headline size={headlineSize(story.title, 84)}>{story.title}</Headline>
      </div>
      <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 36 }}>
        <span style={{ fontSize: valueSize(story.card.value), fontWeight: 700, lineHeight: 0.9, letterSpacing: "-0.04em", color: OG.accent }}>
          {story.card.value}
        </span>
        <span style={{ fontSize: 34, fontWeight: 500, color: OG.muted, maxWidth: 520, lineHeight: 1.25 }}>{story.card.label}</span>
      </div>
    </OgFrame>,
  );
}
