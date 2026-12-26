import type { Metadata } from "next";
import { MyMatches } from "@/components/my-matches/MyMatches";
import { pageMetadata } from "@/lib/metadata";

const DESCRIPTION = "Kryss av AaFK-kampene du har vært på, og se hvor mange seire, mål, baner og spillere du har sett. Lista ligger bare i din egen nettleser.";

export const metadata: Metadata = pageMetadata("Mine kamper", DESCRIPTION, "/mine-kamper", "website");

export default function MyMatchesPage() {
  return (
    <article>
      <header className="page-intro">
        <p className="eyebrow">Lagres bare i nettleseren din</p>
        <h1>Mine kamper</h1>
        <p className="lede">
          Kryss av kampene du har vært på, her eller på kampsiden. Da ser du hvor ofte du har sett AaFK vinne,
          hvilke spillere du har sett mest, og hvor mange baner du har vært innom.
        </p>
      </header>
      <noscript><p>Siden trenger JavaScript, fordi tallene regnes ut hos deg og ikke hos oss.</p></noscript>
      <MyMatches />
    </article>
  );
}
