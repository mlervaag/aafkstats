# Evaluering av arkivet: bredde, dybde, kvalitet og kilder

**Dato:** 6. desember 2026
**Grunnlag:** `data/` på `main` (commit `411efb9`), bygget med `pnpm db:build` og
spurt direkte i SQLite-fila. Dokumentene i `docs/` er lest for hva som er gjort og hva
som står igjen. Eksterne kilder er stikkprøvd på nett samme dag.

Tall uten annen merking er regnet ut av databasen. Anslag er merket som anslag.
Dette er en evaluering, ikke en innhøsting: ingen data er endret.

## 1. Kortversjon

1. **Arkivet er to arkiv.** Fra 2010 er det dypt (mål, oppstillinger, bytter, kort for
   rundt 95 prosent av kampene). Før 2010 er det nesten bare resultater: 1 015 spilte
   kamper har til sammen 3 kamper med målhendelser og 5 med lagoppstilling.
2. **Det største enkelthullet er 2001–2009.** 296 kamper, alle fra RSSSF, med dato,
   runde og resultat og ingenting annet: 4 tilskuertall, 0 dommere, 0 pauseresultat,
   5 baner, 0 avisreferat. Det er perioden med opprykkene, Tippeligaen og cupgullet i
   2009, og den er tynnere dokumentert enn 1980-tallet.
3. **Kamplista er hel fra 1982 med tre unntak** (seriesesongene 1984, 1988 og 1994),
   pluss 1980 og 1981 rett før. Før 1982 har arkivet 130 av 443 seriekamper som
   sluttabellene sier ble spilt (29 prosent).
4. **Rundt 1 020 kildeførte kampoppføringer venter på dato.** De er ekte kamper som
   en kilde har navngitt, men som ikke er løftet til kanoniske kamper. Det er det
   største lageret av «nesten ferdig» bredde.
5. **Spillerregisteret mangler før 2010.** 252 spillere er kjent fra oppstillinger
   2010–2026. For 1914–2009 finnes 33 personer med spillerrolle. Hvem som spilte for
   klubben i 95 av 112 år kan ikke besvares.
6. **Kvaliteten på det som står er god, men jeg fant konkrete feil:** 68 seriekamper
   og én sesongfil ligger i feil divisjon, 1996-sesongen har 10 mål for lite, NM 2010
   og Superfinalen 2010 mangler, og kvartfinalen i 2019 mangler ekstraomganger og
   straffer. Se kapittel 5.
7. **Fortellingslaget er tomt.** 0 egne kampreferat. 494 kamper har lenke til
   avisreferat hos Nasjonalbiblioteket, ingen etter 1999.

## 2. Bredde: hvilke kamper finnes

### 2.1 Per epoke

| Epoke | Kanoniske kamper | Serie | NM | Europa | Trening | Kildeførte oppføringer uten kamp |
|---|---:|---:|---:|---:|---:|---:|
| 1915–1948 | 105 | 20 | 44 | 0 | 41 | 441 |
| 1949–1981 | 218 | 131 | 36 | 0 | 51 | 579 |
| 1982–2000 | 396 | 362 | 34 | 0 | 0 | 0 |
| 2001–2009 | 296 | 256 | 40 | 0 | 0 | 0 |
| 2010–2026 | 701 | 517 | 59 | 14 | 111 | 0 |
| **Sum** | **1 716** | **1 286** | **213** | **14** | **203** | **1 020** |

Spilte og tilkjente kamper. I tillegg kommer 8 avlyste og 1 terminfestet.
«Kildeførte oppføringer uten kamp» er grupper i `result_groups`: samme mulige oppgjør
fra flere kilder teller én gang.

### 2.2 Seriekamper mot sluttabellen

Sluttabellen er den eneste kildeførte nevneren arkivet har. Der AaFK står i en tabell,
kan antall spilte kamper sammenlignes med det arkivet faktisk har.

| Periode | Tabellen sier | Arkivet har | Dekning |
|---|---:|---:|---:|
| 1916, 1918, 1920 (kretsserie) | 8 | 2 | 25 % |
| 1952–1963 (landsdelsserien / 2. div.) | 175 | 52 | 30 % |
| 1964–1967 (3. div. Møre) | 56 | 20 | 36 % |
| 1968–1976 (2. div.) | 146 | 32 | 22 % |
| 1977–1979 | 58 | 27 | 47 % |
| 1982–2025, sesonger med kamper | 1 100 | 1 100 | 100 % |

Radene 1964–1979 er regnet etter at de feilplasserte kampene i kapittel 5.2 er lagt
til riktig divisjon. Slik dataene står i dag, viser spørringen 62 av 443.

Sesonger der serien mangler helt:

| Sesong | Nivå | Hva som finnes | Merknad |
|---|---|---|---|
| 1954, 1966, 1968, 1969, 1970, 1971 | 2 og 3 | Sluttabell, 0 seriekamper | 1969 og 1970 har ingen kamper i det hele tatt |
| 1980, 1981 | 3 | 2 og 3 NM-kamper | Ingen sesongfil for serien, ingen tabell |
| 1984 | 3 | 4 NM-kamper | Ingen tabell |
| 1988 | **2** | 2 NM-kamper | Sesongfila sier nivå 3; RSSSF har AaFK som nr. 3 i 2. divisjon avd. B (22 14-3-5 55–35 45) |
| 1994 | 3 | 2 NM-kamper | Sesongfil fra kretsrapporten: nr. 1 av 12, opprykk |
| 1946–1951 | 2 / krets | 18 kamper uten tabell | Nevner ukjent |
| 1915–1940 | krets | 5 kamper | 59 kildeførte kretskamper uten dato |

### 2.3 Cup, Europa og andre offisielle kamper

- **Europa:** 14 av 14.
- **NM:** 213 kamper i 83 år. I 79 av dem slutter rekka med tap eller finale, som den
  skal. Unntakene: 1955 (siste kamp er seier, neste runde mangler), 2019 (se 5.4) og
  2004/2016/2023 som er riktig avgjort på straffer.
- **NM mangler helt** i 1985, 1986, 1987, 1989 og 2010. For 2010 har RSSSF tre kamper:
  Volda–AaFK 0–1 (13.5.), Skarbøvik–AaFK 2–3 (19.5.) og Løv-Ham–AaFK 2–1 (9.6.).
  Før 1982 mangler NM også i 1953, 1956–1960, 1964, 1967, 1969, 1970, 1972–1974 og
  1978; noen av disse årene kan klubben ha røket ut i kretskvalifiseringen, og det bør
  stå som et kildeført «deltok ikke i hovedrunden» framfor et hull.
- **Superfinalen 2010** (Rosenborg–AaFK 3–1, 7. mars 2010) finnes ikke, og
  konkurransen finnes ikke i `data/competitions/`.
- **Kvalifiseringskamper** finnes for 1999, 2008, 2018 og 2025. Sesongnotatene nevner
  kvalifisering mot Falken (1967), Nessegutten (1976) og Neset (1978); bare deler av
  disse er kamper i arkivet.

### 2.4 Treningskamper

203 kamper, svært ujevnt: 1979 har 18 (fra årsberetningen), 2011–2026 har 4–11 i året
(fra FotMob), og **1980–2010 har null**. Årene 1945–1965 har 1–9. Treningskamper er
den delen som aldri blir komplett, men 31 år uten én eneste er et hull i kildevalget,
ikke i historien.

### 2.5 Anslag på hele kampuniverset

Dette er mitt anslag, bygget på tabellene, cuprekkene og tettheten i de kildeførte
oppføringene. Det er ikke kildeført og skal ikke inn i arkivet som tall.

| | Anslått univers | I arkivet | Dekning |
|---|---:|---:|---:|
| Obligatoriske kamper (serie, kvalifisering, NM, Europa) | ca. 2 150–2 250 | 1 513 | ca. 70 % |
| Alle førstelagskamper inkl. trening og lokale turneringer | ca. 3 600–3 900 | 1 716 | ca. 45 % |

Strategidokumentet fra august brukte 2 900 som nevner. Det er for lavt hvis
treningskamper 1980–2010 og kretskampene før krigen regnes med, og for høyt hvis
målet er obligatoriske kamper. Skillet `official_competitive` / `first_team_other`
fra kildekartet bør inn i datamodellen eller i det minste i statusrapporten, slik at
«komplett» kan sies om det første uten å vente på det andre.

## 3. Dybde: hva vi vet om hver kamp

Andel av spilte kamper med feltet fylt:

| Epoke | Kamper | Målhendelser | Oppstilling | Publikum | Dommer | Bane | Pause | Avisreferat (lenke) | Statistikk |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1915–1948 | 105 | 1 % | 0 % | 1 % | 2 % | 5 % | 4 % | 75 % | – |
| 1949–1981 | 218 | 0 % | 2 % | 7 % | 0 % | 12 % | 9 % | 68 % | – |
| 1982–2000 | 396 | 0 % | 0 % | 38 % | 15 % | 18 % | 36 % | 67 % | – |
| 2001–2009 | 296 | 0 % | 0 % | 1 % | 0 % | 2 % | 0 % | 0 % | – |
| 2010–2026 | 701 | 95 % | 79 % | 47 % | 34 % | 79 % | 95 % | 0 % | 43 % |

Av alle 4 162 mål AaFK-kampene før 2010 inneholder, er 7 ført som hendelse.

### Hull inne i den moderne perioden

FotMob-perioden er ikke jevn. Obligatoriske kamper uten feltet:

| Sesong | Kamper | Uten publikum | Uten dommer | Uten statistikk |
|---|---:|---:|---:|---:|
| 2010 | 32 | 32 | 32 | 32 |
| 2011 | 45 | 45 | 45 | 45 |
| 2012 | 38 | 38 | 38 | 38 |
| 2013 | 33 | 18 | 33 | 33 |
| 2014 | 34 | 15 | 34 | 31 |
| 2015 | 33 | 3 | 33 | 3 |
| 2018 | 35 | 31 | 35 | 31 |
| 2019 | 35 | 31 | 35 | 35 |
| 2021 | 33 | 13 | 33 | 16 |
| 2025 | 45 | 17 | 12 | 7 |

I tillegg mangler de 14 første seriekampene i 2010 både hendelser og oppstilling.
Av 589 obligatoriske kamper siden 2010 mangler 262 publikum og 349 dommer. Det er
felt som finnes i offisielle kamprapporter for hver eneste en av dem.

### Bane

1 062 kamper mangler bane. For hjemmekamper er det i stor grad et avledningsspørsmål:
arkivet har hjemmebanene kildeført (Nørvebana, Aksla, Kråmyra, Color Line Stadion),
men 137 av 142 hjemmekamper i 2001–2009 står uten bane. Arkivet har valgt å ikke
avlede uten belegg, og det er riktig for enkeltkamper, men her finnes belegget i
kilder som ikke er brukt.

## 4. Personer, trenere og overganger

| | Dekning |
|---|---|
| Personfiler | 489. Nasjonalitet på 180, posisjon på 208, Wikidata-ID på 51 |
| Spillere fra oppstillinger | 252 ulike, alle 2010–2026 (pluss 4 oppstillinger 1957–1962) |
| Personer med spillerrolle før 2010 | 33, alle 1915–1965 |
| Kamper og mål per spiller | Kan regnes for 2010–2026. Finnes ikke før |
| Fødselsdato, fødested, karriere | Finnes ikke i skjemaet |
| Trenere | 45 kildeførte perioder 1951–2024, sammenhengende. Trener per kamp 2010–2026 |
| Draktnummer | 286, 2016–2026 |
| Overganger | 335 fra 2010 og senere, 5 fra 1950-tallet, **ingen 1960–2009** |
| Verv og organisasjon | 116 styreverv, 94 administrasjon, 113 heder, 132 sportslig apparat |

NB-uttrekket fra medlemsblad og bøker har 6 423 personomtaler koblet til personfiler,
3 365 rollekandidater (999 koblet) og 117 lagoppstillingssignaler. Av de siste er 49
uten sesong og ingen bundet til en kamp. Dette er den største ubrukte personreserven
arkivet allerede eier.

## 5. Kvalitet

### 5.1 Det som holder

- **39 av 40 komplette seriesesonger stemmer eksakt med sluttabellen** på seire,
  uavgjort, tap, mål for og mål mot. Det er en uavhengig kontroll av 1 078 kamper, og
  den er sterkere enn `confidence`-feltet gir inntrykk av.
- Skjemaet validerer, README-tallene stemmer med arkivet, og ingen kamp mangler både
  leverandør og kilde bortsett fra én.
- Skillet mellom kanonisk kamp og kildeført oppføring holder: jeg fant ingen kanoniske
  kamper med gjettet dato (`date_confidence` er `exact` på alle 1 725).
- 780 kamper har sidehenvisning til en trykt kilde, og 494 har lenke til avisside.

### 5.2 Feil: 68 seriekamper og én sesongfil ligger i feil divisjon

Sesongfilene og sluttabellene er riktige. Kampfilene fra medlemsbladinnhøstingen er
byttet om, trolig fordi «2. divisjon» og «3. divisjon» er lest som dagens navn i
stedet for datidens:

| Sesong | Kamper | Ligger i | Skal være | Belegg |
|---|---:|---|---|---|
| 1964 | 5 | `forstedivisjon` | `andredivisjon` | 3. div. Møre, motstandere Hødd, Langevåg, Herd, Braatt, KFK |
| 1967 | 11 | `forstedivisjon` | `andredivisjon` | 3. div. Møre, AaFK nr. 1 |
| 1972–1976 | 32 | `andredivisjon` | `forstedivisjon` | 2. div. avd. A/B, motstandere Frigg, Vålerenga, Moss, Lyn, Bryne |
| 1979 | 20 | `andredivisjon` | `forstedivisjon` | 2. div. avd. B, motstandere Tromsø, Mjølner, Lyn |
| 1988 (sesongfil) | – | `andredivisjon` | `forstedivisjon` | RSSSF: nr. 3 i 2. div. avd. B |

Følgen i dag: Moss–AaFK 8–0 i 1976 vises som en 3.-divisjonskamp, sesongsidene får to
serier, tabellen kobles ikke til kampene, og sesongene framstår som dårligere dekket
enn de er. Rettingen er mekanisk og bør gjøres før noe annet i denne perioden.

### 5.3 Feil: 1996 mangler ti mål

Sesongen står som komplett, og alle 22 kampene er `confirmed`. Kampene summerer til
32–24. Sluttabellen sier 42–23, og tabellen går opp internt (448 mål for og mot i
hele avdelingen). Seire, uavgjort og tap stemmer, så feilen ligger i sifrene i
enkeltresultater fra fotball.no, ikke i utfallene. Kildekartet advarte om nettopp
dette for NFFs eldre importer. Avisreferatene som allerede er lenket for 1996, kan
avgjøre hvilke kamper det gjelder.

Det er også grunn til å gjøre samme kontroll per motstander for de andre
fotball.no-sesongene. Totalsummen kan stemme selv om to kamper har feil som
opphever hverandre.

### 5.4 Mangler i enkeltkamper

- **2019-09-26 AaFK–Viking, NM kvartfinale:** står som 1–1 uten ekstraomganger og
  straffer. RSSSF: 1–1 e.e.o., Viking videre 5–3 på straffer. Dette er grunnen til at
  2019 er den eneste moderne sesongen merket «delvis».
- **NM 2010 og Superfinalen 2010:** fire kamper mangler (se 2.3).
- **Sju sluttabeller 1952–1963** går ikke opp i mål for og mot (avvik 1–12 mål). Det
  kan være kildens egen feil, og da skal det stå som notat. 1959 (242–230) bør sees
  på.

### 5.5 Åpne rapportfunn

Arkivets egne rapporter står med funn som ikke er behandlet:

| Rapport | Funn |
|---|---:|
| `data:duplicates` (mulige dubletter og koblinger blant kildeførte oppføringer) | 108 |
| `data:opponents-unresolved` (motstanderstrenger uten klubb) | 267 forekomster, 129 strenger |
| `data:contradictions` (verv og perioder) | 17 |
| Resultatkonflikter mellom avis og kanonisk kamp | 40 |
| Kildeførte oppføringer uten konkurranse | 1 474 av 2 149 |

### 5.6 `confidence` sier mindre enn det burde

Alle 1 028 kamper fra 2001 og senere står som `probable`, fordi de har én leverandør.
Samtidig er de kontrollert mot sluttabellen. Kampene fra 1945–1948 står som
`confirmed`. En leser som stoler på feltet, tror 1947 er sikrere enn 2023. Enten bør
tabellavstemmingen telle som en bekreftelse, eller så bør feltet forklares på
nettstedet som «antall uavhengige kilder», ikke «sikkerhet».

## 6. Kildene som er påbegynt: hva er tatt ut, og hva står igjen

Rekkefølgen er etter hvor mye som står igjen, ikke etter hvor viktig kilden er.

### 6.1 Sunnmørsposten hos Nasjonalbiblioteket

**Tatt ut.** Datoankret søk er kjørt for 695 kanoniske kamper 1915–1999. 594 har
omtale, 542 er koblet, 455 er komplette. Feltene som er hentet: lenke til referatet,
pause (156), publikum (157), bane (71) og dommer (57).

**Står igjen.**

- **Kampene fra 2000 og senere er ikke kjørt: 1 006 kamper står som `pending`.**
  Ingen av dokumentene sier om det skyldes tilgang, digitalisering eller prioritet.
  Det bør avklares med ett oppslag per tiår før noe annet planlegges for 2001–2009.
- **Målscorere, oppstillinger, bytter og kort hentes ikke.** Tellerne `newGoalscorers`,
  `newLineups` og `newEvents` er 0 etter 455 komplette avisoppslag. Policyen sier at
  artikkelen skal gjennomgås for dette, men det finnes ingen plan for det, og
  blokkeren som er oppgitt er at personer ikke skal opprettes fra tvetydig OCR.
  Avisreferatene er likevel den eneste kilden som har målscorerne for så godt som
  alle kamper 1915–1999. Arkivet har altså funnet sidene, men ikke lest dem.
- 592 kildeførte oppføringer venter på visuell kontroll, 657 har aldri hatt det.
  40 resultatkonflikter mellom avis og kanonisk kamp er ikke avklart.
- Rundt 100 oppføringer som AI-gjennomgangen sa ja til, er ikke kanonisert.
  Søskengruppene (287 grupper, 777 hypoteser) er aldri kjørt mot NB.
- Treffraten faller bakover: 53–68 prosent for 1945–1984, rundt 19 prosent for
  1925–1944 og 0 prosent for 1915–1924. Før 1925 må søket bygges om, ikke kjøres mer.
- Bare 4 av de 455 er faksimilekontrollert.

**Tilgang.** Sunnmørsposten er åpen til og med 1935. Fra 1936 kreves innlogging for
faksimilen, men søkefragmenter og OCR-API svarer også for lukkede årganger, så
automatisert funn og faktauttrekk virker. Det som ikke virker uten innlogging, er at
et menneske ser siden.

**Bare én avis er i bruk.** Hele pipelinen filtrerer på Sunnmørsposten. Andre lokale
aviser og motstandernes aviser er nevnt i kildekartet, men ingen er kjørt. Se 7.2.

### 6.2 AaFKs medlemsblad 1950–1980 og 2003–2004

**Tatt ut.** 1 331 kildeførte oppføringer, 330 koblet til kamp, og 270 kanoniske
kamper har medlemsbladet som kilde. PR #216 alene ga 117 kamper.

**Står igjen.**

- Full løype er bare kjørt for 1950 og 1951. 1953–1958, 1960 og 1961 mangler de to
  siste stegene. Årgangene 1966, 1968–1971, 1978, 1979, 2003 og 2004 har ingen
  kildeførte resultater i det hele tatt.
- 1 001 oppføringer fra bladene er fortsatt uten kamp. De fleste mangler dato.
- 86 kandidater for lagoppstilling eller stall, blant annet 9 for 1959 og 13 for
  2003–2004, er ikke brukt. 2003–2004 er særlig interessant: det er midt i hullet.
- Personlaget: 1 665 rollekandidater, hvorav 504 bare mangler en personfil.
- Bare 22 sider for 1963–1980 er faksimilekontrollert.

### 6.3 Jubileumsbøkene og de andre bøkene

**Tatt ut.** Alle elleve er OCR-kjørt til kandidatlag. Bare 25-årsboka fra 1939 har
kildeførte resultater (422). Resten er brukt til personer og sesongfakta.

**Står igjen.** Dette er den minst utnyttede kilden arkivet har liggende:

| Bok | Kandidater | Kildeførte resultater | Kamper som bruker den |
|---|---:|---:|---:|
| Tango siden 1914 (2013) | 560 | 0 | 3 |
| 50 år (1964) | 414 | 0 | 0 |
| 90 år (2004) | 265 | 0 | 4 |
| Opp fra myra (2002) | 171 | 0 | 28 |
| Vi er 75 år (1989) | 115 | 0 | 0 |
| Vi er 80 år (1994) | 103 | 0 | 0 |
| Cupminner (2009) | 28 | 0 | 1 |
| 35 år (1950) | 0 sider behandlet | 0 | 0 |

Jubileumsbøker inneholder som regel det arkivet mangler mest: spilleroversikter med
kamper og mål, sesong-for-sesong-oppsummeringer og toppscorerlister. De sju passene
som kildeprofilen krever, er ikke kjørt for noen av dem. «Tango siden 1914» og
«90 år» bør leses i faksimile med ett formål: en spillerliste for hele historien og
en serietabell for hvert år.

### 6.4 NFF Fotballdata (fotball.no)

**Tatt ut.** Runde, dato, lag og resultat for 14 sesonger 1982–2000, pluss
sluttabeller. Sidene er lagret for hånd fra nettleser fordi NFF forbyr roboter.
Bane og klokkeslett er bevisst utelatt.

**Står igjen.** Alt som gjør kilden verdifull. Kildekartet påviste detaljerte
kampsider fra 1996–1998 og rike kampsider fra 2001/02 med oppstilling, mål, kort,
bytter, dommer og publikum. Ingenting av dette er brukt. Sesongene 1984, 1988 og
1994 er ikke forsøkt, og det er ikke dokumentert hvorfor. For 2001–2009 er dette den
offisielle kilden til nesten alt som mangler. Rettighetsstatus: `blocked` for
automatikk, risiko akseptert for et avgrenset uttrekk, ingen avtale forespurt.

### 6.5 Sunnmøre Fotballkrets

**Tatt ut.** Alle 74 årsrapporter 1952–2025 er gjennomgått for A-laget: 224
kildeførte resultater, 143 koblet, sesongfakta og tabeller. Dette er den eneste
kilden med uttrykkelig tillatelse.

**Står igjen.** Kretsen tilbød i august innsyn i protokoller fra 1927 og gamle
dommerkort på kretskontoret. Det er ikke fulgt opp. Protokollene er den eneste kjente
primærkilden for kretsseriene før krigen, og dommerkortene kan ha oppstillinger og
målscorere for 1990-tallet. Kandidatindeksen for personer, dommere og verv
(276 sider) er ikke behandlet.

### 6.6 NFF-årbøkene

**Tatt ut.** 1914–1935: 157 kildeførte resultater. 1925–1934 er lest side for side.

**Står igjen.** 1946–1955 har 1 214 OCR-kandidater på 374 sider, ingen visuelt
kontrollert, batchen står som blokkert på tilgang. 1936–1945 er tilgangsbegrenset.
Etter 1955 er ingenting katalogisert. Årbøkene gir tabeller og NM-resultater, sjelden
dato, så verdien er som nevner og kontroll.

### 6.7 RSSSF

**Tatt ut.** 470 kamper, og eneste kilde for 2001–2009.

**Står igjen.** Dekningskartet for 1914–1979 fant 68 AaFK-kamper på 40 sider, og 27
sider står til kontroll, blant dem sider med kamplister for 1952–1957 og 1963–1979.
Om de er importert, er ikke målt. RSSSF har ikke målscorere, publikum eller
oppstillinger i hovedsidene, så dybde kommer ikke herfra. Tillatelse er forespurt
3. august uten svar.

### 6.8 FotMob

**Tatt ut.** 695 kamper 2010–2026.

**Står igjen.** Lite. Historikken starter 4. juli 2010, så første halvdel av 2010 kan
ikke hentes. Publikum og dommer mangler i kilden for 2010–2015, 2018, 2019 og 2021,
ikke i innhøstingen. 19 treningskamper 2011–2013 venter på bekreftelse. FotMob er
tømt; hullene i 2010–2026 må fylles fra en annen kilde.

### 6.9 Wikipedia, Wikidata og aafk.no

340 overganger 2010–2026 er hentet via engelsk Wikipedias overgangslister, med
fotnotene som kilde. Wikidata brukes bare til ID-er (51 av 489 personer). Fra
aafk.no er leder-, heders- og banehistorikken strukturert. Organisasjonsdataene har
sitt største hull i 1994–2002.

