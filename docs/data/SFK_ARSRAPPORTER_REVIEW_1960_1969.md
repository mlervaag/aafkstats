# Visuell kontroll av SFK-årsrapportene 1960–1969

Denne loggen dokumenterer normaliseringen av AaFKs A-lag fra Sunnmøre Fotballkrets'
årsrapporter 1960–1969. Original PDF-side er kontrollert visuelt og er primærkilde.
OCR er bare brukt som arbeidsindeks. RSSSF er brukt som uavhengig kontrollkilde.

Den stabile kontrollidentiteten er `sourceId + page`. «Kandidat» er en av de 70
maskinelt foreslåtte sidene fra kandidatindeksen. «Weak-only» er en relevant side
som kandidatmotoren ikke tok med fordi siden bare brukte et svakt AaFK-alias,
typisk «Aalesund» eller «Aafk» i løpende tekst/tabell.

Kun senior-A-laget er normalisert her. Reserve, junior, guttelag, smågutt,
kretslag, dommere, tillitsvalgte og øvrige personfunn er eksplisitt utsatt til
egne, senere løp.

## Resultat

- 70 av 70 kandidatsider er visuelt kontrollert (totalt 72 kontrollpunkter på kandidatsidene).
- 11 relevante weak-only-/manuelt oppdagede sider er kontrollert i tillegg.
- Ni nye/oppdaterte hovedseriesesonger (1960–1965, 1967–1969) og ni komplette sluttabeller er normalisert.
- 1966 (golden case) er verifisert mot originalrapporten uten duplisering.
- 39 nye seniorresultater (kildepåstander) registrert i `data/source-results/`, hvorav 13 er koblet til kanoniske kamper og 26 gjenstår uten kampkobling.
- 13 kanoniske kamper (NM, kvalifisering og opprykk, inkludert returoppgjøret mot Gjøvik-Lyn 04.11.1962) er dokumentert og beriket med SFK-proveniens.
- Ingen usikker kampdato er konstruert eller antatt; eksakte SFK-datoer er registrert strukturert der kilden oppgir dem.

## Kontrollpunkter

| År | Source ID | Side | Treff | Signal | Status | Handling | Notat |
|---:|---|---:|---|---|---|---|---|
| 1960 | sunnmore-fotballkrets-arsrapport-1960 | 4 | weak-only | administrasjon, personer | reviewed | person_candidate | Årsberetning, kretssamlinger og instruksjon; utsatt. |
| 1960 | sunnmore-fotballkrets-arsrapport-1960 | 5 | kandidat | serie, sluttabell | reviewed | standing | Full Landsdelsserietabell 1959/60; AaFK nr. 3. |
| 1960 | sunnmore-fotballkrets-arsrapport-1960 | 5 | kandidat | NM | reviewed | source_result | 1. runde NM: Herd–AaFK 3–2 e.o. uten sikker dato; junior-NM utsatt. |
| 1960 | sunnmore-fotballkrets-arsrapport-1960 | 6 | weak-only | serie | reviewed | no_action | 3. og 4. divisjon 1959/60 samt høstterminer; ingen AaFK A-lagsdata. |
| 1960 | sunnmore-fotballkrets-arsrapport-1960 | 7 | kandidat | serie, reserve, junior | reviewed | non_senior | Reservelagsserien (AaFK nr. 2) og Juniorserien (AaFK nr. 2); utsatt. |
| 1960 | sunnmore-fotballkrets-arsrapport-1960 | 8 | weak-only | ungdom | reviewed | non_senior | Gutte-, smågutte- og lilleputtserien; utsatt. |
| 1960 | sunnmore-fotballkrets-arsrapport-1960 | 10 | kandidat | sunnmørscup | reviewed | source_result | Seks kamper i Sunnmørscupen 1960 (AaFK vinner); kretslag og By/Bygd utsatt. |
| 1960 | sunnmore-fotballkrets-arsrapport-1960 | 11 | kandidat | junior, personer | reviewed | person_candidate | Juniorkretslaget og legeundersøkelsen; utsatt. |
| 1960 | sunnmore-fotballkrets-arsrapport-1960 | 13 | kandidat | protester, administrasjon | reviewed | non_senior | Protestsak Vigra/Hareid; ingen AaFK-fakta. |
| 1960 | sunnmore-fotballkrets-arsrapport-1960 | 14 | kandidat | administrasjon, personer | reviewed | person_candidate | Medlemsstatistikk og styreoppsummering; utsatt. |
| 1960 | sunnmore-fotballkrets-arsrapport-1960 | 16 | kandidat | dommere, verv | reviewed | person_candidate | Dommerberetning og dommeroppnevnelser; utsatt. |
| 1960 | sunnmore-fotballkrets-arsrapport-1960 | 17 | weak-only | dommere, verv | reviewed | person_candidate | Kretsdommere og aspiranter; utsatt. |
| 1960 | sunnmore-fotballkrets-arsrapport-1960 | 18 | kandidat | regnskap | reviewed | non_senior | Balanse- og driftsregnskap; ingen A-lagsfakta. |
| 1961 | sunnmore-fotballkrets-arsrapport-1961 | 3 | kandidat | administrasjon, personer, verv | reviewed | person_candidate | Valg av tillitsmenn og styremedlemmer; utsatt. |
| 1961 | sunnmore-fotballkrets-arsrapport-1961 | 4 | kandidat | komiteer, representasjon | reviewed | person_candidate | Komite for yngre serier og representasjon; utsatt. |
| 1961 | sunnmore-fotballkrets-arsrapport-1961 | 5 | weak-only | personer | reviewed | person_candidate | Landslagstrener Wilhelm Kment og kurs; utsatt. |
| 1961 | sunnmore-fotballkrets-arsrapport-1961 | 6 | kandidat | serie, sluttabell | reviewed | standing | Full Landsdelsserietabell 1960/61; AaFK nr. 3. |
| 1961 | sunnmore-fotballkrets-arsrapport-1961 | 6 | kandidat | NM | reviewed | existing_match_enriched | Tre senior-NM-resultater lagret; eksisterende Rosenborg–AaFK beriket med proveniens. |
| 1961 | sunnmore-fotballkrets-arsrapport-1961 | 7 | weak-only | serie | reviewed | no_action | 3. og 4. divisjon høsten 1961; ingen A-lagstabell for AaFK. |
| 1961 | sunnmore-fotballkrets-arsrapport-1961 | 8 | weak-only | reserve | reviewed | non_senior | Reservelagsserien (AaFK nr. 3 i avd. B); utsatt. |
| 1961 | sunnmore-fotballkrets-arsrapport-1961 | 10 | weak-only | sunnmørscup | reviewed | source_result | Valder–AaFK 1–0 i Sunnmørscupen 1961 lagret; kretslag og By/Bygd utsatt. |
| 1961 | sunnmore-fotballkrets-arsrapport-1961 | 11 | kandidat | junior, personer | reviewed | person_candidate | Kandidatlaget 1962 og juniorsamlinger; utsatt. |
| 1961 | sunnmore-fotballkrets-arsrapport-1961 | 14 | kandidat | protester, administrasjon | reviewed | non_senior | Protestsaker (Bergsøy, Guard); ingen AaFK A-lagsfakta. |
| 1961 | sunnmore-fotballkrets-arsrapport-1961 | 15 | kandidat | dommere, verv | reviewed | person_candidate | Dommerkomiteens beretning og aktive dommere; utsatt. |
| 1961 | sunnmore-fotballkrets-arsrapport-1961 | 16 | kandidat | dommere, verv | reviewed | person_candidate | Kretsdommere og dommerjubileer; utsatt. |
| 1962 | sunnmore-fotballkrets-arsrapport-1962 | 3 | kandidat | administrasjon, personer, verv | reviewed | person_candidate | Kretsstyre og administrative verv; utsatt. |
| 1962 | sunnmore-fotballkrets-arsrapport-1962 | 5 | kandidat | personer, representasjon | reviewed | person_candidate | Trenere og representasjon; utsatt. |
| 1962 | sunnmore-fotballkrets-arsrapport-1962 | 6 | kandidat | NM | reviewed | source_result | 1. runde NM: AaFK–Måløy 2–1 uten sikker dato; By/Bygd og kretslag utsatt. |
| 1962 | sunnmore-fotballkrets-arsrapport-1962 | 7 | kandidat | NM | reviewed | existing_match_enriched | NM-kamper mot Freidig, Nidelv og Brann lagret; tre eksisterende kamper beriket. |
| 1962 | sunnmore-fotballkrets-arsrapport-1962 | 8 | kandidat | serie, sluttabell | reviewed | standing | Full Landsdelsserietabell 1961/62 (maratonserien); AaFK nr. 1 og landsdelsmester. |
| 1962 | sunnmore-fotballkrets-arsrapport-1962 | 10 | kandidat | kvalifisering, opprykk | reviewed | existing_match_enriched | Kvalifiseringskamper mot Kvik og Gjøvik-Lyn (begge kamper) lagret og beriket. |
| 1962 | sunnmore-fotballkrets-arsrapport-1962 | 12 | kandidat | dommere, verv | reviewed | person_candidate | Dommerkomite og autorisasjoner; utsatt. |
| 1963 | sunnmore-fotballkrets-arsrapport-1963 | 3 | kandidat | administrasjon, personer, verv | reviewed | person_candidate | Kretsting, styre og komiteer; utsatt. |
| 1963 | sunnmore-fotballkrets-arsrapport-1963 | 4 | kandidat | personer, kurs | reviewed | person_candidate | Trenerkurs og instruksjonsarbeid; utsatt. |
| 1963 | sunnmore-fotballkrets-arsrapport-1963 | 6 | kandidat | representasjon, personer | reviewed | person_candidate | Kretslag og By/Bygd; utsatt. |
| 1963 | sunnmore-fotballkrets-arsrapport-1963 | 7 | kandidat | NM | reviewed | source_result | To senior-NM-resultater lagret (Clausenengen 5–1, Hødd 2–5); juniorer utsatt. |
| 1963 | sunnmore-fotballkrets-arsrapport-1963 | 8 | weak-only | serie, sluttabell | reviewed | standing | Full tabell 2. divisjon avd. B 1963; AaFK nr. 7 og nedrykk til 3. divisjon. |
| 1963 | sunnmore-fotballkrets-arsrapport-1963 | 11 | kandidat | dommere, verv | reviewed | person_candidate | Dommerberetning og autorisasjoner; utsatt. |
| 1964 | sunnmore-fotballkrets-arsrapport-1964 | 3 | kandidat | administrasjon, verv | reviewed | non_senior | Kretsens tillitsmenn og komiteer; utsatt. |
| 1964 | sunnmore-fotballkrets-arsrapport-1964 | 4 | kandidat | kurs, personer | reviewed | person_candidate | Trenere og kursdeltakere; utsatt. |
| 1964 | sunnmore-fotballkrets-arsrapport-1964 | 6 | kandidat | NM, serie, sluttabell | reviewed | standing | Full 3. divisjon Møre-tabell (AaFK nr. 3) og to senior-NM-resultater lagret; junior-NM utsatt. |
| 1964 | sunnmore-fotballkrets-arsrapport-1964 | 7 | kandidat | serie, reserve, junior | reviewed | non_senior | Lavere divisjoner, reservelag og juniorserie; utsatt. |
| 1964 | sunnmore-fotballkrets-arsrapport-1964 | 9 | kandidat | representasjon, personer | reviewed | person_candidate | Kretslag og trenere; utsatt. |
| 1964 | sunnmore-fotballkrets-arsrapport-1964 | 11 | kandidat | personer, representasjon | reviewed | person_candidate | Spillere og representasjon; utsatt. |
| 1964 | sunnmore-fotballkrets-arsrapport-1964 | 13 | kandidat | administrasjon, jubileum | reviewed | person_candidate | Kretsens 50-årsjubileumsberetning og junior-NM-omtale; utsatt. |
| 1965 | sunnmore-fotballkrets-arsrapport-1965 | 3 | kandidat | administrasjon, verv | reviewed | non_senior | Kretsting og komiteer; utsatt. |
| 1965 | sunnmore-fotballkrets-arsrapport-1965 | 4 | kandidat | serie, sluttabell, NM | reviewed | standing | Full 3. divisjon Møre-tabell (AaFK nr. 3), to senior-NM lagret og to eksisterende beriket. |
| 1965 | sunnmore-fotballkrets-arsrapport-1965 | 5 | kandidat | serie, reserve, junior | reviewed | non_senior | 4.–6. divisjon, reserve- og juniorserien; utsatt. |
| 1965 | sunnmore-fotballkrets-arsrapport-1965 | 8 | kandidat | kurs, personer | reviewed | person_candidate | Lederkurs og representasjon; utsatt. |
| 1965 | sunnmore-fotballkrets-arsrapport-1965 | 9 | kandidat | dommere, verv | reviewed | person_candidate | Dommerkomite og autorisasjoner; utsatt. |
| 1965 | sunnmore-fotballkrets-arsrapport-1965 | 13 | kandidat | personer, representasjon | reviewed | person_candidate | Kretslag og spillere; utsatt. |
| 1966 | sunnmore-fotballkrets-arsrapport-1966 | 3 | kandidat | administrasjon, verv | reviewed | non_senior | Kretsadministrasjon og komiteer; utsatt. |
| 1966 | sunnmore-fotballkrets-arsrapport-1966 | 4 | kandidat | serie, sluttabell, NM | reviewed | standing | Golden case kontrollert: full 3. div Møre-tabell (AaFK nr. 3) og 3 NM-kamper bekreftet. |
| 1966 | sunnmore-fotballkrets-arsrapport-1966 | 5 | kandidat | serie | reviewed | no_action | 4. og 5. divisjon; ingen A-lagsdata for AaFK. |
| 1966 | sunnmore-fotballkrets-arsrapport-1966 | 7 | kandidat | representasjon, kretslag | reviewed | person_candidate | Kretslag og By/Bygd; utsatt. |
| 1966 | sunnmore-fotballkrets-arsrapport-1966 | 8 | kandidat | kurs, personer | reviewed | person_candidate | Instruksjon og kurs; utsatt. |
| 1966 | sunnmore-fotballkrets-arsrapport-1966 | 9 | kandidat | personer, kurs | reviewed | person_candidate | Trenerkurs og instruktører; utsatt. |
| 1966 | sunnmore-fotballkrets-arsrapport-1966 | 10 | kandidat | serie, reserve, junior | reviewed | non_senior | Reserve- og aldersbestemte tabeller; utsatt. |
| 1966 | sunnmore-fotballkrets-arsrapport-1966 | 12 | kandidat | administrasjon | reviewed | non_senior | Kretsstyrets årsberetning; ingen ny kampfakta. |
| 1966 | sunnmore-fotballkrets-arsrapport-1966 | 13 | kandidat | dommere, verv | reviewed | person_candidate | Dommerkomiteen; utsatt. |
| 1967 | sunnmore-fotballkrets-arsrapport-1967 | 3 | kandidat | administrasjon, verv | reviewed | non_senior | Kretsting og komiteoppnevnelser; utsatt. |
| 1967 | sunnmore-fotballkrets-arsrapport-1967 | 5 | kandidat | NM, opprykk | reviewed | existing_match_enriched | To senior-NM-kamper lagret; to opprykkskvalifiseringskamper mot Falken beriket. |
| 1967 | sunnmore-fotballkrets-arsrapport-1967 | 6 | kandidat | representasjon, personer | reviewed | person_candidate | Kretslag og By/Bygd; utsatt. |
| 1967 | sunnmore-fotballkrets-arsrapport-1967 | 7 | kandidat | kurs, personer | reviewed | person_candidate | Trenerkurs og instruksjon; utsatt. |
| 1967 | sunnmore-fotballkrets-arsrapport-1967 | 10 | kandidat | serie, sluttabell | reviewed | standing | Full 3. divisjon Møre-tabell (AaFK nr. 1 og avdelingsvinner, opprykk til 2. div). |
| 1967 | sunnmore-fotballkrets-arsrapport-1967 | 13 | kandidat | reserve, junior | reviewed | non_senior | Reserve- og juniorserietabeller; utsatt. |
| 1967 | sunnmore-fotballkrets-arsrapport-1967 | 16 | kandidat | dommere, verv | reviewed | person_candidate | Dommerkomiteen og aktive dommere; utsatt. |
| 1967 | sunnmore-fotballkrets-arsrapport-1967 | 17 | kandidat | dommere, kurs | reviewed | person_candidate | Dommerkurs og autorisasjoner; utsatt. |
| 1968 | sunnmore-fotballkrets-arsrapport-1968 | 3 | kandidat | administrasjon, verv | reviewed | non_senior | Kretsting og styresammensetning; utsatt. |
| 1968 | sunnmore-fotballkrets-arsrapport-1968 | 6 | kandidat | NM | reviewed | existing_match_enriched | Fire NM-resultater (VRF og Langevåg inkl. omkamper) lagret; eksisterende Molde-kamp beriket. |
| 1968 | sunnmore-fotballkrets-arsrapport-1968 | 8 | kandidat | kurs, personer | reviewed | person_candidate | Lederkurs og kursdeltakere; utsatt. |
| 1968 | sunnmore-fotballkrets-arsrapport-1968 | 11 | kandidat | administrasjon | reviewed | non_senior | Kretsstyrets årsberetning; ingen ny kampfakta. |
| 1968 | sunnmore-fotballkrets-arsrapport-1968 | 12 | weak-only | serie, sluttabell | reviewed | standing | Full tabell 2. divisjon avd. B 1968; AaFK nr. 2. |
| 1968 | sunnmore-fotballkrets-arsrapport-1968 | 13 | weak-only | reserve, junior | reviewed | non_senior | Reserve- og aldersbestemte serietabeller; utsatt. |
| 1968 | sunnmore-fotballkrets-arsrapport-1968 | 16 | kandidat | dommere, verv | reviewed | person_candidate | Dommerkomiteen og kretsdommere; utsatt. |
| 1969 | sunnmore-fotballkrets-arsrapport-1969 | 3 | kandidat | administrasjon, verv | reviewed | non_senior | Kretsting og styresammensetning; utsatt. |
| 1969 | sunnmore-fotballkrets-arsrapport-1969 | 6 | kandidat | NM | reviewed | source_result | To senior-NM-resultater lagret (Skarbøvik 2–1, Gossen 1–2); juniorer utsatt. |
| 1969 | sunnmore-fotballkrets-arsrapport-1969 | 7 | kandidat | representasjon, kretslag | reviewed | person_candidate | Kretskamper og representasjon; utsatt. |
| 1969 | sunnmore-fotballkrets-arsrapport-1969 | 8 | kandidat | kurs, personer | reviewed | person_candidate | Trenerkurs og instruksjonsarbeid; utsatt. |
| 1969 | sunnmore-fotballkrets-arsrapport-1969 | 14 | kandidat | serie, sluttabell | reviewed | standing | Full tabell 2. divisjon avd. B 1969; AaFK nr. 3. |
| 1969 | sunnmore-fotballkrets-arsrapport-1969 | 15 | kandidat | reserve, junior | reviewed | non_senior | Reserve- og aldersbestemte serietabeller; utsatt. |
| 1969 | sunnmore-fotballkrets-arsrapport-1969 | 18 | kandidat | dommere, verv | reviewed | person_candidate | Dommerkomiteen og aktive dommere; utsatt. |
| 1969 | sunnmore-fotballkrets-arsrapport-1969 | 22 | kandidat | junior, NM | reviewed | non_senior | Junior-NM-statistikk og årsavslutning; utsatt. |

## Kildeavvik

- **1961 (NM 3. runde):** SFK trykker på side 6 «Rosenborg / AAFK 0–1» mens RSSSF oppgir
  Rosenborg–AaFK 1–0. Rosenborg avanserte til 4. runde. Kildens trykte form er beholdt i
  notatfeltet for kilderesultatet, mens kanonisk kamp beholder 1–0 i favør Rosenborg.
- **1962 (Landsdelsserien Møre 1961/62):** SFK side 8 trykker kamper, seier, uavgjort,
  tap og poeng for «Maratonserien», men har ingen målkolonne for denne tabellen.
- **1963 (2. divisjon avd. B):** SFKs trykte målsummer har en samlet differanse på 5 mål
  (212 scorede mot 207 innslupne mål fordelt over 8 lag). SFKs eksplisitt trykte tall er beholdt.
  - *Rettet desember 2026:* Differansen satt i Raufoss-raden. RSSSF og Hamar Arbeiderblad
    21.10.1963 s. 7 har Raufoss med 30–19, ikke 35–19, og da går tabellen opp. Se kontrollen
    nedenfor.
- **1965 (3. divisjon Møre):** SFK trykker på side 4 Åndalsnes 14–34 og N.Gossen 16–50, mens
  RSSSF oppgir henholdsvis 15–35 og 17–51. SFKs tall er beholdt som primærkilde da SFK-tabellen
  balanserer internt (234 scorede mot 234 innslupne mål).
  - *Rettet desember 2026:* Tidens Krav 4.10.1965 s. 7 har samme tall som RSSSF for alle åtte
    lagene, og radene er rettet. At en tabell går opp, skiller ikke mellom kildene her: begge
    variantene går opp, fordi avviket er ett mål for og ett mål mot hos begge lagene.

### Kontroll mot RSSSF og Tidens Krav, desember 2026

I desember 2026 viste det seg at sluttabellene for 1970 og 1971 hadde feil lag og feil tall
(se `docs/data/TIDENS_KRAV_SESONG_FOR_SESONG.md`). Derfor er alle sluttabellene fra denne
normaliseringen sammenlignet med RSSSF lag for lag: lagnavn, kamper, seire, uavgjorte, tap,
mål og poeng. «Går opp» betyr at summen av seire er lik summen av tap og at mål for er lik mål
mot. Der arkivet og RSSSF var uenige, er sluttabellen i Tidens Krav lest i faksimile, og en
rad er rettet bare når Tidens Krav (eller en annen avis) og RSSSF er enige. Årsrapportene er
ikke lest på nytt, så det er ikke avgjort om feilene står i rapportene eller oppsto da de ble
normalisert.

| År | Tabell | RSSSF | Arkivet går opp | Avvik mot RSSSF | Tidens Krav og andre aviser | Utfall |
|---:|---|---|---|---|---|---|
| 1960 | Landsdelsserien Møre 1959/60 | [1960/Landsdel](https://www.rsssf.no/1960/Landsdel.html) | ja, 234–234 | Molde 36–38, RSSSF 26–28 | TK 30.5.1960 s. 5: Molde 26–28. TKs rad for C.F.K. gjentar Skarbøviks 29–38 og er en trykkfeil. | Rettet til 26–28 |
| 1961 | Landsdelsserien Møre 1960/61 | [1961/Landsdel](https://www.rsssf.no/1961/Landsdel.html) | ja, 251–251 | ingen | ikke lest | Uendret |
| 1962 | Landsdelsserien Møre 1961/62 | [1962/Landsdel](https://www.rsssf.no/1962/Landsdel.html) | ja, 363–363 | ingen | ikke lest | Uendret |
| 1963 | 2. divisjon avd. B | [1963/Second](https://www.rsssf.no/1963/Second.html) | nei, 212–207 | Raufoss 35–19, RSSSF 30–19 | TK 14.10.1963 s. 10: Raufoss–Østsiden utsatt, ingen sluttabell senere. Hamar Arbeiderblad 21.10.1963 s. 7: Raufoss 30–19. | Rettet til 30–19 |
| 1964 | 3. divisjon Møre | [1964/Third](https://www.rsssf.no/1964/Third.html) | ja, 217–217 | ingen | ikke lest | Uendret |
| 1965 | 3. divisjon Møre | [1965/Third](https://www.rsssf.no/1965/Third.html) | ja, 234–234 | Åndalsnes 14–34 og N.Gossen 16–50, RSSSF 15–35 og 17–51 | TK 4.10.1965 s. 7 («ferdigspilt»): som RSSSF for alle åtte lagene | Rettet |
| 1966 | 3. divisjon Møre | [1966/Third](https://www.rsssf.no/1966/Third.html) | ja, 216–216 | ingen | ikke lest | Uendret |
| 1967 | 3. divisjon Møre | [1967/Third](https://www.rsssf.no/1967/Third.html) | ja, 202–202 | Molde 38–16 og VRF 17–34, RSSSF 40–16 og 17–36. KFK var ført som nedrykket; RSSSF har «Not relegated». | TK 2.10.1967 s. 8: Molde 40–16, VRF 18–37, Spjelkavik 13–32, med VRF–Spjelkavik 3–2 i siste runde. Sunnmørsposten 2.10.1967 s. 2: VRF–Spjelkavik 2–1. | Rettet etter RSSSF; KFK `none` |
| 1968 | 2. divisjon avd. B | [1968/Second](https://www.rsssf.no/1968/Second.html) | ja, 179–179 | ingen | ikke lest | Uendret |
| 1969 | 2. divisjon avd. B | [1969/Second](https://www.rsssf.no/1969/Second.html) | ja, 170–170 | Falken 12–32, RSSSF 13–33 | TK 13.10.1969 s. 10: Falken 13–33 | Rettet til 13–33 |

- **1967 i detalj.** Tidens Krav og RSSSF er enige om Molde, men ikke om VRF og Spjelkavik.
  Forskjellen er ett mål for og ett mål mot hos begge, og den forklares av at Tidens Krav
  fører siste runde som VRF–Spjelkavik 3–2. Sunnmørsposten (lest med brukerens innlogging hos
  Nasjonalbiblioteket) har referatet fra kampen på Straumgjerde og gir 2–1. Trekker man ett
  mål fra hver side i Tidens Krav, står VRF med 17–36 og Spjelkavik med 12–31, som hos RSSSF.
  Avvikene i arkivet (Molde to mål for lite, VRF to mål for lite mot) er derfor rettet etter
  RSSSF, og Spjelkavik er uendret. Tidens Krav skriver samme dag at KFK beholder plassen hvis
  Ålesund kvalifiserer seg for 2. divisjon, og Ålesund rykket opp etter kampene mot Falken.
- **Å gå opp er ikke bevis.** Bare 1963-tabellen gikk ikke opp. I 1960, 1965, 1967 og 1969
  gikk både arkivets og RSSSFs tabell opp, fordi avviket rammet mål for og mål mot like mye
  (Molde 1960 hadde ti for mye på begge sider). Augustreviewen brukte balansen som grunn til å
  beholde årsrapportens tall i 1965; det holder ikke når begge variantene balanserer.
- **Det som stemte.** 1961, 1962, 1964, 1966 og 1968 er like RSSSF på alle tall og lag, og
  ingen tabell hadde feil lag. AaFKs rad var riktig alle år, så sesongfilene er ikke endret.
- **Kildehenvisningen** til årsrapportene er beholdt i de rettede tabellfilene, med tomme
  `fields` og en merknad om hva som var feil. Tidens Krav, Hamar Arbeiderblad og RSSSF står
  som `providers`.
