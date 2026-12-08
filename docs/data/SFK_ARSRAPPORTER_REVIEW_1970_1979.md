# Visuell kontroll av SFK-årsrapportene 1970–1979

Denne loggen dokumenterer normaliseringen av AaFKs A-lagsdata fra Sunnmøre Fotballkrets'
årsrapporter 1970–1979. Original PDF-side er kontrollert visuelt og er primærkilde.
OCR er bare brukt som arbeidsindeks. RSSSF er brukt som uavhengig kontrollkilde.

Den stabile kontrollidentiteten er `sourceId + page`. «Kandidat» er en av de 75
maskinelt foreslåtte sidene fra kandidatindeksen. «Weak-only» er en relevant side
som kandidatmotoren ikke tok med fordi siden bare brukte et svakt AaFK-alias,
typisk «Aalesund», «Aafk» eller «Ålesund» i tabell eller resultatliste.

Kun senior-A-laget er normalisert her. Reserve, junior, guttelag, smågutt,
lilleputt, kretslag, dommere, tillitsvalgte og øvrige personfunn er eksplisitt utsatt til
egne, senere løp.

## Resultat

- 75 av 75 kandidatsider er visuelt kontrollert (totalt 75 kontrollpunkter på kandidatsidene).
- 13 relevante weak-only-/manuelt oppdagede sider er kontrollert i tillegg.
- Ti nye/oppdaterte seriesesonger (1970–1979) og ti komplette sluttabeller (åtte i 2. divisjon og to i 3. divisjon Møre) er normalisert med full feltproveniens og ligastørrelse (`teamsInLeague`).
- 31 nye seniorresultater (kildepåstander) registrert i `data/source-results/`, hvorav 10 er koblet til eksisterende kanoniske kamper og 21 gjenstår uten kampkobling (på grunn av manglende eksakt kampdato i kilden).
- 10 eksisterende kanoniske kamper (8 NM-kamper i 1971, 1975, 1976 og 1977 samt 2 opprykkskvalifiseringskamper mot Neset i 1978) er beriket med SFK-proveniens.
- Ingen nye kanoniske kamper er opprettet uten sikker kampdato; strukturert dato er kun benyttet der kildene eksplisitt oppgir eksakt dato.
- Totalt i arkivet etter denne runden: 541 kildedokumenterte resultater (494 uten kampkobling) og 1 481 kanoniske kamper.

## Kontrollpunkter

| År | Source ID | Side | Treff | Signal | Status | Handling | Notat |
|---:|---|---:|---|---|---|---|---|
| 1970 | sunnmore-fotballkrets-arsrapport-1970 | 3 | kandidat | dommere, komiteer | reviewed | person_candidate | Kretsting og komiteoppnevnelser; utsatt. |
| 1970 | sunnmore-fotballkrets-arsrapport-1970 | 6 | kandidat | junior, runde | reviewed | non_senior | Junior-NM og aldersbestemte resultater; utsatt. |
| 1970 | sunnmore-fotballkrets-arsrapport-1970 | 7 | kandidat | divisjon, junior, kretslag, spillere | reviewed | person_candidate | Kretslag og kretssamlinger; utsatt. |
| 1970 | sunnmore-fotballkrets-arsrapport-1970 | 8 | kandidat | trenere | reviewed | person_candidate | Trenerkurs og instruksjonsvirksomhet; utsatt. |
| 1970 | sunnmore-fotballkrets-arsrapport-1970 | 13 | kandidat | divisjon, sluttabell, NM | reviewed | standing | Full tabell 2. divisjon avd. B 1970 (AaFK nr. 3) og NM 1. runde (Langevåg–AaFK 2–1) normalisert. |
| 1970 | sunnmore-fotballkrets-arsrapport-1970 | 15 | kandidat | nm, reserve, junior | reviewed | non_senior | Reservelagsserien (AaFK nr. 3 i avd. B) og aldersbestemte tabeller; utsatt. |
| 1970 | sunnmore-fotballkrets-arsrapport-1970 | 16 | kandidat | smågutt | reviewed | non_senior | Smågutt- og lilleputtserien; utsatt. |
| 1970 | sunnmore-fotballkrets-arsrapport-1970 | 20 | kandidat | dommer, dommere, kurs, trenere | reviewed | person_candidate | Dommerkomiteens beretning og autorisasjoner; utsatt. |
| 1970 | sunnmore-fotballkrets-arsrapport-1970 | 21 | kandidat | dommere | reviewed | person_candidate | Oversikt over kretsdommere og aspiranter; utsatt. |
| 1971 | sunnmore-fotballkrets-arsrapport-1971 | 3 | kandidat | komite, komiteer | reviewed | person_candidate | Kretsstyrets sammensetning og komiteer; utsatt. |
| 1971 | sunnmore-fotballkrets-arsrapport-1971 | 6 | kandidat | junior, reserve | reviewed | non_senior | Aldersbestemte serier og reservelag; utsatt. |
| 1971 | sunnmore-fotballkrets-arsrapport-1971 | 7 | kandidat | divisjon, junior, norgesmesterskap, runde | reviewed | person_candidate | Kretsens årsberetning om sportslig aktivitet; ingen nye A-lagsdata. |
| 1971 | sunnmore-fotballkrets-arsrapport-1971 | 8 | kandidat | divisjon, junior | reviewed | person_candidate | Instruksjon og kretssamlinger; utsatt. |
| 1971 | sunnmore-fotballkrets-arsrapport-1971 | 11 | kandidat | dommere, spiller | reviewed | person_candidate | Disiplinærsaker og advarsler; utsatt. |
| 1971 | sunnmore-fotballkrets-arsrapport-1971 | 15 | weak-only | serie, NM, sluttabell | reviewed | standing | Full tabell 2. divisjon avd. B 1971 (AaFK nr. 3), 3 senior-NM-resultater lagret og 2 eksisterende kamper (Bodø/Glimt, Mjølner) beriket med kilde. |
| 1971 | sunnmore-fotballkrets-arsrapport-1971 | 20 | kandidat | divisjon, dommere | reviewed | person_candidate | Dommerkomiteens årsmelding; utsatt. |
| 1971 | sunnmore-fotballkrets-arsrapport-1971 | 21 | kandidat | divisjon, dommer, dommere, representasjon, spillere | reviewed | person_candidate | Kretsdommere og aspiranter som har dømt kamper; utsatt. |
| 1972 | sunnmore-fotballkrets-arsrapport-1972 | 3 | kandidat | junior, komite, komiteer | reviewed | person_candidate | Kretsens tillitsmenn og komiteer; utsatt. |
| 1972 | sunnmore-fotballkrets-arsrapport-1972 | 6 | kandidat | divisjon, junior, runde | reviewed | person_candidate | Kretsstyrets årsberetning; omtale av kretslag og seriespill; utsatt. |
| 1972 | sunnmore-fotballkrets-arsrapport-1972 | 7 | kandidat | divisjon, kretslag, spiller, spillere | reviewed | person_candidate | Kretslag og spillere i aksjon; utsatt. |
| 1972 | sunnmore-fotballkrets-arsrapport-1972 | 8 | kandidat | divisjon, junior, spillere | reviewed | person_candidate | Trenerkurs og instruksjonsvirksomhet; utsatt. |
| 1972 | sunnmore-fotballkrets-arsrapport-1972 | 14 | kandidat | serie, sluttabell, NM | reviewed | standing | Full tabell 2. divisjon avd. B 1972 (AaFK nr. 6) og to senior-NM-kamper normalisert. |
| 1972 | sunnmore-fotballkrets-arsrapport-1972 | 15 | kandidat | divisjon, reserve, junior | reviewed | non_senior | 4. divisjon, reservelagsserien og juniorserien; utsatt. |
| 1972 | sunnmore-fotballkrets-arsrapport-1972 | 21 | kandidat | divisjon, dommere, kurs | reviewed | person_candidate | Dommerkomiteens beretning og kurs; utsatt. |
| 1972 | sunnmore-fotballkrets-arsrapport-1972 | 22 | kandidat | dommere, komite, kurs | reviewed | person_candidate | Oversikt over kretsdommere og aspiranter; utsatt. |
| 1973 | sunnmore-fotballkrets-arsrapport-1973 | 3 | kandidat | junior, komite, komiteer | reviewed | person_candidate | Valg av tillitsmenn og komiteer; utsatt. |
| 1973 | sunnmore-fotballkrets-arsrapport-1973 | 6 | kandidat | dommere, komite, kurs, spillere | reviewed | person_candidate | Instruksjon og kursvirksomhet; utsatt. |
| 1973 | sunnmore-fotballkrets-arsrapport-1973 | 8 | kandidat | divisjon, junior, kretslag | reviewed | person_candidate | Kretslagskamper og representasjon; utsatt. |
| 1973 | sunnmore-fotballkrets-arsrapport-1973 | 9 | kandidat | spiller | reviewed | person_candidate | Kretssamlinger og juniorspillere; utsatt. |
| 1973 | sunnmore-fotballkrets-arsrapport-1973 | 11 | kandidat | dommer, dommere, spiller | reviewed | person_candidate | Advarsler og straffesaker; utsatt. |
| 1973 | sunnmore-fotballkrets-arsrapport-1973 | 15 | kandidat | serie, NM, junior | reviewed | source_result | To senior-NM-resultater (Gossen 0–3, Langevåg 0–3) normalisert; junior-NM utsatt. |
| 1973 | sunnmore-fotballkrets-arsrapport-1973 | 16 | weak-only | serie, sluttabell | reviewed | standing | Full tabell 2. divisjon avd. B 1973 (AaFK nr. 3) normalisert. |
| 1973 | sunnmore-fotballkrets-arsrapport-1973 | 23 | kandidat | divisjon | reviewed | no_action | KM-kamper i lavere serier; ingen AaFK A-lagsdata. |
| 1973 | sunnmore-fotballkrets-arsrapport-1973 | 25 | kandidat | divisjon, dommer, dommere, kurs, representasjon, spillere | reviewed | person_candidate | Dommerkomiteens årsmelding; utsatt. |
| 1974 | sunnmore-fotballkrets-arsrapport-1974 | 3 | kandidat | komite, komiteer | reviewed | person_candidate | Kretstingets valg og komiteer; utsatt. |
| 1974 | sunnmore-fotballkrets-arsrapport-1974 | 6 | kandidat | kurs, representasjon, spiller | reviewed | person_candidate | Trenerkurs og representasjon; utsatt. |
| 1974 | sunnmore-fotballkrets-arsrapport-1974 | 7 | kandidat | kurs, trenere | reviewed | person_candidate | Autoriserte trenere; utsatt. |
| 1974 | sunnmore-fotballkrets-arsrapport-1974 | 9 | kandidat | spiller, spillere | reviewed | person_candidate | Kretslag og samlinger; utsatt. |
| 1974 | sunnmore-fotballkrets-arsrapport-1974 | 10 | kandidat | gutt, junior, nm, runde, spiller, spillere | reviewed | non_senior | Junior-NM (Valder) og kretssamlinger; utsatt. |
| 1974 | sunnmore-fotballkrets-arsrapport-1974 | 13 | weak-only | NM | reviewed | source_result | Tre senior-NM-resultater (Herd 4–0, Ørsta 3–3 e.o., Ørsta 0–1) lagret. |
| 1974 | sunnmore-fotballkrets-arsrapport-1974 | 14 | weak-only | serie, sluttabell | reviewed | standing | Full tabell 2. divisjon avd. B 1974 (AaFK nr. 6) normalisert. |
| 1974 | sunnmore-fotballkrets-arsrapport-1974 | 19 | kandidat | nm, reserve | reviewed | non_senior | Reservelagsserien avd. A (AaFK II); utsatt. |
| 1974 | sunnmore-fotballkrets-arsrapport-1974 | 20 | kandidat | junior, nm | reviewed | non_senior | Reservelagsserien kamper og junior; utsatt. |
| 1974 | sunnmore-fotballkrets-arsrapport-1974 | 29 | kandidat | divisjon, dommere, kurs, representasjon | reviewed | person_candidate | Dommerkomiteens årsmelding; utsatt. |
| 1974 | sunnmore-fotballkrets-arsrapport-1974 | 30 | kandidat | divisjon, dommer, dommere, junior, spiller, spillere | reviewed | person_candidate | Dommeroversikt og aspiranter; utsatt. |
| 1975 | sunnmore-fotballkrets-arsrapport-1975 | 3 | kandidat | komite, komiteer | reviewed | person_candidate | Kretstingets valg av tillitsmenn; utsatt. |
| 1975 | sunnmore-fotballkrets-arsrapport-1975 | 4 | kandidat | junior, komite, spillere | reviewed | person_candidate | Komiteer for yngre årsklasser; utsatt. |
| 1975 | sunnmore-fotballkrets-arsrapport-1975 | 8 | kandidat | divisjon | reviewed | person_candidate | Terminlister og banebruk; ingen nye A-lagsdata. |
| 1975 | sunnmore-fotballkrets-arsrapport-1975 | 14 | kandidat | spillere | reviewed | person_candidate | Kretslag og representasjon; utsatt. |
| 1975 | sunnmore-fotballkrets-arsrapport-1975 | 22 | weak-only | NM | reviewed | existing_match_enriched | Fire senior-NM-resultater lagret; to eksisterende kamper (Molde 1–0, Start 1–3) beriket med kilde. |
| 1975 | sunnmore-fotballkrets-arsrapport-1975 | 24 | weak-only | serie, sluttabell | reviewed | standing | Full tabell 2. divisjon avd. A 1975 (AaFK nr. 8) normalisert. |
| 1975 | sunnmore-fotballkrets-arsrapport-1975 | 43 | kandidat | kurs, spillere | reviewed | person_candidate | Instruksjon og kursvirksomhet; utsatt. |
| 1975 | sunnmore-fotballkrets-arsrapport-1975 | 47 | kandidat | dommere | reviewed | person_candidate | Kretsdommere og dommeroversikt; utsatt. |
| 1976 | sunnmore-fotballkrets-arsrapport-1976 | 3 | kandidat | komite, komiteer | reviewed | person_candidate | Kretsstyre og komiteoppnevnelser; utsatt. |
| 1976 | sunnmore-fotballkrets-arsrapport-1976 | 4 | kandidat | junior, komiteer | reviewed | person_candidate | Uttakskomiteer for senior og junior; utsatt. |
| 1976 | sunnmore-fotballkrets-arsrapport-1976 | 7 | kandidat | spillere | reviewed | person_candidate | Kretsformannens beretning og representasjon; utsatt. |
| 1976 | sunnmore-fotballkrets-arsrapport-1976 | 11 | weak-only | NM | reviewed | source_result | 1. runde NM: Skarbøvik–AaFK 2–2 e.e.omg lagret. |
| 1976 | sunnmore-fotballkrets-arsrapport-1976 | 12 | weak-only | serie, NM, kvalifisering, sluttabell | reviewed | standing | Full tabell 2. divisjon avd. A 1976 (AaFK nr. 8), 5 NM-kamper (3 eksisterende beriket) og 2 kvalifiseringskamper mot Nessegutten lagret. |
| 1976 | sunnmore-fotballkrets-arsrapport-1976 | 27 | kandidat | cup, divisjon | reviewed | no_action | KM-kamper i lavere divisjoner (7. divisjon); ingen AaFK A-lagsdata. |
| 1976 | sunnmore-fotballkrets-arsrapport-1976 | 35 | kandidat | kretslag, spillere | reviewed | person_candidate | Kretslag for gutter og juniorer; utsatt. |
| 1977 | sunnmore-fotballkrets-arsrapport-1977 | 3 | kandidat | junior, komite, komiteer | reviewed | person_candidate | Kretstingets valg og komiteer; utsatt. |
| 1977 | sunnmore-fotballkrets-arsrapport-1977 | 9 | kandidat | divisjon, junior, runde, serie | reviewed | person_candidate | Kretsstyrets årsoppsummering; omtale av Landsdelsserien og NM; utsatt. |
| 1977 | sunnmore-fotballkrets-arsrapport-1977 | 10 | kandidat | divisjon, serie, spiller, spillere | reviewed | person_candidate | Oversikt over advarsler og utvisninger; utsatt. |
| 1977 | sunnmore-fotballkrets-arsrapport-1977 | 13 | weak-only | serie, NM, sluttabell | reviewed | standing | Tre senior-NM-kamper (Vard-kamp beriket) og øvre del av tabell 3. divisjon Møre (Kristiansund opprykkskvalifisering) normalisert. |
| 1977 | sunnmore-fotballkrets-arsrapport-1977 | 14 | weak-only | serie, sluttabell forts. | reviewed | standing | Nedre del av tabell 3. divisjon Møre 1977 (AaFK nr. 5) normalisert. |
| 1977 | sunnmore-fotballkrets-arsrapport-1977 | 25 | kandidat | junior, kurs, spillere | reviewed | person_candidate | Trenerkurs og spillersamlinger; utsatt. |
| 1977 | sunnmore-fotballkrets-arsrapport-1977 | 26 | kandidat | junior, komite, reserve, spillere, trenere | reviewed | person_candidate | Teknisk komites årsmelding; utsatt. |
| 1977 | sunnmore-fotballkrets-arsrapport-1977 | 27 | kandidat | cup, dommer, junior, kretslag | reviewed | person_candidate | Kretslagskamper og representasjon; utsatt. |
| 1978 | sunnmore-fotballkrets-arsrapport-1978 | 3 | kandidat | junior, komite, komiteer | reviewed | person_candidate | Kretsens tillitsmenn og styre; utsatt. |
| 1978 | sunnmore-fotballkrets-arsrapport-1978 | 10 | kandidat | dommer, spiller | reviewed | non_senior | Protestsak Fjørtoft/Emblem i 7. div; ingen AaFK A-lagsdata. |
| 1978 | sunnmore-fotballkrets-arsrapport-1978 | 12 | weak-only | serie, NM, sluttabell | reviewed | standing | Full tabell 3. divisjon Møre 1978 (AaFK nr. 1, opprykkskvalifisering), Valder ikke nedrykk, og NM 1. runde mot Kristiansund (0–1) lagret. |
| 1978 | sunnmore-fotballkrets-arsrapport-1978 | 16 | kandidat | nm, junior | reviewed | non_senior | Gutteserien avd. C og D; utsatt. |
| 1978 | sunnmore-fotballkrets-arsrapport-1978 | 18 | kandidat | reservelag, smågutt | reviewed | non_senior | Smågutteserien avd. F og G; utsatt. |
| 1978 | sunnmore-fotballkrets-arsrapport-1978 | 20 | weak-only | serie, opprykk | reviewed | existing_match_enriched | To opprykkskvalifiseringskamper mot Neset (0–1 borte, 2–0 hjemme) lagret og beriket. |
| 1978 | sunnmore-fotballkrets-arsrapport-1978 | 29 | kandidat | kurs | reviewed | person_candidate | Teknisk komite og trenerkurs; utsatt. |
| 1978 | sunnmore-fotballkrets-arsrapport-1978 | 32 | kandidat | junior, komite, spiller, spillere, trener, trenere | reviewed | person_candidate | Gutte- og juniorkomiteens årsmelding; utsatt. |
| 1978 | sunnmore-fotballkrets-arsrapport-1978 | 33 | kandidat | spiller, spillere | reviewed | person_candidate | Kretslagssamlinger; utsatt. |
| 1978 | sunnmore-fotballkrets-arsrapport-1978 | 37 | kandidat | dommer | reviewed | person_candidate | Forslag fra AaFK om finalebaner for yngre klasser; utsatt. |
| 1979 | sunnmore-fotballkrets-arsrapport-1979 | 4 | kandidat | junior, komite, komiteer, lilleputt | reviewed | person_candidate | Kretsstyre og komiteer; utsatt. |
| 1979 | sunnmore-fotballkrets-arsrapport-1979 | 13 | weak-only | serie, sluttabell | reviewed | standing | Full tabell 2. divisjon avd. B 1979 (AaFK nr. 12 og nedrykk) normalisert. |
| 1979 | sunnmore-fotballkrets-arsrapport-1979 | 18 | kandidat | reservelag, lilleputt | reviewed | non_senior | Lilleputtserien tabeller; utsatt. |
| 1979 | sunnmore-fotballkrets-arsrapport-1979 | 19 | kandidat | divisjon, opprykk, lilleputt | reviewed | non_senior | Lilleputtserien avd. K; utsatt. |
| 1979 | sunnmore-fotballkrets-arsrapport-1979 | 20 | kandidat | cup, divisjon, nm, runde, serie | reviewed | non_senior | KM-kamper i smågutteserien; utsatt. |
| 1979 | sunnmore-fotballkrets-arsrapport-1979 | 23 | kandidat | cup, divisjon, dommer, dommere, junior, kurs, nm, opprykk | reviewed | person_candidate | Dommerkomiteens årsmelding og Norway Cup; utsatt. |
| 1979 | sunnmore-fotballkrets-arsrapport-1979 | 26 | kandidat | komite, kurs, trenere | reviewed | person_candidate | Teknisk komites årsmelding; utsatt. |
| 1979 | sunnmore-fotballkrets-arsrapport-1979 | 29 | kandidat | komite, kurs, trenere | reviewed | person_candidate | Trenerforum og handlingsprogram; utsatt. |
| 1979 | sunnmore-fotballkrets-arsrapport-1979 | 30 | kandidat | junior, kretslag, spillere, trenere | reviewed | person_candidate | Gutte- og juniorkomiteens beretning; utsatt. |
| 1979 | sunnmore-fotballkrets-arsrapport-1979 | 31 | kandidat | kretslag, spillere | reviewed | person_candidate | Kretslagskamper på Otta; utsatt. |

## Kildeavvik

- **1970 (2. divisjon avd. B):** SFK side 13 trykker Raufoss med 26–27 og Aurskog med 13–30, mens RSSSF oppgir henholdsvis 25–27 og 13–29. SFKs tall er beholdt som primærkilde da tabellen balanserer 100% matematisk (173 scorede mot 173 innslupne mål).
  - *Rettet desember 2026:* Tabellen som ble lagret, summerte til 150–150, ikke 173–173, og hadde Stabæk (raden fra avdeling A) i stedet for Drafn. Tidens Krav 12.10.1970 s. 3 og RSSSF er enige om alle åtte radene, og tabellen er erstattet med dem. Se `docs/data/TIDENS_KRAV_SESONG_FOR_SESONG.md`.
- **1971 (2. divisjon avd. B):** *Rettet desember 2026:* Tabellen fra side 15 hadde Mjølner i stedet for Steinkjer og andre tall for seks av åtte lag. Tidens Krav 4.10.1971 s. 6 og RSSSF er enige om alle åtte radene, og tabellen er erstattet med dem. NM-kampene mot Bodø/Glimt og Mjølner er ikke berørt.
- **1974 (2. divisjon avd. B):** SFK side 14 trykker Lyn med 31–15 og Aalesund med 17–21. RSSSF bemerker at disse er NFFs offisielle tall (RSSSF oppgir 33–15 og 17–23). SFK følger de offisielle tallene, og tabellen balanserer perfekt (237 scorede mot 237 innslupne mål).
  - *Rettet desember 2026:* Tidens Krav 7.10.1974 s. 8 har 33–15 og 17–23, som RSSSF. Tabellen følger nå Tidens Krav og RSSSF; NFFs tall står i merknaden. Se kontrollen nedenfor.
- **1976 (NM 3. runde Folldal–AaFK):** SFK side 12 dokumenterer resultatet som «2–2 e e.omg. 3–3» (2–2 etter ordinær tid og 3–3 etter ekstraomganger). Den eksisterende kanoniske kampen beholder sin struktur, og kildereferansen er lagret med `extraTime: true`.
- **1976 (Kvalifisering om å bli stående i 2. divisjon):** SFK side 12 dokumenterer oppgjørene mot Nessegutten (0–1 hjemme, 2–2 borte, tap 2–3 sammenlagt), som førte til at AaFK spilte i 3. divisjon i 1977. Kampene er lagret i `data/source-results/` uten oppdiktet dato da kilden ikke oppgir eksakt dato.
- **1977 (3. divisjon avd. Møre):** Kristiansund vant avdelingen (24 poeng) og gikk til opprykkskvalifisering mot Stjørdals/Blink (`outcome: promotion_playoff`).
- **1978 (3. divisjon avd. Møre):** AaFK vant avdelingen (26 poeng, 36–14 i målforskjell) og gikk til opprykkskvalifisering (`outcome: promotion_playoff`). AaFK rykket opp til 2. divisjon etter kvalifisering mot Neset (0–1 borte, 2–0 hjemme, dokumentert på SFK side 20). Valder rykket ikke ned (`outcome: none`); Herd rykket ned.
- **1979 (Senior-NM):** SFK-årsrapporten for 1979 inneholder ingen egen senior-NM-resultatliste (kun 2. divisjon sluttabell og lavere kretsklasser).

### Kontroll mot RSSSF og Tidens Krav, desember 2026

Etter at 1970- og 1971-tabellene viste seg å ha feil lag og feil tall, er de andre
sluttabellene fra denne normaliseringen sammenlignet med RSSSF lag for lag: lagnavn,
kamper, seire, uavgjorte, tap, mål og poeng. «Går opp» betyr at summen av seire er lik
summen av tap og at mål for er lik mål mot. Der arkivet og RSSSF var uenige, er
sluttabellen i Tidens Krav lest i faksimile før noe ble endret. Den samme kontrollen for
1960–1969 står i `docs/data/SFK_ARSRAPPORTER_REVIEW_1960_1969.md`.

| År | Tabell | RSSSF | Arkivet går opp | Avvik mot RSSSF | Tidens Krav | Utfall |
|---:|---|---|---|---|---|---|
| 1970 | 2. divisjon avd. B | [1970/Second](https://www.rsssf.no/1970/Second.html) | – | – | TK 12.10.1970 s. 3 | Rettet i #351 |
| 1971 | 2. divisjon avd. B | [1971/Second](https://www.rsssf.no/1971/Second.html) | – | – | TK 4.10.1971 s. 6 | Rettet i #351 |
| 1972 | 2. divisjon avd. B | [1972/Second](https://www.rsssf.no/1972/Second.html) | ja, 236–236 | ingen | ikke lest | Uendret |
| 1973 | 2. divisjon avd. B | [1973/Second](https://www.rsssf.no/1973/Second.html) | ja, 264–264 | ingen | ikke lest | Uendret |
| 1974 | 2. divisjon avd. B | [1974/Second](https://www.rsssf.no/1974/Second.html) | ja, 237–237 | Lyn 31–15 og Aalesund 17–21, RSSSF 33–15 og 17–23. RSSSF oppgir arkivets tall som NFFs. | TK 7.10.1974 s. 8: Lyn 33–15 og Aalesund 17–23, som RSSSF | Rettet til 33–15 og 17–23 |
| 1975 | 2. divisjon avd. A | [1975/Second](https://www.rsssf.no/1975/Second.html) | ja, 261–261 | ingen | ikke lest | Uendret |
| 1976 | 2. divisjon avd. A | [1976/Second](https://www.rsssf.no/1976/Second.html) | ja, 260–260 | ingen | ikke lest | Uendret |
| 1977 | 3. divisjon Møre | [1977/Third](https://www.rsssf.no/1977/Third.html) | ja, 213–213 | ingen | ikke lest | Uendret |
| 1978 | 3. divisjon Møre | [1978/Third](https://www.rsssf.no/1978/Third.html) | ja, 251–251 | ingen | ikke lest | Uendret |
| 1979 | 2. divisjon avd. B | [1979/Second](https://www.rsssf.no/1979/Second.html) | ja, 365–365 | ingen | ikke lest | Uendret |

- **Feilen i 1970 og 1971 var ikke et mønster.** De åtte andre tabellene har samme lag i
  samme rekkefølge som RSSSF, og sju av dem er like på hvert tall. Opprykk og nedrykk
  stemmer med RSSSF alle år.
- **1974** er den eneste uenigheten. Årsrapporten har NFFs tall, mens Tidens Krav og RSSSF
  har to mål mer for Lyn og mot Aalesund. Tidens Krav og RSSSF er enige om alle ti radene,
  og tabellen følger dem fra desember 2026. Hvilken kamp de to målene skiller på, er ikke
  funnet. NFFs tall står i merknaden til årsrapporten i tabellfila.
