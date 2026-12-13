"use client";

import { useEffect, useId, useRef, useState } from "react";
import { contributionIssueUrl, pageReference } from "@/lib/contribution-links";
import { trackEvent } from "@/lib/analytics";

/** En feilmelding serveren har skrevet, til forskjell fra en nettverksfeil. */
class ServerMessage extends Error {}

export type ContributionScope = "match" | "season" | "person" | "archive";

/**
 * Hva bidraget er.
 *
 * Skjemaet tok bare imot minner. Rettelser og manglende opplysninger gikk til
 * GitHub-maler som krevde konto, og ingen utenfor prosjektet brukte dem. De som
 * ville rette noe, skrev det i minnefeltet i stedet. Nå går alle tre samme vei,
 * og saken i innboksen får en etikett etter typen.
 *
 * `story` er et forslag til historiesidene: en rekke opplysninger som henger
 * sammen og kan fortelle noe mer enn hver for seg. Den har egen knapp der
 * historiene står, og velges ikke blant de tre andre.
 */
export type ContributionKind = "memory" | "correction" | "missing" | "story";

export interface ContributionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  scope: ContributionScope;
  targetId: string;
  title: string;
  /** Typen skjemaet åpner med. */
  kind?: ContributionKind;
  /**
   * Et konkret spørsmål fra siden, som «Hvem scoret målet i 34. minutt?».
   * Da er typen gitt, og typevalget vises ikke.
   */
  prompt?: string;
}

const KIND_CHOICES: { kind: ContributionKind; label: string }[] = [
  { kind: "memory", label: "Et minne" },
  { kind: "correction", label: "Noe er feil" },
  { kind: "missing", label: "Noe mangler" },
];

/** Etikett, eksempel og kildehjelp for hver type. */
const COPY: Record<ContributionKind, { text: string; placeholder: (isPerson: boolean) => string; source: string }> = {
  memory: {
    text: "Hva vil du fortelle?",
    placeholder: (isPerson) => isPerson
      ? "For eksempel: «Han var lagleder for juniorlaget dette året …»"
      : "For eksempel: «Dette var kampen der …»",
    source: "Hvor vet du det fra? (valgfritt)",
  },
  correction: {
    text: "Hva står feil, og hva er riktig?",
    placeholder: () => "For eksempel: «Målet i 62. minutt ble scoret av Arne Larsen, ikke Arne Larssen.»",
    source: "Hvor vet du det fra?",
  },
  missing: {
    text: "Hva vet du?",
    placeholder: () => "For eksempel: «Kampen ble spilt på Kråmyra, avspark kl. 18.»",
    source: "Hvor vet du det fra?",
  },
  story: {
    text: "Hva er historien?",
    placeholder: () => "For eksempel: «Samme uke som … skjedde også …, og etterpå …»",
    source: "Hvor kan det kontrolleres? (valgfritt)",
  },
};

/** Adressen til siden bidraget gjelder. */
function pathFor(scope: ContributionScope, targetId: string): string {
  if (scope === "match") return `/kamp/${targetId}`;
  if (scope === "season") return `/sesong/${targetId}`;
  if (scope === "person") return `/personer/${targetId}`;
  return "/";
}

/**
 * GitHub-skjemaet for den som heller vil bruke det. Det er ikke lenger
 * hovedveien, men en rettelse med konto og full mal er fortsatt velkommen.
 */
function githubRoute(kind: ContributionKind, scope: ContributionScope, title: string, here: string): string | null {
  if (kind === "memory" || kind === "story") return null;
  if (kind === "missing" && scope === "match") return contributionIssueUrl("ny-kilde", title, { kamp: here });
  if (kind === "missing" && scope === "season") return contributionIssueUrl("manglende-kamp", title, { annet: `Gjelder ${title}.` });
  return contributionIssueUrl("datafeil", title, scope === "archive" ? undefined : { sted: here });
}

export function ContributionDialog({ isOpen, onClose, scope, targetId, title, kind: initialKind = "memory", prompt }: ContributionDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const ids = useId();

  const [kind, setKind] = useState<ContributionKind>(initialKind);
  const [text, setText] = useState("");
  const [source, setSource] = useState("");
  const [contributor, setContributor] = useState("");

  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) dialog.showModal();
      document.body.style.overflow = "hidden";
    } else {
      if (dialog.open) dialog.close();
      document.body.style.overflow = "";
    }

    return () => { document.body.style.overflow = ""; };
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;

    setStatus("loading");
    setErrorMsg("");

    const tracked = { scope, kind, status: "ok" as const, has_source: source.trim() !== "", has_prompt: Boolean(prompt) };
    try {
      const res = await fetch("/api/contributions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope,
          targetId,
          pageUrl: window.location.pathname,
          kind,
          ...(prompt ? { prompt } : {}),
          text,
          source,
          contributor,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new ServerMessage(data.error || "Noe gikk galt under innsending. Prøv igjen.");
      }

      setStatus("success");
      trackEvent("contribution-submitted", tracked);
    } catch (err: unknown) {
      setStatus("error");
      // Bare meldinger serveren selv har skrevet vises som de er. Alt annet er
      // nettleserens egne feil — «Failed to fetch», «Load failed» — på engelsk.
      setErrorMsg(err instanceof ServerMessage
        ? err.message
        : "Fikk ikke kontakt med arkivet. Sjekk nettforbindelsen og prøv igjen.");
      trackEvent("contribution-submitted", { ...tracked, status: "error" as const });
    }
  };

  const isPerson = scope === "person";
  const copy = COPY[kind];
  const here = pageReference(title, pathFor(scope, targetId));
  const github = githubRoute(kind, scope, title, here);

  return (
    <dialog
      ref={dialogRef}
      className="contribution-dialog"
      aria-labelledby={`${ids}-title`}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="contribution-content">
        <div className="contribution-header">
          <h2 id={`${ids}-title`}>{prompt ? "Vet du svaret?" : kind === "story" ? "Foreslå en historie" : "Bidra til arkivet"}</h2>
          <button type="button" className="close-button" onClick={onClose} aria-label="Lukk">×</button>
        </div>

        {status === "success" ? (
          <div className="contribution-success">
            <h3>Takk!</h3>
            <p>
              {kind === "memory"
                ? "Minnet ditt er sendt inn. Det blir lest før det eventuelt vises på siden."
                : kind === "story"
                ? "Forslaget er sendt inn. Det blir kontrollert mot kampdataene og kildene før det eventuelt blir en historie."
                : "Opplysningen er sendt inn. Den blir kontrollert mot kildene før arkivet endres."}
              {" "}Arkivet drives på fritiden, så det kan ta litt tid.
            </p>
            <button type="button" className="action-button" onClick={onClose}>Lukk</button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="contribution-form">
            <div className="contribution-form-body">
            {prompt ? (
              <div className="contribution-prompt">
                <p className="contribution-prompt-question">{prompt}</p>
                <p className="small muted">{title}</p>
              </div>
            ) : kind === "story" ? (
              <p className="small muted contribution-context">
                Kamper, personer, datoer eller hendelser som henger sammen, og som kanskje betyr mer enn hver for seg.
                Det holder med et spor; resten kontrollerer vi.
              </p>
            ) : (
              <>
                <p className="small muted contribution-context">Gjelder: <strong>{title}</strong></p>
                <fieldset className="contribution-kind">
                  <legend className="sr-only">Hva vil du bidra med?</legend>
                  {KIND_CHOICES.map((choice) => (
                    <label key={choice.kind} className={choice.kind === kind ? "is-selected" : undefined}>
                      <input
                        type="radio"
                        name={`${ids}-kind`}
                        value={choice.kind}
                        checked={choice.kind === kind}
                        onChange={() => setKind(choice.kind)}
                        disabled={status === "loading"}
                      />
                      {choice.label}
                    </label>
                  ))}
                </fieldset>
              </>
            )}

            <div className="form-group">
              <label htmlFor={`${ids}-text`}>
                {prompt ? "Svaret ditt" : copy.text} <span className="req">*</span>
              </label>
              <textarea
                id={`${ids}-text`}
                required
                rows={4}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={prompt ? "Skriv det du vet, også om du er usikker." : copy.placeholder(isPerson)}
                maxLength={2000}
                disabled={status === "loading"}
              />
            </div>

            <div className="form-group">
              <label htmlFor={`${ids}-source`}>{prompt ? "Hvor vet du det fra?" : copy.source}</label>
              <input
                id={`${ids}-source`}
                type="text"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                aria-describedby={`${ids}-source-help`}
                disabled={status === "loading"}
                maxLength={300}
              />
              <p id={`${ids}-source-help`} className="small muted form-help">
                En lenke, en avis med dato, et kampprogram, en bok, eller «jeg var der».
                {(kind === "correction" || kind === "missing") && " Uten kilde kan vi ikke endre arkivet, men vi tar gjerne imot tipset likevel."}
              </p>
            </div>

            {isPerson ? (
              <p className="small muted form-help">
                Ikke send private kontaktopplysninger eller sensitive personopplysninger.
                Hold innspillet til personens rolle, arbeid eller historie i AaFK.
              </p>
            ) : null}

            <div className="form-group">
              <label htmlFor={`${ids}-name`}>Navn eller alias (valgfritt)</label>
              <input
                id={`${ids}-name`}
                type="text"
                autoComplete="name"
                value={contributor}
                onChange={(e) => setContributor(e.target.value)}
                disabled={status === "loading"}
                maxLength={100}
              />
            </div>

            {/* Kildeoppføringen for bidrag sier at innsenderen har godtatt at teksten
                publiseres. Skjemaet sa det aldri, så det står her, der valget tas. */}
            <p className="small muted form-help">
              {kind === "memory" ? (
                <>
                  Blir minnet tatt inn i arkivet, vises teksten og navnet du oppgir her på
                  siden, under <a href="https://github.com/mlervaag/aafkstats/blob/main/DATA_LICENSE.md">CC BY 4.0</a>.
                  Uten navn står det «Anonym bidragsyter».
                </>
              ) : (
                "Det du skriver, blir kontrollert mot kildene før noe i arkivet endres. Blir opplysningen tatt inn, takker vi deg med navnet du oppgir, på siden og i «Nytt i arkivet». Uten navn nevnes ingen."
              )}
            </p>

            {/* `role="alert"` fordi meldingen dukker opp etter at brukeren har
                trykket send. Uten den er avslaget usynlig for en skjermleser, og
                skjemaet ser ut til å ikke ha gjort noenting. */}
            {status === "error" && (
              <div className="notice notice-error" role="alert">{errorMsg}</div>
            )}

            {github ? (
              <p className="small muted contribution-github">
                Har du GitHub-konto? <a href={github}>Bruk det fulle skjemaet der</a>.
              </p>
            ) : null}
            </div>

            <div className="form-actions">
              <button type="submit" className="action-button" disabled={status === "loading" || !text.trim()}>
                {status === "loading" ? "Sender …" : "Send inn"}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
