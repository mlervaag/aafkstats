import type { ReactNode } from "react";
import { trackDetails } from "@/lib/analytics-attrs";

/**
 * Uenighet mellom kilder, sammenfoldet til én linje.
 *
 * Arkivet viser alltid at kildene er uenige, men det er en opplysning om kildene
 * og ikke det leseren kom for. Derfor står den som en liten linje som kan åpnes,
 * likt på kampsider, personsider og sesongsider, og ikke som en egen seksjon med
 * overskrift og ramme som tar oppmerksomheten fra kampen eller personen.
 */
export function SourceDisagreement({ summary, id, children }: {
  /** Hva uenigheten gjelder, i én setning. Står synlig når linja er lukket. */
  summary: ReactNode;
  /** Anker, for lenker som peker hit. */
  id?: string;
  children: ReactNode;
}) {
  return (
    <details className="source-disagreement" id={id} {...trackDetails("source-disagreement")}>
      <summary>{summary}</summary>
      <div className="source-disagreement-body">{children}</div>
    </details>
  );
}
