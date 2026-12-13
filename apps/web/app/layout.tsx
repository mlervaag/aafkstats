import type { Metadata, Viewport } from "next";
import { Analytics } from "@/components/Analytics";
import { JsonLd } from "@/components/JsonLd";
import { GlobalSearch } from "@/components/GlobalSearch";
import { JugendMark, JugendRule } from "@/components/Jugend";
import { organizationJsonLd, websiteJsonLd } from "@/lib/jsonld";
import { CONTACT_EMAIL, SITE_NAME, SITE_ORIGIN } from "@/lib/site";
import { MobileMenu, PrimaryNavigation } from "@/components/SiteNavigation";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: "Et uoffisielt, søkbart arkiv over Aalesunds Fotballklubbs kamper, personer, organisasjon og historiske kilder.",
  applicationName: SITE_NAME,
  // Ingen `alternates.canonical` her. Sider som ikke setter sin egen, arver den
  // fra rotoppsettet, og en kanonisk «/» på hver side ville sagt til søkemotoren
  // at hele arkivet er duplikater av forsiden. Kanonisk adresse settes per side.
  openGraph: {
    title: SITE_NAME,
    // Kolon og ikke tankestrek: språkvasken i #99 gikk gjennom hele nettstedet.
    description: "AaFKs kamper, personer og organisasjon: søkbart, kildeført og åpent.",
    type: "website",
    locale: "nb_NO",
    siteName: SITE_NAME,
    url: "/",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f2e9" },
    { media: "(prefers-color-scheme: dark)", color: "#14120f" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nb">
      <body>
        {/* Nettstedet og prosjektet bak, én gang, på hver side. Sidespesifikke
            strukturerte data legges på av sidene selv. */}
        <JsonLd data={[websiteJsonLd(), organizationJsonLd()]} />
        <a className="skip-link" href="#innhold">Hopp til innhold</a>
        <div className="prototype-bar">Uoffisielt og åpent supporterarkiv</div>
        <header className="masthead">
          <div className="masthead-inner">
            <a className="wordmark" href="/">AaFK<span>-arkivet</span></a>
            <div className="masthead-actions">
              <PrimaryNavigation />
              <GlobalSearch />
              <MobileMenu />
            </div>
          </div>
        </header>
        <main id="innhold" className="wrap">{children}</main>
        {/* Skillet mot bunnteksten. Ornamentet står her i stedet for en strek,
            og er det eneste stedet på siden jugendstilen får plass i full form. */}
        <JugendRule />
        <footer>
          <div className="wrap footer-grid">
            <div><a className="wordmark footer-wordmark" href="/"><JugendMark />AaFK<span>-arkivet</span></a><p>Et uoffisielt, åpent prosjekt uten tilknytning til Aalesunds Fotballklubb eller datakildene.</p></div>
            <div><strong>Arkivet</strong><a href="/sesonger">Sesonger</a><a href="/spillere">Spillere</a><a href="/motstandere">Motstandere</a><a href="/rekorder">Rekorder</a>
              <a href="/klubben">Klubben</a><a href="/historie">Historie</a><a href="/historier">Historier</a><a href="/personer">Personer</a><a href="/trenere">Trenere</a><a href="/organisasjon">Organisasjon</a><a href="/hjemmebaner">Hjemmebaner</a><a href="/kilder">Kilder</a><a href="/data">Datasettet</a><a href="/utviklere">For utviklere</a></div>
            <div><strong>Prosjektet</strong><a href="/nytt">Nytt i arkivet</a><a href="/etterlyst">Etterlyst</a><a href="/mangler">Kontroller en sak</a><a href="/mangler/oversikt">Hva mangler?</a><a href="/om">Om arkivet</a><a href="/bidra">Bidra</a><a href={`mailto:${CONTACT_EMAIL}`}>Kontakt oss</a><a href="https://github.com/mlervaag/aafkstats">GitHub</a></div>
          </div>
          <div className="wrap footer-legal">Kode under MIT. Egne tekster under CC BY 4.0. Tredjepartskilder har egne vilkår.</div>
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
