import Link from "next/link";
import styles from "./ArchiveTabs.module.css";

/**
 * Fanene mellom de fire sidene som ber om hjelp.
 *
 * Etterlyst, kontrollsakene og mangellista sto som tre egne lenker i menyen, ved
 * siden av «Bidra», og leseren måtte åpne dem for å finne ut hva som skilte dem.
 * Nå er «Bidra» veien inn, og de tre andre ligger her.
 */
const TABS = [
  { href: "/bidra", label: "Bidra" },
  { href: "/etterlyst", label: "Etterlyst" },
  { href: "/mangler", label: "Avissaker" },
  { href: "/mangler/oversikt", label: "Alle hull" },
] as const;

export function HelpTabs({ current }: { current: typeof TABS[number]["href"] }) {
  return (
    <nav className={styles.tabs} aria-label="Hjelp arkivet">
      {TABS.map((tab) => (
        tab.href === current
          ? <span key={tab.href} aria-current="page">{tab.label}</span>
          : <Link key={tab.href} href={tab.href}>{tab.label}</Link>
      ))}
    </nav>
  );
}
