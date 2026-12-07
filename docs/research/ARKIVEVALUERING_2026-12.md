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
   og én sesongfil ligger i feil divisjon, sluttabellen for 1996 har gale måltall,
   NM 2010 og Superfinalen 2010 mangler, og kvartfinalen i 2019 mangler ekstraomganger og
   straffer. Se kapittel 5.
7. **Fortellingslaget er tomt.** 0 egne kampreferat. 494 kamper har lenke til
   avisreferat hos Nasjonalbiblioteket, ingen etter 1999.
8. **Det meste som mangler, finnes i kilder som er åpne eller allerede i bruk.**
   RSSSF har hele 1994-sesongen og målscorere og publikum for toppseriekampene
   2003–2009. fotball.no har begge lags oppstilling for 1997–1998 og 2001–2009.
   Kristiansund-avisa Tidens Krav er fritt tilgjengelig hos Nasjonalbiblioteket for
   1945–2011. Avisreferatene arkivet allerede har funnet, er ikke lest for
   målscorere. Kapittel 8 setter dette i rekkefølge.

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
| 1980, 1981 | 3 | 2 og 3 NM-kamper | Ingen sesongfil for serien. RSSSF har tabellen (3. div. avd. E, 22 kamper) |
| 1984 | 3 | 4 NM-kamper | RSSSF har tabellen (3. div. avd. D, 22 kamper) |
| 1988 | **2** | 2 NM-kamper | Sesongfila sier nivå 3; RSSSF har AaFK som nr. 3 i 2. divisjon avd. B (22 14-3-5 55–35 45) |
| 1994 | 3 | 2 NM-kamper | RSSSF har alle 22 kampene med dato og resultat. Se 7.1 |
| 1946–1951 | 2 / krets | 18 kamper uten tabell | RSSSF har tabeller for Norgesserien 1937–1948 og kretsserien 1949–1951 (10 kamper per sesong); ikke hentet |
| 1915–1940 | krets | 5 kamper | 59 kildeførte kretskamper uten dato |

### 2.3 Cup, Europa og andre offisielle kamper

- **Europa:** 14 av 14.
- **NM:** 213 kamper i 82 år. I 76 av dem slutter rekka med tap eller finale, som den
  skal, og i tre til (2004, 2016, 2023) med tap på straffer. 2026 pågår. To står
  åpne: 1955 (siste kamp er seier, neste runde mangler) og 2019 (se 5.4).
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

### 5.3 Feil: sluttabellen for 1996 har gale måltall

Kampene summerer til 32–24 for AaFK. Tabellen arkivet hentet fra fotball.no sa 42–23.
Kontroll mot RSSSF kamp for kamp viser at **kampene er riktige og tabellen feil**:
RSSSF har de samme 22 resultatene og oppgir 32–24 i sin tabell. fotball.no-tabellen
har også feil for Bryne (44–51 mot RSSSFs 45–41). At avdelingen likevel gikk opp i sum
(448 mål for og mot), var en tilfeldighet. Kildekartet advarte om feil i NFFs eldre
importer, og her traff det tabellen, ikke kampene.

Samme kontroll er kjørt for de andre fotball.no-sesongene RSSSF har enkeltresultater
for: 1991, 1992, 1993, 1995, 1999 og 2000. Alle resultatene stemmer. Eneste avvik er
datoen for AaFK–Åsane i 1996 (arkivet 1. september, RSSSF 31. august), og at RSSSF
mangler én kamp i 1992. For 1982–1990 har RSSSF bare tabeller, så der er
tabellsummen fortsatt eneste kontroll.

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

## 7. Kilder som ikke er i bruk

Alt i 7.1 er stikkprøvd med oppslag 6. desember 2026. Der noe ikke lot seg hente,
står det.

### 7.1 For 1980–2026: strukturerte kilder

**RSSSFs rundestatistikk.** Arkivet henter i dag bare hovedsidene (`Premier.html`,
`First.html`, `Cup.html`). Hver toppserierunde har i tillegg en egen statistikkside,
`rsssf.no/{år}/{runde}s`, som ikke er i bruk. Stikkprøve, AaFK–Molde 2005: pause,
bane, publikum 10 775, fem mål med navn og minutt, gule kort. Ikke dommer, ikke
oppstilling. Sidene finnes også for 2011. Cupen har tilsvarende filer fra 3. eller
4. runde (`3cup`, `4cup`, `qcup`, `scup`, `fcup`); finalen 2009 har begge
oppstillinger, bytter, straffer, dommer og 25 109 tilskuere.

- Dekker: Tippeligaen 2003, 2005, 2007, 2008, 2009 (130 kamper i hullet) og
  toppseriesesongene fra 2010, der FotMob mangler publikum (2010–2014).
- Dekker ikke: 1. divisjon. Sidene for 2001, 2002, 2004 og 2006 har bare resultat.
- Samme leverandør og samme rettighetsbeslutning som i dag. Dette er den billigste
  dybden arkivet kan hente.

**RSSSF 1994.** `rsssf.no/1994/Second5.html` har alle 22 runder i 2. divisjon avd. 5
med dato og resultat, og sluttabellen (22 17-3-2 94–26 54, opprykk). Hele den
manglende 1994-sesongen kan føres inn fra én side. For 1980, 1981, 1984 og 1988 har
RSSSF bare tabeller.

**fotball.no, kampsidene.** Stikkprøvene viser hvor de rike sidene begynner:

| År og turnering | Oppstilling og hendelser | Publikum | Dommer |
|---|---|---|---|
| 1990, 2. div. | Nei | Nei | Nei |
| 1996, 1. div. | Nei | Ja | Ja |
| 1997 og 1998, 1. div. | Ja | Ja | Ja |
| 2000, 2. div. | Nei | Nei | Ja |
| 2001, 1. div. | Ja | Nei | Ja |
| 2003 og 2009, Tippeligaen | Ja | Ja | Ja |
| 2004, NM | Ja | Ja | Ja |
| 2006, 1. div. | Ja | Ja | Ja |

Begge lags oppstilling, bytter, kort og mål med minutt finnes altså for 1997–1998 og
2001–2009, på nivå 1 og 2 og i cupen. Det er rundt 350 kamper, og det er den eneste
verifiserte åpne kilden med oppstillinger for 1. divisjon 2001, 2002, 2004 og 2006.
Hendelsene er stedvis rotete (fire målføringer i en 2–1-kamp, kort i minutt 0), så de
må avstemmes mot resultatet. 1. divisjon 2002 og 2004 og Tippeligaen 2005, 2007 og
2008 er ikke stikkprøvd, men ligger mellom sesonger som er det. Turneringen for 1988
(`fiksId=83041`) er tom, og det er derfor 1988 mangler.

Rettighetene er som før: robots.txt stenger for ukjente roboter, vilkårene krever
avtale. Arkivet har allerede hentet 14 sesonger herfra for hånd under akseptert
risiko. Å be NFF om et engangsuttrekk for lag 15 er fortsatt det ryddige sporet, og
nå kan forespørselen være presis: kampfakta for 1997–2009.

**Italiensk Wikipedia.** `it.wikipedia.org` har sesongartikler for AaFK for 16
sesonger, 2005–2020. De fleste fører hver obligatoriske kamp i en mal med dato, bane,
publikum, dommer og mål med minutt. Ingen oppstillinger. Lisensen er CC BY-SA, og
arkivet bruker allerede Wikipedia for fakta. Dekningen er ikke jevn, og det viste seg
først da artiklene ble lest én for én: **2006 har bare stallen og ingen kamper**, og
2018 har ni kamper. 2005, 2007–2017, 2019 og 2020 har hele sesongen. Engelsk Wikipedia
har sesongartikler for 2012–2017, 2020, 2022, 2023, 2025 og 2026. Norsk Wikipedia har
ingen.

Artiklene har også stallen for hvert år med draktnummer, nasjonalitet og posisjon,
også for 2006. Det er den raskeste kilden til sesongstaller for 2005–2009.

**Wikidata.** 172 spillere er knyttet til AaFK med «medlem av idrettslag»: 159 med
startår, 118 med sluttår, 111 med antall kamper og 109 med antall mål. CC0. Arkivet
bruker Wikidata bare til ID-er i dag. Dette er den raskeste veien til et
spillerregister for 1990–2009, med forbehold om at tallene er ukontrollerte.

**Motstanderklubbenes historikksider.** Tre er åpne og har kampsider mot AaFK:

| Side | Dekning mot AaFK | Gir for AaFK |
|---|---|---|
| lynhistorie.no | 29 kamper 1970–2025, bl.a. 1979, 1983, 1987, 1998, 2003–2009 | Publikum, dommer, pause, **AaFKs målscorere med minutt**, AaFK-kort |
| statistikk.til.no | Sesonger fra 1921; 2002 og 2003 kontrollert | Publikum, dommer, pause. Ikke AaFKs målscorere |
| statistikk.rbk.no | 41 kamper fra 1961 | Publikum, pause. Ikke dommer |

Lyn-sida er den eneste verifiserte kilden med AaFK-målscorere for kamper på 1980- og
1990-tallet. Tilsvarende sider ble ikke funnet for Brann, Viking, Molde, Glimt,
Lillestrøm, Vålerenga, Start, Odd, Sogndal, HamKam, Strømsgodset, Bryne, Hødd eller
Stabæk. Moss (kraakenytt.no) har bane og publikum fra 1976.

**NIFS.** Full kampside for 2005 (begge oppstillinger med draktnummer, bytter, kort,
publikum, dommer), mål og publikum for 2003, bare resultat for 1. divisjon 2001 og
2004 og for 1990-tallet. robots.txt stenger alt. NIFS er altså ikke bedre enn
fotball.no for hullet, og dårligere på rettigheter. Verdien ligger i en eventuell
NTB-avtale, ikke i sidene.

**Ikke tilgjengelig eller uten verdi.** altomfotball.no er nede og videresender til
TV 2. worldfootball.net, FBref, Transfermarkt, playmakerstats og footballdatabase.eu
avviste maskinoppslag. football-data.co.uk har bare resultat og odds fra 2012.
eliteserien.no og obos-ligaen.no har ikke noe åpent arkiv. Internet Archive har
kopier av aafk.no fra 2004, 2006 og 2010 og av stormen.no fra 2007, men innholdet
kunne ikke leses fra dette miljøet. Det bør sjekkes fra en vanlig nettleser: gamle
aafk.no hadde trolig kampreferat og spillerstatistikk for 2004–2010.

**Fortsatt uten åpen kilde.** Enkeltresultater for 3. divisjon 1980, 1981 og 1984 og
2. divisjon 1988, og oppstillinger før 1997. Det er avis- og kretsarkivstoff.

### 7.2 For 1914–2000: aviser utenom Sunnmørsposten

Tilgangsnivået er lest fra NBs katalog-API per utgave. Jeg har selv kontrollert
Tidens Krav 1988 (72 utgaver nevner Aalesund april–oktober, alle åpne) og
Sunnmørsposten 2005 (digitalisert, ikke åpen). Resten er fra kartleggingen samme dag.
Innholdet i treffene er ikke lest: at avisa nevner Aalesund, er ikke det samme som at
den har kampreferatet.

**Sunnmørsposten er digitalisert til 2026.** Den er åpen 1914–1935 (som
Søndmørsposten til 1926) og lukket etterpå. Søk og OCR-API virker likevel, og det er
slik 1980–1999 ble kjørt. Det er derfor ingen teknisk grunn til at 2000–2009 står
urørt.

**Ingen Ålesund-avis er åpen etter 1935.** Sunnmøre Arbeideravis (1932–1985) er den
viktigste andre lokalavisa og ville gitt et uavhengig referat av de fleste
hjemmekamper, men den er lukket som Sunnmørsposten. Den er like fullt søkbar på samme
måte og bør inn i pipelinen som tittel nummer to.

**Aviser som er åpne langt etter 1935:**

| Avis | Åpent tilgjengelig | Relevant for |
|---|---|---|
| Tidens Krav (Kristiansund) | 1927–1939, 1945–2011 | Alle Møre-avdelinger, kamper mot KFK, Clausenengen, Averøy, Sunndal; 1980, 1981, 1984, 1988, 1994 |
| Romsdalsposten (Kristiansund) | 1931–1942, 1945–1948, 1973–1986 | 1936–1942, 1980, 1981, 1984 |
| Arbeiderbladet (Oslo) | 1923–1940, 1945–1997 | Resultatspalter, NM, 2. divisjon 1968–1976, 1979 og 1988 |
| Nationen | 1918–2011 | Resultatspalter |
| Fjordenes Tidende (Måløy), Fjordingen (Stryn), Aura Avis (Sunndal) | Hele etterkrigstida | Kamper mot lag fra Nordfjord og Nordmøre |
| Bergens Arbeiderblad | 1945–1992 | Bortekamper på Vestlandet |
| Hamar Arbeiderblad, Fremtiden, Nordlandsposten, Fremover, Tromsø m.fl. | Varierer | Bortekamper i 2. divisjon 1968–1988 |
| Søndmørsposten, Møre Arbeiderblad, Møre Social-Demokrat, Møre Tidend, Idrettsliv | 1914–1935 | Kretskampene før krigen |

Romsdals Budstikke er lukket etter 1935. Aftenposten, VG, Dagbladet, Adresseavisen og
Bergens Tidende er bare åpne i bibliotek.

Dette betyr tre ting:

1. **Åpne aviser kan leses av alle.** Den visuelle kontrollen som stopper opp i dag
   (592 saker i kø, 4 faksimilekontrollerte referat), krever innlogging for
   Sunnmørsposten. For en kamp som også står i Tidens Krav eller Arbeiderbladet, kan
   en bidragsyter åpne siden uten noe. Community-køen bør foretrekke åpne aviser der
   de finnes.
2. **Åpne aviser kan lagres i fulltekst.** Arkivets egen regel tillater det for
   utgaver NB slipper alle inn til. Da kan målscorere og oppstillinger kontrolleres
   mot lagret tekst, ikke bare mot et flyktig API-svar.
3. **Sesongene uten seriekamper har en åpen avis.** Sluttabellene viser hvem AaFK
   møtte: i 1980 og 1981 (avdeling E) lag fra Møre og Trøndelag, i 1984 (avdeling D)
   lag fra Sunnmøre og Hordaland, i 1988 (2. divisjon avdeling B) lag fra Nord-Norge,
   Trøndelag og Østlandet. Tidens Krav dekker de to første, Bergens Arbeiderblad
   1984 og Arbeiderbladet 1988. Kamplista for disse fire sesongene (88 kamper) kan
   trolig bygges uten Sunnmørsposten, og så berikes derfra.

Pipelinen filtrerer i dag på én tittel. Å gjøre tittelen til en parameter med en
liste per periode og motstander er forutsetningen for alt i dette avsnittet.

### 7.3 Bøker, årbøker og arkiv

- **NFF-årbok** er digitalisert nesten sammenhengende til 2004 (1948–1980, og spredt
  videre). Åpen bare til 1935. Arkivet har katalogisert til 1955.
- **Oppslagsverk i Bokhylla** (norsk IP): Norsk fotball-leksikon (1999), Cupen
  1902–1999, Norges fotball-leksikon (1947/48), Oppslagsbok om norsk fotball (2000).
  Cupboka er en kontroll for alle NM-kamper til 1999.
- **Nye resultatverk, bare i NBs lokaler:** «Norsk serie og cup» for 1972–1978
  (Lunde Nilsen og Fagerli, 2023–24) og «Alt om NM 1902–1924» (2025). De dekker
  nøyaktig de årene der arkivet har tabell, men ikke kamper. Verdt et bibliotekbesøk
  eller et kjøp.
- **Naboklubbenes jubileumsbøker i Bokhylla:** Kristiansund FK (1932, 1962), Herd
  (1957, 1982), Hødd (1994), Hareid, Stranda (1965), Volda (1999) og Sunnmøre
  Fotballkrets 50 år (1964). Slike bøker har ofte kamplister mot AaFK.
- **AaFK hos NB:** medlemsbladet finnes også for 2002 (arkivet har 2003–2004).
  Supporterbladet Blåblekka 2005–2007 er bare tilgjengelig i NBs lokaler. Det finnes
  ikke noe medlemsblad 1981–2001 og ingen serie med kampprogram.
- **Arkivportalen** har ingen arkiv etter AaFK, kretsen eller idrettsrådet. Klubbens
  og kretsens protokoller ligger altså hos dem selv, ukatalogisert.
- **Romsdalsmuseet** har Molde FKs arkiv med kampprogram per kamp 1954–2008, blant
  annet Molde–Ålesund 27. august 1972 og 2. september 1979 og AaFK–Molde 2005 og
  2008. Ikke digitalisert. Kampprogram har som regel begge lags tropper.
- **NB radio** har åpne Radiosporten-opptak med AaFK for 1995–1998, 2001–2003 og
  2009–2013. NRK har cupfinalen 2011. Dette er stoff for fortellingslaget.
- **Internet Archive** har aafk.no fra desember 1998 og framover. Innholdet er ikke
  sett, men dette er den mest sannsynlige kilden til klubbens egne kampreferat og
  spillerstatistikk for 2001–2010, og til treningskampene som mangler.

## 8. Veien til et så komplett arkiv som mulig

Rekkefølgen er etter utbytte per arbeidstime. Tallene på utbytte er mine anslag.

### Steg 0: Rett det som er feil

Ingen ny kilde trengs. Alt er funnet i kapittel 5.

- Flytt 68 seriekamper og 1988-sesongfila til riktig divisjon.
- Rett måltallene i 1996-tabellen etter RSSSF.
- Før inn ekstraomganger og straffer i kvartfinalen 2019.
- Gå gjennom de 108 dublettfunnene og de 40 resultatkonfliktene.
- Kontroller fotball.no-sesongene 1982–1990 per motstander mot avisreferatene. For
  1991–2000 er det gjort mot RSSSF uten funn.

### Steg 1: Hent det RSSSF har og arkivet ikke har tatt

Samme kilde, samme rettighetsbeslutning, åpen robots.txt.

| Hva | Utbytte |
|---|---|
| 1994-sesongen fra `Second5.html` | 22 nye seriekamper, sesongen blir komplett |
| NM 2010 | 3 nye kamper |
| Rundestatistikk Tippeligaen 2003, 2005, 2007–2009 | Målscorere, publikum, pause og bane for 130 kamper |
| Rundestatistikk 2010–2014 | Publikum for 118 seriekamper der FotMob er tom |
| Cupfilene 1999–2009 | Målscorere og publikum fra 3. eller 4. runde; finalen 2009 med oppstillinger |
| Tabeller 1937–1951, 1980, 1981, 1984, 1988 | Kildeført nevner for sesongene som mangler en |

Legg samtidig til Superfinalen som konkurranse og før inn 2010-kampen.

### Steg 2: Fyll 2001–2009 og 1997–1998

To kilder som utfyller hverandre:

- **fotball.no** for oppstillinger, bytter, kort, dommer og publikum, rundt 350
  kamper. Send NFF en konkret forespørsel om engangsuttrekk for lag 15, 1997–2009.
  Blir det ikke svar, er alternativet det arkivet allerede har gjort for 14 sesonger:
  lagre sidene for hånd. Det er en eierbeslutning, ikke en teknisk.
- **Italiensk Wikipedia** for publikum og dommer 2005 og 2007–2020, de tidlige
  cuprundene og staller per sesong. Fri lisens, ingen avklaring nødvendig. Den har
  ikke kampene for 2006, så den hjelper ikke på 1. divisjon.
- **Sunnmørsposten 2000–2009** gjennom pipelinen som alt finnes, for referatlenker og
  som uavhengig kontroll av fotball.no-hendelsene, som er rotete.

Etter steg 1 og 2 er 2001–2009 løftet fra den tynneste til en av de best
dokumenterte periodene, og `confidence` kan settes på grunnlag av to kilder.

### Steg 3: Bygg spillerregisteret før avisene leses

Arkivet henter ikke målscorere fra avis fordi personer ikke skal opprettes fra
tvetydig OCR. Den regelen er riktig, og løsningen er å snu rekkefølgen: har arkivet en
kildeført stall per sesong, er et navn i et referat et oppslag i en lukket liste på
25 navn, ikke en ny identitet.

Kilder til stallene, i denne rekkefølgen:

1. «Tango siden 1914» og «90 år», lest i faksimile for spilleroversikter.
2. De 86 lagoppstillings- og stallkandidatene i medlemsbladene.
3. Wikidata (172 spillere med periode) og Wikipedias spillertabeller 2005–2020.
4. fotball.no-oppstillingene fra steg 2, som gir stallene 1997–2009 direkte.

Skjemaet bør samtidig få fødselsdato og en sesongstall som eget objekt
(`squads/{år}.yaml`), slik at en spiller kan høre til en sesong uten å stå i en
oppstilling.

### Steg 4: Les avisreferatene

Med stallene på plass:

- Gå tilbake til de 455 komplette avisoppslagene 1915–1999 og hent målscorere, og
  AaFKs oppstilling der den er trykt. Dette er det største enkeltløftet i dybde for
  hele perioden før 1997. AaFK scoret 703 mål i 1982–2000, og ingen av dem har
  målscorer i arkivet.
- Gjør avistittel til en parameter. Legg til Sunnmøre Arbeideravis (1945–1985) som
  andre lokalavis og de åpne avisene i 7.2 etter periode og motstander.
- La community-køen peke på åpne aviser når kampen står i en.
- Bruk lynhistorie.no, statistikk.til.no og statistikk.rbk.no som kontroll for
  kampene mot de tre klubbene.

### Steg 5: Kamplista 1949–1981

Mål: alle seriekamper tabellene sier ble spilt. Det mangler rundt 370.

- 1980, 1981, 1984 og 1988: bygg lista fra Tidens Krav, Romsdalsposten, Bergens
  Arbeiderblad og Arbeiderbladet (88 kamper), berik fra Sunnmørsposten.
- 1968–1976 og 1979: Arbeiderbladets resultatspalter gir dato og resultat for
  2. divisjon. «Norsk serie og cup 1972–1978» gir fasit for sju av årene.
- 1952–1967: fullfør medlemsbladløypa for årgangene som mangler steg, og kjør de 592
  ventende sakene gjennom visuell kontroll. Treffraten her er 53–68 prosent.
- Ta imot kretsens tilbud om protokoller og dommerkort. Det har stått ubesvart siden
  august, og det er den eneste primærkilden ingen andre har.

### Steg 6: Før 1949

Her er taket lavest og arbeidet mest manuelt.

- Alle aviser er åpne til 1935. Det gjør 1914–1935 til en periode der frivillige kan
  gjøre hele jobben uten tilgangshinder: 441 kildeførte oppføringer venter på dato.
- Søket må bygges om før det kjøres mer. Treffraten er 0 prosent for 1915–1924.
  Sekvensiell lesing av mandagsavisene i sesongen er mer realistisk enn datoløst søk
  når avisa er åpen og sesongen er kort.
- Legg til de andre åpne Ålesund-bladene (Møre Arbeiderblad 1923–1931, Møre
  Social-Demokrat 1924–1931) som uavhengig kilde.
- 1936–1948 har bare lukkede lokalaviser. Romsdalsposten (åpen 1931–1942 og
  1945–1948) og Arbeiderbladet er inngangen.

### Parallelt: henvendelser

Ingen av stegene over venter på disse, men hver av dem kan erstatte mye arbeid.

| Til | Be om | Erstatter |
|---|---|---|
| NFF | Engangsuttrekk av kampfakta for lag 15, 1997–2009 | Manuell lagring i steg 2 |
| AaFK Historisk Arkiv | Den interne statistikkdatabasen klubben har omtalt, kampprogram, protokoller | Store deler av steg 3 og 5 |
| Sunnmøre Fotballkrets | Avtale tid for protokollene fra 1927 og dommerkortene | Deler av steg 5 og 6 |
| NTB | Dekningsmatrise for NIFS før 2002 | Avklarer om 1982–1996 har en strukturert kilde |
| RSSSF | Purring på tillatelsen fra august | Rydder rettighetsstatus for 470 kamper og steg 1 |
| Romsdalsmuseet | Kopi av kampprogram for Molde–AaFK-kampene | Oppstillinger for derbyene 1954–2000 |
| Polaris / Sunnmørsposten | Metadata og lenker for AaFK-saker fra 2004 | Referatlenker for 2004–2026 |

### Fortellingen

0 kampreferat er ikke et kildeproblem. Statusdokumentet anbefaler noen få ikoniske
kamper gjort komplette, og det står seg. Etter steg 1 er cupfinalen 2009 den første
kampen før 2010 med oppstillinger, mål, straffer, dommer og publikum, og NB har
radioopptak fra perioden. Den bør være nummer én.

## 9. Hva som er oppnåelig

Mine anslag, ikke mål arkivet bør love.

| Epoke | I dag | Oppnåelig | Hva som setter taket |
|---|---|---|---|
| 2010–2026 | Komplett kampliste, 95 % hendelser, 47 % publikum | Nær 100 % på alt unntatt statistikk | Kampstatistikk for 2010–2013 og 2018–2019 finnes ikke åpent |
| 2001–2009 | Bare resultat | Oppstilling og mål for over 90 % | Rettighetsavklaring med NFF |
| 1997–1998 | Resultat, noe publikum | Som 2001–2009 | Samme |
| 1982–1996, 1999–2000 | Resultat, 38 % publikum | Kampliste 100 %, målscorere 70–80 %, AaFKs oppstilling for kanskje halvparten | Hva avisene trykket; visuell kontroll krever tilgang |
| 1949–1981 | 29 % av seriekampene | Serie og NM over 90 %, målscorere for rundt halvparten | Arbeidstid. Kildene finnes |
| 1914–1948 | 105 kamper | NM komplett, kretsserien 60–70 % | Kretsens protokoller, og at aviser manglet stoff |
| Treningskamper | 203 | Aldri komplett | Mange er ikke dokumentert noe sted |

Det som bør måles underveis, er ikke antall kamper, men andelen av en kildeført
nevner. Sesongfilene bør få forventet antall kamper fra RSSSF-tabellene for alle år
(steg 1), slik at dekningen regnes ut per sesong i stedet for å anslås, og
`/mangler` kan vise «1973: 4 av 18 seriekamper» som en konkret oppgave.

## 10. Metode og forbehold

- Kapittel 2–5 er spørringer mot databasen bygget fra `data/` og arkivets egne
  rapporter (`validate`, `duplicates`, `contradictions`, `uncertain`,
  `opponents-unresolved`). Feilene i 5.2–5.4 er kontrollert mot RSSSF og Wikipedia.
- Kapittel 6 bygger på dekningsnotatene i `docs/` og statusfilene i
  `data/discovery/` og `data/harvests/`.
- Kapittel 7 bygger på stikkprøver, ikke på full gjennomgang. Der en sesong ikke er
  prøvd, står det. Internet Archive, Transfermarkt, worldfootball.net, FBref og
  DigitaltMuseum kunne ikke leses fra miljøet evalueringen ble kjørt i.
- At en avis er søkbar og nevner Aalesund, er verifisert. At den har referat,
  målscorere eller oppstilling for en gitt kamp, er ikke verifisert for noen av de
  nye titlene. Steg 4 og 5 bør derfor begynne med en pilot på én sesong.
- Dette er ikke en juridisk vurdering. fotball.no og NIFS har de samme
  begrensningene som kildekartet beskriver.

## 11. Oppfølging samme dag: steg 0 og steg 1

Steg 0 og det meste av steg 1 er gjennomført på grenen evalueringen ligger på.

| Hva | Resultat |
|---|---|
| Feil divisjon | 68 seriekamper flyttet, fire kvalifiseringskamper ført som kvalifisering, sesongfila for 1988 rettet |
| 1996 | Tabellen rettet etter RSSSF. Kampene var riktige |
| NM-kvartfinalen 2019 | Ekstraomganger og 3–5 på straffer ført inn. 2019 er komplett |
| 1994 | 22 seriekamper og sluttabell. Sesongen er komplett |
| NM 2010 og Superfinalen 2010 | Fire kamper ført inn |
| Sluttabeller | 1980, 1981, 1984 og 1988: 22 kamper hver som nevner |
| Tippeligaen 2003, 2005, 2007–2009 | 134 kamper med målscorere, pause, tilskuertall og bane; dommer fra 2007 |
| Toppserien 2010–2015 | Tilskuertall og dommer for 179 kamper; mål og pause for de 14 første i 2010 |
| NM 2001–2009 | 22 kamper fra 3. runde beriket. Cupfinalen 2009 har oppstillinger, bytter og kort |

Tallene som flyttet seg:

| | Før | Etter |
|---|---:|---:|
| Kamper i arkivet | 1 725 | 1 751 |
| Komplette sesonger | 40 | 42 |
| Mål før 2010 med målscorer | 7 | 464 |
| 2001–2009: kamper med tilskuertall | 4 av 296 | 156 av 296 |
| 2001–2009: kamper med målhendelser | 1 av 296 | 149 av 296 |
| Obligatoriske kamper siden 2010 uten tilskuertall | 262 | 148 |
| Obligatoriske kamper siden 2010 uten dommer | 349 | 173 |

Det som står igjen av steg 1:

- **Tabellene 1937–1951.** RSSSF har dem, men Norgesserien gikk over to kalenderår og
  var øverste nivå. Arkivet har ingen konkurranse for den, og kampene fra 1946–1948
  ligger i dag under `forstedivisjon`. Det må avgjøres hvordan dette skal modelleres
  før tabellene hentes.
- **1. divisjon 2001, 2002, 2004 og 2006.** 120 kamper har fortsatt bare resultat.
  RSSSF har ikke mer. Dette er steg 2.

Kjøringene meldte funn som ikke er rettet, fordi de krever en vurdering:

- AaFK–Molde 18. oktober 2003 har 11 000 tilskuere i arkivet (fra klubbens
  historieside, merket som omtrentlig der) og 9 667 hos RSSSF.
- Stabæk–AaFK 25. mars 2012 har Fornebu Arena i arkivet og Nadderud hos RSSSF.
- Flere baner finnes under to eller tre ID-er: `fosshaugane-stadion` og
  `fosshaugane-campus`; `sor-arena`, `soer-arena` og `sparebanken-sor-arena`;
  `mjoendalen-stadion` og `isachsen-stadion`.
- Dommernavn fra FotMob står uten æ, ø og å i 2016 og 2017 («Doevle», «Eskaas»,
  «Hafsaas»). Det gjelder trolig alle FotMob-sesongene.
- Cupfinalen 2009 står med `neutralVenue: false` på Ullevaal.
- Fredrikstad–AaFK 27. august 2012 ble ikke funnet på RSSSFs rundesider.

Bevaringsvernet godtar ikke flyttingen av de 68 kampene før unntakene i
`data/preservation-exceptions.yaml` står på `main`. Unntakene ligger i en egen commit,
slik at de kan godkjennes først.

## 12. Oppfølging: steg 2 så langt

Steg 2 var å fylle 2001–2009. Det viste seg at 1. divisjon 2001, 2002, 2004 og 2006
ikke har noen åpen, strukturert kilde: RSSSF har bare resultatene, italiensk Wikipedia
har ikke kampene for 2006 og ingen artikler før 2005, og fotball.no er sperret for
automatisk henting i arkivets egen kildefil. De 120 kampene kan derfor bare berikes
tre veier: NFF sier ja til et uttrekk, sidene lagres for hånd som før, eller
Sunnmørsposten leses gjennom løypa som finnes.

Det som er gjort:

| Hva | Resultat |
|---|---|
| Italiensk Wikipedia, 2005 og 2007–2020 | 151 kamper beriket: dommer i 2005, tilskuertall og dommer i 2019, tidlige cuprunder |
| Obligatoriske kamper siden 2010 uten tilskuertall | 148 → 92 |
| Obligatoriske kamper siden 2010 uten dommer | 173 → 93 |
| Kildeuenighet ført i `conflicts[]` | 40 uavgjorte: ulike dommere eller tilskuertall hos RSSSF, FotMob og Wikipedia |

Uenigheten er et funn i seg selv. RSSSF og Wikipedia oppgir ulik dommer for 14 kamper
i 2007–2015, og tilskuertallene skiller seg med noen få i rundt 20. Arkivet har ikke
valgt side. Avisreferatene kan avgjøre de fleste.

Wikipedia-kildene har egne feil: i noen kamper står målscorerne på feil lag, og én
kamp (AaFK–Rosenborg 2005) har tilskuertallet fra bortekampen. Kommandoen bruker
derfor bare målene når de gir resultatet, og overskriver aldri.

## 13. Oppfølging: avisene, og veien som åpnet seg

**Sunnmørsposten-løypa virker ikke lenger.** Avissøket ble kjørt for alle 309 kampene i
2000–2009 og fant en kandidatutgave for 307. Men Nasjonalbibliotekets API returnerer nå
bare selve treffordet, ikke teksten rundt, og uten den kan løypa verken bekrefte at
siden gjelder kampen eller lese tilskuertall og dommer. Det gjelder også årgangene som
ble kjørt i august. Ingenting ble skrevet. Detaljene står i
`docs/NB_CANONICAL_NEWSPAPER_ENRICHMENT.md`.

Dette endrer vurderingen i 6.1 og steg 4: de 455 avisoppslagene kan ikke leses for
målscorere gjennom API-et slik det er nå. For Sunnmørsposten etter 1935 trengs tilgang
hos NB, eller et menneske som leser faksimilen.

**Åpne riksaviser har resultatbokser.** Dagsavisen er åpen for alle hos NB fra 1998, og
sideteksten kan leses. Dagen etter hver kamp står NTBs resultatboks med pause,
tilskuertall, målscorere med minutt, og ofte bane og dommer. Det gjelder også
1. divisjon, som ingen strukturert kilde dekker. `pnpm ingest:nb-result-box` leser dem
med samme regel som de andre berikelsene.

Tallene i boksen kontrollerer hverandre: målrekka må ende på sluttresultatet, og
resultatet må være det arkivet har. Navnene er lest med OCR og er ikke kontrollert mot
faksimilen. Det står i kildenoten på hver kamp, og faksimilen er åpen, så hvem som
helst kan kontrollere.

De fire 1. divisjonssesongene er kjørt:

| Sesong | Kamper | Boks funnet | Målscorere | Tilskuertall | Dommer | Pause |
|---|---:|---:|---:|---:|---:|---:|
| 2001 | 30 | 20 | 18 | 19 | 20 | 18 |
| 2002 | 30 | 22 | 19 | 18 | 22 | 18 |
| 2004 | 30 | 25 | 22 | 20 | 19 | 21 |
| 2006 | 30 | 27 | 20 | 25 | 26 | 20 |

79 av 120 kamper som bare hadde resultat, har nå målscorere med minutt. 26 kamper
fant kommandoen ingen boks for, og i 15 ble boksen funnet uten at målene ble ført,
fordi målrekka ikke gikk opp mot resultatet. De står igjen til manuell lesing;
faksimilen er åpen.

Avisa er ikke alltid enig med seg selv. For Skeid–AaFK 18. april 2004 oppgir boksen
3–0 til pause og Aarøys mål i det 44. minutt. Da føres ikke pausen. Samme spiller
står også med flere skrivemåter, så kommandoen samler navnene for hele sesongen og
bruker formen som går igjen. RSSSFs «Paolo dos Santos» i én 2005-kamp ser ut til å
være skrivefeilen; Dagsavisen har «Paulo» i tolv mål.

Arbeiderbladet, som Dagsavisen het før 1998, er åpen for 1945–1997. Trykket avisa
resultatbokser for 2. divisjon på 1980- og 1990-tallet, er dette også veien til
målscorerne for 1982–1997, som evalueringen ellers la til Sunnmørsposten. Det er ikke
prøvd ennå.

## 14. Samlet oversikt over det som er gjort

Alt under er merget til `main` 6.–7. desember 2026. Tabellen gjelder arbeidet som fulgte
av denne evalueringen. Samtidig ble #295 og #296 merget fra et annet arbeid (målscorere
fra avisreferater med Jev, og kontroll av medlemsbladene 1957–1965 mot faksimile); de
er ikke med her, men teller med i «nå»-tallene der det er sagt.

| PR | Hva |
|---|---|
| #291 | Denne evalueringen, og godkjenning av unntakene fra bevaringsvernet for de 72 kampene i #292 |
| #292 | 68 seriekamper og 1988-sesongfila til riktig divisjon. 1996-tabellen og NM-kvartfinalen 2019 rettet. 1994-sesongen, NM 2010 og Superfinalen 2010 ført inn. Sluttabeller for 1980, 1981, 1984 og 1988. Målscorere, pause, tilskuertall, bane og dommer fra RSSSF for toppserien 2003–2015 og cupen 2001–2009 |
| #293 | 151 kamper beriket fra italiensk Wikipedia. Felles berikelsesmodul. Kildeuenighet føres i `conflicts[]` |
| #294 | 91 kamper i 1. divisjon 2001, 2002, 2004 og 2006 beriket fra Dagsavisens resultatbokser. NB-API-endringen dokumentert. Leseliste for Sunnmørsposten 2000–2009 |

Tre nye kommandoer, alle med tørrkjøring som standard og samme regel (fyll tomme felt,
rør ikke det som står, før uenighet som konflikt):

- `pnpm ingest:rsssf-round-stats`
- `pnpm ingest:wikipedia-season`
- `pnpm ingest:nb-result-box`

Tallene, før og etter:

| | 6. desember | Nå |
|---|---:|---:|
| Kamper | 1 725 | 1 751 (1 752 med kampen fra #295) |
| Komplette sesonger | 40 | 42 |
| Mål før 2010 med målscorer | 7 | 786 |
| 2001–2009: kamper med målhendelser | 1 av 296 | 238 av 296 |
| 2001–2009: kamper med tilskuertall | 4 av 296 | 243 av 296 |
| 2001–2009: kamper med dommer | 0 av 296 | 212 av 296 |
| Obligatoriske kamper siden 2010 uten tilskuertall | 262 | 92 |
| Obligatoriske kamper siden 2010 uten dommer | 349 | 93 |
| Uavgjorte kildekonflikter på kamper | 1 | 41 (67 med dem fra #295) |

Det som ikke ble som evalueringen antok:

- 1996 hadde ikke feil i kampene. Det var tabellen fra fotball.no som var feil.
- Italiensk Wikipedia har ikke kampene for 2006, bare stallen.
- Sunnmørsposten-løypa ga ingenting, fordi NBs API ikke lenger gir tekst rundt treffet.
- 1984 var ikke en Møre-avdeling; motstanderne var fra Sunnmøre og Hordaland.

De sju punktene som krevde en avgjørelse, og hva som ble gjort med dem (#318, #319, #324
og PR-en etter):

| # | Punkt | Avgjørelse | Status |
|---|---|---|---|
| 1 | Uavgjorte konflikter om tilskuertall og dommer | Avgjøres bare der en tredje, uavhengig kilde er enig med nøyaktig én av verdiene | 13 av 33 avgjort med Dagsavisens resultatboks. I 12 av dem sto riktig verdi allerede. 20 står: ingen boks funnet (15), feltet mangler i boksen (3), avisa har en tredje verdi (2) |
| 2 | Baner under flere ID-er | Slås sammen til én ID, med datert navn der banen har byttet navn | Åråsen, Alfheim, Sør Arena, Strømmen, Mjøndalen og Fosshaugane er slått sammen. Komplett/Release Arena, Sandnes/Øster Hus og Briskeby står |
| 3 | Dommernavn uten æ, ø og å | Rettes til skrivemåten med norske bokstaver | 30 navn rettet. FotMob-adapteren er ikke endret |
| 4 | Cupfinaler på Ullevaal som ikke-nøytral bane | Føres som nøytral | 2009 og 2011 rettet |
| 5 | Superfinalen | Blir stående som type `friendly` | Ingen endring. Én kamp forsvarer ikke en ny type i skjemaet |
| 6 | Norgesserien 1937–1948 | Egen konkurranse på nivå 1, sesongen ført på sluttåret | Konkurransen er opprettet. Åtte kamper fra 1947–48 er flyttet dit, og tabellene for 1938, 1939 og 1948 er hentet. Tabellene for 1949–1951 er hentet til 1. divisjon |
| 7 | «Paolo dos Santos» | Rettes til «Paulo» | Rettet |

Tre ting dette arbeidet viste:

- **Italiensk Wikipedia er den svakeste av kildene for dommer og tilskuertall.** I 12 av
  de 13 avgjorte konfliktene var det Wikipedia som tok feil. Den bør ikke fylle disse
  feltene alene i sesonger der RSSSF eller en avis kan gjøre det.
- **RSSSF kan føre en spiller som dommer.** Lillestrøm–AaFK 6. oktober 2013 sto med
  Lillestrøms Fredrik Stoor som dommer. Riktig dommer er Ola Hobber Nilsen.
- **Seriekampene 1949–1962 står på kalenderåret, tabellene på sluttåret.** Norgesserien
  1947–48 er nå hel i sesongen 1948. De senere høst–vår-sesongene er delt på to år i
  arkivet, så kampene kan ikke måles mot tabellen. De fire seriekampene fra høsten 1948
  er ikke flyttet; to av dem er hjemmekamper mot Rollon i samme halvsesong, og det må
  avklares først. Å flytte høstkampene 1949–1961 til sluttåret krever et unntak per kamp.

Det som står igjen og bare krever arbeid:

1. 26 kamper i 1. divisjon 2001–2006 uten boks, og 15 der målene ikke ble ført.
2. Arbeiderbladet (åpen 1945–1997) og Dagsavisen (fra 1998) har resultatbokser for 1. divisjon
   1990–1998. Prøvd på tolv kamper, se 15.6: boksene finnes, men må leses i faksimile.
3. De 22 kampene fra 1994 står i aviskøen.
4. Seriekampene for 1980, 1981, 1984 og 1988, og kamplista før 1982.
5. Spillerregisteret før 2010.

## 15. Gjennomgang av arbeidet 7. desember, og retningen

7. desember ble over tjue PR-er merget fra flere parallelle arbeidsøkter. Dette kapittelet
vurderer de 22 fra #295 til #317 (og ser #318–#324 i sammenheng). Tallene er målt ved å bygge databasen
før (#294) og etter (#317), og ved å sammenligne lesingene mot hverandre. Kritikken gjelder
også PR-ene fra denne evalueringen: Dagsavisen-dataene, hullet i konfliktføringen og to
unntaks-PR-er merget på rød CI kom herfra.

### 15.1 Hva som kom inn

| Spor | PR-er | Omfang |
|---|---|---|
| Sunnmørsposten lest i faksimile med innlogget tilgang | #300, #306, #312, #314, rettinger i #301/#302, #307/#308, #316/#317 | 184 kamper fra 2000–2004 og 2007. Laguttak i 156 kamper (3 678 navn), dommer i 93, tilskuertall i 59, pause i 58, bane i 48, målrekke i 58, referatlenke i alle |
| Faktabokser i åpne aviser | #303, #304 | 31 kamper 1976–1999. Målrekke i 23, dommer i 21, laguttak i 14. Seks målrekker holdt tilbake fordi boksen ikke gikk opp |
| Medlemsbladene mot faksimile | #295–#298, #305, #309–#311 | 11 kamper rettet, 13 tabellrader fra 1959 rettet, 18 påstander trukket, 33 nye |
| Datering med Tidens Krav | #315 | 14 nye seriekamper fra 1959 og 1960. Åtte holdt tilbake av datoregelen |

| Epoke | Kamper | Med mål | Med laguttak | Med tilskuertall | Med dommer |
|---|---:|---|---|---|---|
| 1915–1948 | 105 | 1 → 1 | 0 → 0 | 1 → 1 | 2 → 2 |
| 1949–1981 | 218 | 1 → 2 | 5 → 5 | 15 → 16 | 1 → 3 |
| 1982–2000 | 418 | 0 → 44 | 0 → 14 | 151 → 183 | 58 → 100 |
| 2001–2009 | 296 | 238 → 270 | 1 → 157 | 243 → 281 | 212 → 282 |
| 2010–2026 | 714 | 665 → 665 | 554 → 554 | 501 → 501 | 500 → 500 |

Faksimilelesingen er det som har gitt mest per arbeidsøkt i hele prosjektet. Laguttakene
for 2001–2004 og 2007 er i praksis stallen for de årene.

### 15.2 Hvor gode dataene er

Lesingen av Sunnmørsposten gir for første gang en måling av de maskinelle kildene:

| Felt | Dagsavisen, lest med OCR (59 kamper) | RSSSFs rundestatistikk (62 kamper) |
|---|---|---|
| Målscorer er en annen person | 4 av 206 | 0 av 204 |
| Målscorer stavet annerledes | 10 av 206 | 5 av 204 |
| Straffe eller ikke | 6 av 206 | 0 av 204 |
| Tilskuertall | 5 av 55 | 0 av 61 |
| Dommer | 8 av 60 (fire kuttet av parseren, rettet i #302) | 1 av 28 |
| Pause | 0 av 54 | 0 av 60 |
| Målminutt | 70 av 205 | 24 av 204 |

RSSSF er klart renere enn OCR-lesingen av Dagsavisen. Minuttavvikene er for det meste ett
til tre minutter i begge retninger, og ser ut som to journalisters klokker.

Det som ikke er målt, er lesingen selv. Hver kamp er lest én gang av en språkmodell på
utsnitt av siden, og 93 navn er normalisert til arkivets skrivemåte underveis. Likevel
sier koden og skjemaet at lesingen er «gjort av et menneske», og gjennomgangene står med
`confidence: high`. Ingen felt sier hvem som leste.

### 15.3 Funn som bør rettes

1. **Uenighet mellom to aviser ble ikke ført som konflikt.** Dagsavisen og Sunnmørsposten
   har samme leverandør (`nasjonalbiblioteket`), og berikelsesmodulen hoppet over uenighet
   innen samme leverandør. Arkivet viste OCR-verdien uten spor av at faksimilen sa noe
   annet. *Rettet her:* to dokumenter fra samme leverandør kan nå være uenige, og hver
   verdi sier hvilket dokument den kom fra. Åtte avvik er ført som konflikter (to fra
   2004 er overlatt til #323). Uenighet om hendelser sammenlignes fortsatt ikke av kode;
   85 minuttavvik, tre målscorere og seks straffer står bare som prosa.
2. **Unntaksordningen er blitt en formalitet.** Tanken var at unntak godkjennes i en egen
   PR før de brukes. I praksis åpnes og merges unntaks-PR og data-PR av samme konto med
   9 til 97 sekunders mellomrom, alle 22 PR-er har null gjennomganger, `main` er ikke
   beskyttet, og rød CI på unntaks-PR-er er normalisert. #300 (14 862 linjer) ble merget
   før CI var ferdig.
3. **Unntak ryddes aldri.** Fila har 318 unntak. De peker på indeks (`events[3]`), er
   ikke bundet til verdien som endres, og blir stående etter bruk. Et gammelt unntak kan
   dermed dekke en ny, utilsiktet endring på samme sti.
4. **«Første verdi står» lar OCR vinne over faksimile.** Regelen er trygg mot tap, men
   rangerer ikke kildene. Der Dagsavisen kom først, står OCR-verdien, også når en lest
   faksimile sier noe annet.
5. **Lesefilene kan ikke kjøres to ganger.** `ingest:nb-facsimile-ledger --write` skriver
   gjennomgangene på nytt og tømmer `fieldsAdded` for kamper som alt er ført.
6. **Identitetsgjelden vokser.** Spillernavn 1976–2009 gikk fra 335 til 1 177 ulike, og
   1 147 har ingen personfil. AaFKs egne navn er rene (110 nøkler), motstandernes er det
   ikke (83 variantpar).
7. **413 av 1 346 medlemsbladpåstander har ikke støtte på siden de viser til,** og 93 av
   dem er koblet til kamper. Bare 1959, 1960 og deler av 1962 er lest.
8. **Vilkårene for den innloggede tilgangen står ikke skrevet noe sted.**
   `data/providers/nasjonalbiblioteket.yaml` sier fortsatt at bare åpne utgaver leses, og
   `facsimile-read-report.ts` sender hele avissider til en ekstern språkmodell (49 sider
   av Tidens Krav, som er åpen).
9. **Tre arbeidsspor rører de samme filene.** #313 har flettekonflikt i fem filer, og
   #323, #313 og #321 endrer kamper som også denne PR-en rører.

### 15.4 Retningen

Retningen er riktig, og den er smalere enn ambisjonen:

- **Kilden er riktig.** Lokalavisa lest i faksimile gir laguttak, dommer og tilskuertall
  i ett grep, og er den eneste kilden som gjør det for 1982–2009.
- **Innsatsen går dit det er lettest.** Alt nytt ligger i 2000–2009. Før 1982 har arkivet
  fortsatt en tredel av seriekampene, og 1982–1999 har 418 kamper der 44 har målrekke.
  Det er her arkivet er tynnest, og det er her Sunnmørsposten bør leses etter 2009.
- **Kontrollen holder ikke følge med volumet.** Én lesing per kamp, merket som sikrere
  enn den er, er samme feil som OCR-løypa gjorde i august, bare med bedre treffprosent.
- **Laguttakene blir ikke til et spillerregister av seg selv.** Stallene 2001–2007 står
  som navn i kamper. Personfiler for AaFKs egne spillere er neste naturlige steg, og
  det er steg 3 i kapittel 8.

### 15.5 Anbefalt rekkefølge

1. **Si hvem som leste.** Legg `reader` i lesefilene (modell eller menneske), og la
   `confidence: high` kreve to uavhengige lesinger eller en menneskelig stikkprøve.
   Stikkprøv 20 kamper fra 2004 først, der minuttavvikene er flest.
2. **Før hendelsesavvik som konflikt.** Minutt, målscorer og straffe sammenlignes av kode
   på samme måte som tilskuertall og dommer nå gjøres.
3. **Bind unntak til verdi og rydd dem.** Et unntak bør si «fra X til Y» og falle bort
   når endringen er på `main`. Da blir egen unntaks-PR overflødig, og CI kan kreves grønn.
4. **Beskytt `main`.** Krev grønn `test` for alt, og eierens godkjenning for unntaksfila.
   Dette er eierens innstilling på GitHub.
5. **Én økt per sesong, og PR-er som ikke blir liggende.** #313 har ligget åpen mens fire
   andre PR-er har endret de samme filene.
6. **Fullfør 2005–2009, så 1982–1999,** og bygg personfiler for AaFKs stall etter hvert
   som laguttakene kommer.
7. **Les de 93 koblede medlemsbladpåstandene i faksimile** før flere medlemsblad høstes.
8. **Skriv ned vilkårene for NB-tilgangen** i leverandørfila: hva innloggingen dekker,
   om en agent kan lese i brukerens økt, og om sider kan sendes til eksterne modeller.

### 15.6 Prøve: resultatbokser for 1. divisjon på 1990-tallet

1990–1998 er 206 seriekamper der seks har hendelser ført. To tørrkjøringer med
`pnpm ingest:nb-result-box`, seks kamper hver, uten å skrive noe:

| Avis og sesong | Boks funnet | Dommer lest | Målrekke som gikk opp | Tilskuertall lest |
|---|---:|---:|---:|---:|
| Arbeiderbladet 1996 | 5 av 6 | 4 | 1 | 1 |
| Dagsavisen 1998 | 4 av 6 | 4 | 3 | 2 |

Boksene finnes altså i åpne aviser også for nivå 2 på 1990-tallet. OCR-en er svakere enn
for 2001–2006: den ene målrekka fra 1996 som gikk gjennom kontrollen, hadde «Erting
Yttertand» for Erling Ytterland. Med feilratene i 15.2 bør disse boksene ikke skrives rett
inn. Verktøyet er derimot en god veiviser: det finner utgave og side for kampen, og boksen
kan så leses i faksimile, som er åpen for alle uten innlogging. Det er samme arbeidsmåte
som faktaboksene i #303 og #304, og den gir dommer, pause og målscorere for 1990–1998 uten
å vente på Sunnmørsposten.

### 15.7 Det som er gjort etter gjennomgangen

Eieren godkjente anbefalingene i 15.5 samme kveld. Status per punkt:

| Punkt i 15.5 | Gjort | Står igjen |
|---|---|---|
| 1. Si hvem som leste | Lesefilene har `reader`. Alle tretten er merket `assistant`. Bare det et menneske har lest eller kontrollert, får `confidence: high`; 184 gjennomganger for 2000–2004 og 2007 er satt til `medium` | Gjennomgangene for 2005 og 2006 står som `high` til lesefilene kjøres på nytt. Stikkprøven på 20 kamper er eierens |
| 2. Hendelsesavvik som konflikt | Målrekker sammenlignes av kode. Uenighet om hvem som scoret, straffe, selvmål eller antall mål føres som konflikt; rene minuttavvik meldes. Fire kamper fra 2001 og 2002 har fått konflikt | Kort og bytter sammenlignes ikke. 2005 og 2006 kjøres når de åpne PR-ene er inne |
| 3. Rydd unntakene | Et unntak brukes nå én gang: PR-en som bruker det, flytter det til arkivfila med `--consume`. De 318 brukte er flyttet (#327) | Unntak er ikke bundet til verdi. Kravet om egen godkjennings-PR er uendret, så den PR-en er fortsatt rød |
| 4. Beskytt `main` | Se under | |
| 5. Lesefiler som tåler ny kjøring | En ny kjøring beholder det første kjøring fylte | |
| 8. Vilkårene for NB-tilgangen | Leverandørfila beskriver arbeidsmåten og sier hva som ikke er avklart | NBs vilkår for innlogget tilgang er ikke lest opp mot arbeidsmåten |

Oppryddingen i unntakene viste problemet i praksis: to av de ni unntakene som ventet på
#330, hadde samme sti som et unntak som alt var brukt. De gamle ville godkjent den nye
endringen uten at noen hadde sett på den.

`main` kan ikke beskyttes meningsfullt slik arbeidet er satt opp nå. Agentene handler med
eierens konto, så GitHub kan ikke skille en agent fra eieren, og en regel som krever
grønn CI stopper godkjennings-PR-ene, som er røde med vilje. Skal porten være reell, må
agentene ha egen identitet (en GitHub-app eller en maskinbruker), og eieren må godkjenne
PR-ene som endrer unntaksfila.
