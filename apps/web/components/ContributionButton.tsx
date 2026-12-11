"use client";

import { useRef, useState } from "react";
import { ContributionDialog, type ContributionKind, type ContributionScope } from "./ContributionDialog";
import { trackEvent } from "@/lib/analytics";

interface Props {
  scope: ContributionScope;
  targetId: string;
  title: string;
  label?: string;
  /** Typen skjemaet åpner med. */
  kind?: ContributionKind;
  /** Spørsmålet siden stiller, der hullet vises. */
  prompt?: string;
  /**
   * `inline` er en tekstknapp i løpende tekst eller ved siden av et hull, som
   * «Vet du hvem?» ved et mål uten målscorer. `primary` er den fylte knappen
   * som hovedhandling i en seksjon, som på mangellista. Standard er den vanlige
   * knappen.
   */
  variant?: "button" | "inline" | "primary";
}

/** Etiketten når kallstedet ikke oppgir en. Sto som «Bidra om kampen» for alle tre. */
const DEFAULT_LABEL: Record<ContributionScope, string> = {
  match: "Bidra om kampen",
  season: "Bidra om sesongen",
  person: "Bidra om personen",
  archive: "Bidra til arkivet",
};

const VARIANT_CLASS: Record<NonNullable<Props["variant"]>, string> = {
  button: "contribution-trigger",
  inline: "contribution-ask",
  primary: "button-link",
};

export function ContributionButton({ scope, targetId, title, label, kind = "memory", prompt, variant = "button" }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const closeDialog = () => {
    setIsOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={VARIANT_CLASS[variant]}
        onClick={() => {
          trackEvent("contribution-opened", { scope, kind, has_prompt: Boolean(prompt) });
          setIsOpen(true);
        }}
      >
        {label ?? DEFAULT_LABEL[scope]}
      </button>

      {isOpen && (
        <ContributionDialog
          isOpen={isOpen}
          onClose={closeDialog}
          scope={scope}
          targetId={targetId}
          title={title}
          kind={kind}
          prompt={prompt}
        />
      )}
    </>
  );
}
