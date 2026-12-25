import Link from "next/link";
import { keepScores } from "@/lib/score";
import { parseInline } from "@/lib/stories";

/**
 * Løpende tekst med lenkene inn i arkivet.
 *
 * Mellomrommet i tusentall («2 300») blir hardt, og resultatene holdes samlet, så
 * ingen av dem deles over to linjer på mobil. Teksten endres etter at lenkene er
 * lest ut, så adressene står urørt.
 */
export function Inline({ text }: { text: string }) {
  return <>{parseInline(text.trim().replace(/(\d) (\d{3})(?!\d)/g, "$1\u00a0$2")).map((part, i) => part.href
    ? <Link key={i} href={part.href}>{keepScores(part.text)}</Link>
    : <span key={i}>{keepScores(part.text)}</span>)}</>;
}
