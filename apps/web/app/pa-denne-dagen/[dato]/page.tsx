import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { OnThisDay } from "@/components/OnThisDay";
import { ShareButton } from "@/components/ShareButton";
import { formatDayMonth } from "@/lib/date";
import { allMonthDays, dayPath } from "@/lib/day-path";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { dayDescription, loadDay } from "@/lib/og/day";
import { pageMetadata } from "@/lib/metadata";

/**
 * «På denne dagen» for en bestemt dato, på egen adresse.
 *
 * Forsiden viser dagens dato og bytter ved midnatt. Deler noen den, får
 * mottakeren en annen dag enn den som ble delt. Her står datoen i adressen, og
 * delingsbildet viser kampene fra akkurat den dagen.
 */

// Datoen i år avgjør hvilke kamper som er spilt. Samme takt som forsiden.
export const revalidate = 3600;

type Props = { params: Promise<{ dato: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { dato } = await params;
  const data = loadDay(dato);
  if (!data) return { title: "Fant ikke siden" };
  return pageMetadata(`På denne dagen: ${formatDayMonth(data.iso)}`, dayDescription(data.day, data.iso), dayPath(data.monthDay));
}

export default async function DayPage({ params }: Props) {
  const { dato } = await params;
  const data = loadDay(dato);
  if (!data) notFound();
  const { monthDay, iso, day } = data;
  const all = allMonthDays();
  const index = all.indexOf(monthDay);
  const previous = all[(index - 1 + all.length) % all.length]!;
  const next = all[(index + 1) % all.length]!;
  const label = formatDayMonth(iso);

  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: `På denne dagen: ${label}`, path: dayPath(monthDay) }])} />
      <header className="page-intro compact">
        <p className="eyebrow">På denne dagen</p>
        <h1>{label}</h1>
        {/* Uten kamper har ikke avsnittet under noe å vise, og setningen står her. */}
        {!day ? <p className="lede">{dayDescription(day, iso)}</p> : null}
        <ShareButton path={dayPath(monthDay)} title={`På denne dagen: ${label}`} text={dayDescription(day, iso)} />
      </header>
      {day ? <OnThisDay day={day} today={iso} showHeading={false} /> : null}
      <nav className="content-section" aria-label="Andre datoer">
        <a href={dayPath(previous)}>← {formatDayMonth(`2000-${previous}`)}</a>
        {" · "}
        <a href={dayPath(next)}>{formatDayMonth(`2000-${next}`)} →</a>
      </nav>
    </>
  );
}

export function generateStaticParams(): { dato: string }[] {
  // Datoene bygges ved første besøk og mellomlagres; 366 sider ved hver
  // utrulling er arbeid ingen har bedt om.
  return [];
}
