import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { loadSeason } from "../lib/archive.js";
import { getNewspaperArticles } from "../lib/newspaper-articles.js";

const previousDbPath = process.env.AAFK_DB_PATH;
let databaseDir: string;

beforeAll(async () => {
  databaseDir = mkdtempSync(join(tmpdir(), "aafk-newspaper-articles-"));
  const dbPath = join(databaseDir, "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
  process.env.AAFK_DB_PATH = dbPath;
}, 60_000);

afterAll(() => {
  if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
  else process.env.AAFK_DB_PATH = previousDbPath;
  rmSync(databaseDir, { recursive: true, force: true });
});

describe("Avisartikler i webarkivet", () => {
  it("lister alle kampkoblede artikler med kamp og faksimile", () => {
    const articles = getNewspaperArticles();
    // Seks kamper fikk referatet i Tidens Krav da de ble flyttet til datoen avisa gir. Herd-kampen
    // i 1965 mistet samtidig et OCR-treff i Sunnmørsposten som gjaldt en annen kamp. Femten
    // seriekamper fra sesongene 1948–49 til 1950–51 kom til med referatet i Tidens Krav,
    // fjorten fra 3. divisjon 1977 og 1978 og fem fra 1980 og 1981. Sunnmørsposten ga elleve cupkamper
    // og fire privatkamper fra 1960, de 21 manglende seriekampene fra 3. divisjon 1980 og de 18
    // fra 1981, de 22 seriekampene fra 3. divisjon 1984 og de 22 fra 2. divisjon 1988. Tre kamper der
    // Sunnmørsposten ikke har boksen, er lest i Bergens Arbeiderblad, Tidens Krav og Hamar
    // Arbeiderblad. Lesingen av 1991 lenket ni
    // referater som manglet, fire av dem til kamper som ikke hadde noe referat fra før.
    // Faksimilen av Sunnmørsposten ga referatet til de 22 seriekampene fra 1994, og åtte
    // referater fra 1995, seks av dem til kamper som ikke hadde noen artikkel fra før.
    // Faksimilen av Sunnmørsposten 1996 ga elleve referater til, tre av dem til kamper som
    // ikke hadde noen artikkel fra før.
    // Faksimilen av Sunnmørsposten 1997 ga tretten referater til, og åtte av kampene hadde
    // ingen artikkel fra før. 1998 ga tolv til, og sju av kampene hadde ingen artikkel fra før.
    // Namsos–AaFK 1986 fikk referatet da kampen ble flyttet fra
    // 24. mai til 13. august, der Sunnmørsposten har boksen, og referatet i Namdal Arbeiderblad
    // samme dag. Fem seriekamper fra 1961 kom til med referatet i Sunnmørsposten, og
    // Hødd-kampen også med referatet i Tidens Krav. Lesingen av 1992 lenket tolv referater
    // som manglet, fire av dem til kamper som ikke hadde noe referat fra før. Faksimilen av
    // Sunnmørsposten 1955 ga fem kamper med referat, og tre OCR-kamper med referat fra de samme
    // sidene ble fjernet. De to seriekampene fra høsten 1956 kom til med referatet i
    // Sunnmørsposten, og Hødd-kampen også med referatet i Tidens Krav. Lesingen av 1993
    // lenket tretten referater som manglet, sju av dem til kamper som ikke hadde noe referat
    // fra før. De fem seriekampene fra 1957 kom til med referatet i Sunnmørsposten, og de sju
    // fra 1958, de åtte fra 1963 og de seks fra 1964 på samme måte. De sju privatkampene og to
    // NM-kampene fra 1964 kom til med referatet, og VRF–AaFK 19.4.1964, som ikke ble spilt,
    // ble slettet med sin artikkel. Lesingen av Tidens Krav 1965–1967 og
    // 1972–1979 lenket 32 referater som manglet, tretten av dem til kamper som ikke hadde noe
    // referat fra før. Faksimilen av Sunnmørsposten 1999 ga atten referater til, og tretten av
    // kampene hadde ingen artikkel fra før. De 49 seriekampene fra 2. divisjon 1968–1971 kom til
    // med referatet i Sunnmørsposten og 44 referater i åpne aviser: 30 i Arbeiderbladet, tre i
    // Tidens Krav, fire i Oppland Arbeiderblad og sju i fem andre aviser.
    // De åpne avisene 1917–1947 ga 36 nye artikler, der 19 kamper manglet en artikkel.
    // Fire NM-kamper fra 1930–1931 kom til med hvert sitt kampreferat.
    // Tre privatkamper fra juli 1964 kom til med hvert sitt kampreferat. AaFK–Stabæk og
    // AaFK–Skeid 1971 kom til med referatene i Arbeiderbladet, og Stabæk-kampen også med
    // referatet i Asker og Bærums Budstikke. Fire turneringskamper fra 1964 kom til med to
    // referater hver: Sunnmørsposten og Romsdals Budstikke eller Sunnmøre Arbeideravis.
    // Laguttakene fra 1994 ga 25 faktabokser i kamper som alt hadde referat, fordi
    // Sunnmørsposten ikke trykte lagene det året: tolv i Adresseavisen og tretten i lokalavisene.
    // Sunnmørsposten 1936–1947, lest med innlogget tilgang, lenket 17 referater til, og
    // Torp-kampen i 1936 fikk sin første artikkel.
    // Fire kamper fra 1963 kom til med ti referater: Sunnmørsposten og Sunnmøre Arbeideravis
    // til alle fire, og Tidens Krav til de to mot Clausenengen. Sju privatkamper til fra 1963
    // kom til med referatet i Sunnmørsposten. Åtte kamper fra 1962 kom til med referatet i
    // Sunnmørsposten; den niende, mot Mjøndalen, har ikke referat. Fem til fra 1962, fire i
    // Sommercupen og privatkampen mot Herd i august, kom til med referatet i Sunnmørsposten.
    // De 34 seriekampene fra 2. divisjon 1972–1976 og den første kvalifiseringskampen i 1976
    // kom til med referatet i Sunnmørsposten og 16 referater i åpne aviser: fem i Tidens Krav,
    // tre i Romsdalsposten, tre i Nationen, to i Arbeiderbladet og ett hver i Haugesunds Avis,
    // Varden og Sarpen. Motstandernes aviser 2000–2004 ga 61 referater til 59 kamper, der bare
    // Åsane–AaFK 2002 manglet artikkel fra før. Sju privat- og turneringskamper fra 1961 kom til med
    // referatet i Sunnmørsposten, og Rollon-kampen også med referatet i Sunnmøre Arbeideravis. Fire
    // til fra juni og juli 1961 kom til med referatet i Sunnmørsposten, og to fra oktober 1961.
    // Sunnmørsposten 1948–1954, lest med innlogget tilgang, lenket 44 referater til, og fem kamper
    // fikk sin første artikkel. De tre kampene fra kretsens vårcup i april 1958 kom til med
    // referatet i Sunnmørsposten, og så de tre kampene i Herds sommercup i juli 1958. De 26
    // seriekampene fra 1952–1954 og 1965–1966 som Sunnmørsposten daterer, kom til med referatet der,
    // og tre av dem også med referatet i Sunnmøre Arbeideravis. Tre privatkamper fra 1958 kom til
    // med referatet i Sunnmørsposten, og fem seriekamper fra 1948–49 og 1949–50 med referatet der.
    // Det samme gjorde fem cup- og privatkamper fra 1957 og NM-kampen mot Molde i 1958, og åtte
    // kamper fra 1955 og privatkampen mot Aksla i april 1957, og så åtte kamper fra 1956 og
    // privatkampen mot Stranda i juni 1957. Fem seriekamper fra 1950–51 kom til med referatet i
    // Sunnmørsposten, og så privatkampene mot Aksla i 1959 og 1960 og mot Langevåg i august 1963.
    // Sunnmørsposten 1965–1966 lenket 18 referater til kampene som sto i arkivet fra før, og
    // cupkampen mot Vålerenga i 1965 fikk sin første artikkel. Sunnmørsposten 1967 lenket 15
    // referater til seriekampene det året, og kampene mot Langevåg i mai og begge mot VRF fikk sin
    // og Mjølner i 1971 fikk sin første artikkel. Tolv seriekamper fra 1977–1979 kom til med
    // referatet i Sunnmørsposten, og det samme gjorde privatkampen mot Eid i oktober 1964.
    // Sunnmørsposten 1972 lenket ni referater til seriekamper som hadde en artikkel fra før.
    // Sunnmørsposten 1973 lenket åtte, og bortetapet mot Skarbøvik fikk sin første artikkel.
    // Treningskampen mot Aksla i april 1964 kom til med referatet i Sunnmørsposten, Molde–AaFK i
    // mai 1951 med referatene i Sunnmørsposten og Romsdals Budstikke, og Rollon–AaFK i mai 1950
    // med referatet i Sunnmørsposten.
    // Sunnmørsposten 1974 lenket elleve referater til seriekamper som hadde en artikkel fra før.
    // Sunnmørsposten 1975 lenket ni, og hjemmekampen mot Lyn og bortekampen mot Vard fikk sin første.
    // NM-kampen mot Rollon i mai 1958 kom til med referatene i Sunnmørsposten og Sunnmøre
    // Arbeideravis, og privatkampen mot Eid i juni 1961 med referatet i Fjordabladet.
    // Sommercup-kampen mot Langevåg i juli 1956 kom til med referatene i de to samme avisene.
    // Det samme gjorde treningskampen mot Rollon i april 1956 og seriekampen borte mot Volda i
    // september 1958.
    // Finalen i Sykkylvens jubileumsturnering i juli 1956 kom til med referatene i Sunnmørsposten
    // og Sykkylvsbladet, og semifinalen dagen før fikk referatet i Sykkylvsbladet.
    // De to kampene i Voldas jubileumsturnering i juli 1956 og Sunnmørscupkampen mot Valder i
    // april 1961 kom til med referatene i Sunnmørsposten og Sunnmøre Arbeideravis.
    // Sunnmørsposten 1976 lenket åtte, og fem kamper fikk sin første: Larvik Turn, Stavanger,
    // Fram og Os hjemme og Varegg borte. Sunnmørsposten 1982 lenket tre til, mot Varegg og KFK.
    // NM-kampen borte mot Hødd i juni 1956 kom til med referatene i Sunnmørsposten og Vikebladet,
    // og seriekampen på Høddvoll i mai 1958 fikk referatet i Sunnmøre Arbeideravis.
    // Privatkampene mot Spjelkavik og Skarbøvik i juni 1958 kom til med referatene i Sunnmørsposten.
    // Haugesunds Avis lenket to (Kopervik 1982 og Vard 1986), Rogalands Avis og Driva én hver.
    // Sesongpremieren mot Molde i april 1958 kom til med referatene i Sunnmørsposten og Sunnmøre
    // Arbeideravis. Det samme gjorde privatkampene mot Spjelkavik i august og Rollon i juni 1957,
    // og mot Rollon i april og Aksla i mai samme år, og de to cupkampene mot Guard.
    // Privatkampen i Volda i juli 1958 kom til med referatene i Sunnmørsposten, Sunnmøre
    // Arbeideravis og Møre. Seriekampene mot Skarbøvik i mai og Framtid i oktober 1960 fikk tre
    // referater til i Sunnmørsposten og Sunnmøre Arbeideravis, men hadde artikler fra før.
    // Privatkampen mot Valder i august 1963 og de to mot Langevåg sommeren 1964 kom til med
    // referatene i Sunnmørsposten, den siste også i Sunnmøre Arbeideravis. Privatkampen på Høddvoll
    // i juli 1955 kom til med referatene i Sunnmørsposten og Vikebladet, og juniorkampen dagen etter,
    // som hadde ett referat, er slettet.
    // VG lenket to referater til kamper som hadde en artikkel fra før (Ørn-Horten–AaFK 2001 og
    // AaFK–Hødd 2002). Sju seriekamper fra 1977 og 1978 og cupkampen mot Bergsøy i 1977 kom til
    // med referatene i Sunnmørsposten. De seksten NM-kampene fra 1978 og 1985–1989 kom til med
    // faktaboksene i Sunnmørsposten.
    // Sunnmørsposten lenket tolv faktabokser til NM-kamper 2012–2018 (sunnmorsposten-nm-2012-2018.yaml),
    // og ni faktabokser og spillerbørser til kamper 2010–2011 (sunnmorsposten-2010-2011.yaml).
    // Ni referater til i Sunnmørsposten 1977–1979 ga målscorere; to av dem, NM-kampen mot Rollon
    // 1977 og Mo–AaFK 1979, var de første artiklene til kampen.
    expect(articles).toHaveLength(2093);
    expect(new Set(articles.map((article) => article.matchId)).size).toBe(1603);
    // Tidens Krav er motstanderens avis: referatet fra Aalesund–Molde 25. september 1955 står der,
    // fjorten seriekamper fra 1959 og 1960 som avisa gir spilledagen for, og de tretten kampene
    // mot klubbene på Nordmøre 1982–1999 som har faktaboks. De fire andre
    // er også motstanderens aviser, med atten faktabokser fra kampene mot Bodø-klubbene,
    // Fredrikstad og Moss 1976–1997. Bergens Arbeiderblad, Hamar Arbeiderblad og Namdal Arbeiderblad
    // har én boks hver, fra AaFK–Varegg 1982, AaFK–Ham-Kam 1990 og Namsos–AaFK 1986. De sju
    // siste har referater fra seriekampene 1968–1971, der Sunnmørsposten mangler dagen eller
    // minuttene, eller der referatet viser et avvik. Romsdals Budstikke og Sunnmøre Arbeideravis
    // har egne referater fra turneringskampene i 1964, der Sunnmørsposten ikke nevner målscorerne.
    // Adresseavisen og lokalavisene på de to linjene etter Romsdals Budstikke har laguttakene fra
    // 1994 og 2000–2004. Haugesunds Avis, Varden og Sarpen har også referater fra 1975 og 1976,
    // der Sunnmørsposten mangler dagen eller lar to spillere dele et mål. Fjordabladet er Eids
    // lokalavis og har referatet fra privatkampen Eid–ÅFK i juni 1961. Sykkylvsbladet har
    // referatene fra jubileumsturneringen i Sykkylven i juli 1956. Haugesunds Avis og Rogalands Avis
    // har faktaboksene fra Kopervik-kampene 1982 og Vard–AaFK 1986, som gir tilskuere og bane der
    // Sunnmørsposten mangler dem, og Driva har banen i Sunndal–AaFK 1982. VG har AaFKs lag i
    // Ørn-Horten–AaFK 2001 og AaFK–Hødd 2002.
    const publishers = [
      "Søndmørsposten", "Sunnmørsposten", "Tidens Krav", "Nordlandsposten", "Fredriksstad Blad", "Moss Dagblad", "Moss Avis",
      "Bergens Arbeiderblad", "Hamar Arbeiderblad", "Namdal Arbeiderblad",
      "Arbeiderbladet", "Oppland Arbeiderblad", "Indre Akershus Blad", "Asker og Bærums Budstikke", "Drammens Tidende",
      "Glåmdalen", "Nationen", "Romsdalsposten", "Romsdals Budstikke", "Sunnmøre Arbeideravis",
      "Adresseavisen", "Avisa Trondheim", "Aura Avis", "Driva", "Firda", "Møre", "Møre-Nytt", "Trønderbladet",
      "Vikebladet Vestposten", "Sør-Trøndelag", "Sunnmøringen", "Fjordenes Tidende", "Bergensavisen",
      "Haugesunds Avis", "Aftenposten", "Romerikes Blad", "Ringerikes Blad", "Sandefjords Blad",
      "Tønsbergs Blad", "Lindesnes", "Fædrelandsvennen",
      "Varden", "Sarpen", "Fjordabladet", "Sykkylvsbladet", "Vikebladet", "Rogalands Avis", "VG",
    ];
    expect(articles.every((article) => publishers.includes(article.publisher))).toBe(true);
    expect(articles.every((article) => article.url?.startsWith("https://www.nb.no/"))).toBe(true);
  });

  /**
   * Avisarkivet plukket ut rapporter der utgiveren het «Sunnmørsposten». Fram til
   * 1920-tallet het avisa Søndmørsposten, så de ni eldste faksimilene i arkivet
   * lå i dataene uten å vises noe sted. Kriteriet er nå lenken til
   * Nasjonalbiblioteket, som også holder databaseoppslag ute.
   */
  it("tar med faksimiler under avisas gamle navn, men ikke databaseoppslag", () => {
    const articles = getNewspaperArticles();
    const gamle = articles.filter((article) => article.publisher === "Søndmørsposten");
    expect(gamle).toHaveLength(20);
    expect(gamle.map((article) => article.matchId)).toContain("1915-06-06-aalesunds-fk-rollon");
    expect(articles.some((article) => article.publisher === "NIFS")).toBe(false);
  });

  it("merker kampene i sesonglista med antall artikler", () => {
    const season = loadSeason(1951)!;
    const aksla = season.matches.find((match) => match.matchId === "1951-04-15-aalesunds-fk-aksla");
    const fremad = season.matches.find((match) => match.matchId === "1951-07-13-aalesunds-fk-fremad");
    expect(aksla?.newspaperArticleCount).toBe(1);
    expect(fremad?.newspaperArticleCount).toBe(1);
    // Etter lesingen av Sunnmørsposten 1948–1954 har hver kamp i 1951 en artikkel. Kampene
    // uten artikkel hentes fra en sesong etter 2009, der avisene ikke er lest.
    expect(loadSeason(2015)!.matches.some((match) => match.newspaperArticleCount === 0)).toBe(true);
  });
});
