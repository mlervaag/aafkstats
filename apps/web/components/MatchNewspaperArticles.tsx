import { formatDate } from "@/lib/date";
import { isOnlineArticle, type NewspaperReport } from "@/lib/newspaper-articles";
import { trackOnward } from "@/lib/analytics-attrs";
import styles from "./MatchNewspaperArticles.module.css";

/**
 * Overskriften navnga Sunnmørsposten. Faksimilene fra før 1927 står under det
 * gamle navnet Søndmørsposten, og arkivet skal få flere aviser — så navnet
 * hentes fra kampen, og faller tilbake på det generelle når de er flere.
 */
function heading(articles: NewspaperReport[]): string {
  const publishers = [...new Set(articles.map((article) => article.publisher))];
  const where = publishers.length === 1 ? ` i ${publishers[0]}` : "";
  return articles.length === 1 ? `Les om kampen${where}` : `Artikler om kampen${where}`;
}

/**
 * Hvor lenkene fører. Saker på nett kan ligge bak betalingsmur, og det skal
 * leseren vite før klikket.
 */
function whereItOpens(articles: NewspaperReport[]): string {
  const online = articles.filter((article) => isOnlineArticle(article.url)).length;
  // Sto som «etter kildekontroll», mens kildeteksten lenger ned for de fleste
  // kampene sier at faksimilen ikke er kontrollert.
  if (online === 0) return "Faksimilen åpnes hos Nasjonalbiblioteket. Avissiden er koblet til kampen på dato og lagnavn.";
  if (online === articles.length) return `${online === 1 ? "Saken" : "Sakene"} åpnes på smp.no og kan kreve abonnement.`;
  return "Faksimilene åpnes hos Nasjonalbiblioteket. Saker på smp.no kan kreve abonnement.";
}

export function MatchNewspaperArticles({ articles }: { articles: NewspaperReport[] }) {
  if (articles.length === 0) return null;

  return (
    <section className={styles.section} id="avisartikler" aria-labelledby="avisartikler-tittel">
      <div className={styles.intro}>
        <p>{articles.every((article) => isOnlineArticle(article.url)) ? "Fra avisa" : "Fra avisarkivet"}</p>
        <h2 id="avisartikler-tittel">{heading(articles)}</h2>
        <span>{whereItOpens(articles)}</span>
      </div>
      <ol className={styles.list}>
        {articles.map((article, index) => (
          <li key={`${article.url ?? article.title ?? article.date ?? "artikkel"}-${index}`}>
            <div>
              <span className={styles.meta}>
                {article.publisher}{article.date ? ` · ${formatDate(article.date)}` : ""}
              </span>
              <strong>{article.title ?? "Avisartikkel om kampen"}</strong>
            </div>
            {article.url ? (
              <a
                href={article.url}
                target="_blank"
                // Avisa skal kunne se i sin egen statistikk at leseren kom herfra.
                rel={isOnlineArticle(article.url) ? "noopener" : "noreferrer"}
                {...(isOnlineArticle(article.url) ? trackOnward("newspaper-online") : trackOnward("newspaper"))}
              >
                {isOnlineArticle(article.url) ? "Les på smp.no" : "Åpne faksimilen"} <span aria-hidden="true">↗</span>
              </a>
            ) : (
              <span className={styles.unavailable}>Ingen direktelenke</span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
