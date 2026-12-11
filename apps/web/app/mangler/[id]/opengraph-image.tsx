import React from "react";
import { OG, renderOg } from "@/lib/og/card";
import type { VerificationCaseView } from "@/lib/verifications";
import { loadVerificationCase } from "@/lib/verifications";
import { SOCIAL_IMAGE_SIZE, SocialCard } from "@/lib/social-card";

export const runtime = "nodejs";
export const alt = "Kan du hjelpe AaFK-arkivet?";
export const size = SOCIAL_IMAGE_SIZE;
export const contentType = "image/png";

const CATEGORY_LABELS: Record<VerificationCaseView["category"], string> = {
  role: "Klubbhistorie",
  identity: "Person",
  match: "Kamp",
  source_reading: "Kilde",
  club: "Klubb",
};

function questionFontSize(question: string): number {
  if (question.length <= 58) return 70;
  if (question.length <= 92) return 59;
  if (question.length <= 132) return 50;
  return 42;
}

function verificationCaseYear(item: Pick<VerificationCaseView, "question" | "claim">): string | null {
  return `${item.question} ${item.claim}`.match(/\b(?:18|19|20)\d{2}\b/)?.[0] ?? null;
}

function resolvedAnswer(item: VerificationCaseView): string {
  if (item.resolution?.answer === "yes") return "Konklusjon: JA";
  if (item.resolution?.answer === "no") return "Konklusjon: NEI";
  return "Konklusjon: IKKE AVGJORT";
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const item = loadVerificationCase(id);

  if (!item || item.publishedAt === null) {
    return renderOg(
      <SocialCard
        kind="ARKIVSAK"
        title="Arkivsaken finnes ikke"
        subtitle="Se de åpne spørsmålene og hjelp oss med en kilde."
        path="/mangler"
      />,
    );
  }

  const year = verificationCaseYear(item);
  const isResolved = item.status === "resolved" || item.status === "rejected";
  const context = [CATEGORY_LABELS[item.category], year].filter(Boolean).join(" · ");

  return renderOg(
    <SocialCard
      kind={isResolved ? "LØST ARKIVSAK" : "KAN DU HJELPE?"}
      eyebrow={context}
      title={
        <span style={{ fontSize: questionFontSize(item.question) }}>
          {item.question}
        </span>
      }
      subtitle={
        <span style={{ color: OG.accent, fontSize: 36, fontWeight: 700 }}>
          {isResolved ? resolvedAnswer(item) : "JA, NEI eller usikkert?"}
        </span>
      }
      path={`/mangler/${id}`}
    />,
  );
}
