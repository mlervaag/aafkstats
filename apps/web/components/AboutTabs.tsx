import Link from "next/link";
import styles from "./ArchiveTabs.module.css";

/**
 * Fanene mellom sidene om selve arkivet: hva det er, dataene bak og grensesnittene.
 *
 * Datasettet og siden for utviklere sto i menyen og bunnteksten på hver side, og
 * hadde 5 og 2 besøk på en måned. Den som skal bruke dem, finner dem her.
 */
const TABS = [
  { href: "/om", label: "Om arkivet" },
  { href: "/data", label: "Datasettet" },
  { href: "/utviklere", label: "For utviklere" },
] as const;

export function AboutTabs({ current }: { current: typeof TABS[number]["href"] }) {
  return (
    <nav className={`${styles.tabs} ${styles.three}`} aria-label="Om arkivet">
      {TABS.map((tab) => (
        tab.href === current
          ? <span key={tab.href} aria-current="page">{tab.label}</span>
          : <Link key={tab.href} href={tab.href}>{tab.label}</Link>
      ))}
    </nav>
  );
}
