# Jev-pilot: målscorere og kampfakta fra avisreferater

Piloten måler om Jev kan lese hvem som scoret for Aalesund ut av et
avisreferat, og om en annen avis enn Sunnmørsposten kan bekrefte eller motsi
det arkivet har om kampen. Den skriver aldri til `data/`. Alt den finner er
kandidater til manuell kontroll.

Den forrige piloten, [Jev-pilot for avis-OCR](JEV_NEWSPAPER_PILOT.md), spurte om
et tekstfragment er relevant. Denne spør hva et relevant referat sier.

## Beslutning

Status per 6. desember 2026: metoden virker, både på referatene arkivet alt har
koblet og på motstanderens avis. Den er ikke godkjent for å skrive hendelser
inn i arkivet. Det den har levert som kan brukes nå, er sju resultater i
arkivet som avisa motsier.

To kjøringer ligger til grunn:

| | Sunnmørsposten 1915–1934 | Tidens Krav 1945–1999 |
|---|---|---|
| Kamper | 21 med koblet, åpen utgave | 67 mot klubber fra Nordmøre |
| Referat funnet | 19 | 61 |
| Navngir målscorer for Aalesund | 12 | 29 |
| Utfall `candidates` | 5 | 16 |
| Fasit | 22 av 23 målscorere funnet, 2 av 27 kandidater feil | ingen fasit |
| Avisa motsier arkivets resultat | 2 bekreftet | 5 bekreftet |

Fasiten for de 21 kampene er lest av assistenten fra samme OCR-tekst før
navnesvarene fra Jev forelå. Den er ikke kontrollert mot faksimile av et
menneske. Tallene sier derfor hvor godt Jev leser OCR-teksten, ikke hvor riktig
OCR-teksten er. For Tidens Krav finnes ingen fasit, og tallene der er det
koden og modellen sier, ikke en målt treffsikkerhet.

I den første kjøringen lå alle feil i kamper koden selv hadde merket
`needs_review`. Det gjelder fortsatt: ingen kamp med fasit går gjennom som
`candidates` med feil navn.

## Arbeidsdeling

Jev svarer bare på ja/nei-spørsmål med en sannsynlighet. Alt som kan avgjøres
uten skjønn, gjøres i kode.

| Steg | Hvem | Hva |
|---|---|---|
| 1 | Kode | Finner avissiden og deler den i avsnitt |
| 2 | Jev | Ett spørsmål per avsnitt: handler det om denne kampen? |
| 3 | Kode | Beholder sikre avsnitt og uavklarte naboer |
| 4 | Kode | Finner navn i teksten og leser faktaboksen |
| 5 | Jev | Fem spørsmål om referatet, tre per navn |
| 6 | Kode | Sannhetstabell, kontroll mot resultatet og faktaboksen, forslag fra personregisteret |

Jev får aldri velge blant navn eller skrive et navn selv. Hvert navn kommer fra
teksten, og modellen sier bare ja eller nei til det. Den kan dermed ikke finne
opp en målscorer.

### Siden leses avsnitt for avsnitt

Bokleseren i `nb-pages.ts` bygger siden fra ordkoordinater. På en avisside med
seks spalter limer den spaltene sammen. `readNewspaperBlocks` leser i stedet
OCR-filas egne avsnitt, som holder seg innenfor én spalte, og reparerer
orddeling som OCR-en har lest som stjerne («Rol* lon»).

Et vindu rundt motstanderens navn var første forsøk på å finne referatet. Det
feilet to ganger: 20. august 1922 valgte det en notis om «Rollon B», og
26. august 1928 gikk referatet over fire spalter med lagene forkortet til «Å.»
og «N.». Derfor spørres Jev om hvert avsnitt på siden. `selectReportWindow`
brukes bare til `--dry-run`.

### Fornavn og etternavn er ett navn

Sunnmørsposten skriver «Skarbøvik» til lesere som kjenner laget. Avisa i
motstanderens by skriver «Rune Sunde». Første gang piloten leste Tidens Krav,
ble det to målscorere for ett mål. Navn som står rett etter hverandre leses
derfor som ett, også med initial imellom («John H. Aam»), og etternavnet alene
senere i teksten telles til samme mann.

Det gjøres bare når det er entydig. Står både Steinar og Karsten Nedregård i
referatet, er «Nedregård» alene et tredje navn.

Samme mann kan likevel stå under flere navn: «Bobo Aam» og «John H. Aam». Når
målscorerne regnes mot antall mål, telles derfor navn som deler et ledd som én.
Tellingen er en nedre grense. Den slår sjeldnere ut enn før, men når den slår
ut, kan ikke alle ha scoret.

### Faktaboksen leses av kode

Fra 1980-tallet trykker Tidens Krav en boks ved referatet:

    Kampfakta: KFK-Aalesund 0-2 (0-1) 800 tilskuere
    15. min.: John H. Aam 0-1  80. min.: Stig Kavli 0-2
    Dommer: Leif Henriksen, Hamar

`readFactBox` leser sluttresultat, pausestilling, tilskuertall, dommer og
målrekka. Hvem som scoret for hvilket lag, regnes ut av stillingen etter hvert
mål: 0–1 etter 0–0 er et bortemål. Det er regning, og en språkmodell har
ingenting å tilføre.

Boksen er dermed en lesning som er uavhengig av modellens. Målrekka brukes
bare når den går uten hull fra 0–0 til sluttresultatet. Da skal boksen og Jev
gi de samme målscorerne. Gjør de det, får kampen `factbox_confirms`. Gjør de
det ikke, stopper den på `factbox_disagrees`.

Pause, tilskuere og dommer holdes opp mot arkivet og merkes som nytt,
bekreftet eller avvikende.

### Spørsmålene

Om hvert avsnitt:

- Handler dette avisavsnittet om fotballkampen mellom Aalesund og motstanderen?

Om referatet:

- Forteller det hvordan kampen gikk, etter at den er spilt?
- Oppgir det navnet på minst én spiller som scoret?
- Regner det opp laget Aalesund stilte med?
- Er personnavnene så ødelagt av tekstgjenkjenningen at de ikke kan leses
  sikkert?
- Sier det at kampen endte med et annet resultat enn arkivet har?

Om hvert navn:

- Er navnet en person?
- Sier referatet at vedkommende scoret for Aalesund?
- Omtales vedkommende som spiller på Aalesunds lag?

Hvert spørsmål har kriterier for ja og nei. Ordlyden ligger samlet i
`packages/ingest/src/jev/match-report.ts`.

Resultatspørsmålet nevner mål per lag og ikke «2–4». Avisa skriver vinneren
først, arkivet hjemmelaget først.

Modellen får vite kampen, datoen, sluttresultatet og hvilket lag som er
Aalesund. Den får ikke personregisteret og ikke fasiten.

### Beslutningen

Et svar på 0,7 eller mer er ja, 0,3 eller mindre er nei. Alt imellom er
uavklart og behandles som et eget utfall, ikke som nei. Tersklene er
startverdiene TypeSafe anbefaler og er ikke kalibrert på dette utvalget.

| Utfall | Betyr |
|---|---|
| `candidates` | Referatet er sikkert, minst ett navn scoret, ingen kontroll slo ut |
| `no_scorers_named` | Referatet er sikkert, men navngir ingen målscorer |
| `not_a_report` | Teksten er ikke et referat fra kampen |
| `needs_review` | Minst ett av flaggene som stopper |

| Flagg | Stopper | Slår ut når |
|---|---|---|
| `unsettled_report` | ja | Jev er uavklart om teksten er et referat |
| `unsettled_scorer` | ja | Et navn er uavklart som målscorer |
| `more_scorers_than_goals` | ja | Navnene må være flere mennesker enn Aalesund har mål |
| `scorer_in_scoreless_match` | ja | Et navn scoret, men arkivet fører null mål |
| `scorer_not_aafk_player` | ja | Et navn scoret, men er ikke Aalesund-spiller |
| `names_damaged` | ja | Navnene er for ødelagt av OCR |
| `result_conflict` | ja | Referatet eller faktaboksen har et annet resultat enn arkivet |
| `factbox_disagrees` | ja | Hel faktaboks og Jev gir ulike målscorere |
| `factbox_confirms` | nei | Hel faktaboks og Jev gir de samme |
| `unsettled_result` | nei | Jev er uavklart om resultatet stemmer |
| `fewer_scorers_than_goals` | nei | Færre navn enn mål. Én kan ha scoret flere |
| `lineup_listed` | nei | Referatet har lagoppstilling |

Et navn Jev sier ikke er en person, leses aldri. Uten det spørsmålet måtte
klubbnavn holdes unna med en liste, og «Skarbøvik» er både en klubb og to
brødre på laget.

### Personregisteret foreslår, og velger ikke

For hvert navn slår koden opp i `data/people`. Forslagene merkes
`aktiv_spiller_i_perioden` eller `navnelikhet`. Alle treff vises.

- «Skarbøvik» i 1933 gir både Olav og Reidar Skarbøvik.
- «Reidar Skarbøvik» gir bare Reidar. Står fornavnet på trykk, må det stemme.
- «Klakken» er et kallenavn for Karl Ingebrigtsen.

Hvem det faktisk var, avgjør et menneske. For 1945–1999 gir registeret nesten
ingen forslag, fordi arkivet har 33 personer med spillerrolle før 2010.

## Motstanderens avis

Sunnmørsposten er stengt hos Nasjonalbiblioteket fra 1936, og alle koblede
referater ligger der. Men kampen ble sett av to byer. Tidens Krav i
Kristiansund hadde en åpen utgave etter 65 av de 67 kampene piloten har prøvd,
og eget referat fra kampene mot Nordmøre-klubbene, også når de ble spilt i
Ålesund.

Et slikt referat er uavhengig av det Ålesund-avisa skrev, og det kan leses i
sin helhet. En riksavis med resultatspalte er ikke en slik kilde: den trykker
samme byråmelding som alle andre.

Med `--newspaper` gjør piloten dette for hver kamp:

1. Lister avisas utgaver de fire dagene etter kampen, og beholder dem NB
   slipper alle inn til.
2. Spør NB hvilke sider som nevner Aalesund. NB oppgir sidetallet for hvert
   treff, også når teksten rundt ikke følger med.
3. Leser de tre første sidene. Den tidligste utgaven går foran, og innen en
   utgave siden med flest treff.
4. Bruker siden Jev sier er et referat fra kampen, og den med mest tekst om
   kampen når flere er det.

Avisene piloten kjenner står i `OPPONENT_NEWSPAPERS` i
`packages/ingest/src/adapters/nb-newspaper-issues.ts`, med klubbene fra avisas
område og kampen der det er kontrollert at avisa har eget referat. Bare
Tidens Krav er kjørt i sin helhet. Moss Dagblad, Moss Avis, Halden
Arbeiderblad, Fredriksstad Blad og Nordlandsposten er kontrollert på én kamp
hver.

Klubbene i arkivet har ikke noe stedsfelt. Hvilken avis som hører til hvilken
klubb, står derfor i tabellen og ikke i `data/`.

## Resultat: Sunnmørsposten 1915–1934

Kjørt 6. desember 2026 med `jev-1.14.0`.

| Utfall | Kamper |
|---|---|
| `candidates` | 5 |
| `no_scorers_named` | 7 |
| `needs_review` | 7 |
| `not_a_report` | 2 |

De to kampene med feil mot fasiten:

- **1. juni 1925, Gjøa (4–0).** Siden har referat fra begge pinsekampene mot
  Gjøa, og Jev tok med to målscorere fra dagen før. Kampen stoppet på
  uavklart navn og skadde navn.
- **26. august 1928, National (2–1).** Hanne scoret på straffespark, «settes
  pent inn av Hanne». Jev var uavklart, og kampen stoppet på det.

Resultatspørsmålet slo ut på tre kamper. To er bekreftet ved lesing, se under.
Den tredje, Selbak 31. august 1930, fikk 0,71 og er ikke bekreftet.

## Resultat: Tidens Krav 1945–1999

Kjørt 6. desember 2026 med `jev-1.14.0` på alle spilte kamper med eksakt dato
mot KFK, Clausenengen, Braatt, Nordlandet, Dahle, Averøykameratene, Sunndal og
Surnadal.

| Tiår | Kamper | Referat | Navngir målscorer | Faktaboks |
|---|---|---|---|---|
| 1940-tallet | 14 | 10 | 2 | 0 |
| 1950-tallet | 10 | 10 | 2 | 0 |
| 1960-tallet | 11 | 10 | 8 | 0 |
| 1970-tallet | 5 | 5 | 1 | 0 |
| 1980-tallet | 15 | 14 | 8 | 7 |
| 1990-tallet | 12 | 12 | 8 | 7 |

Avisa dekket hjemmekampene i Ålesund like godt som bortekampene: 31 av 33
mot 30 av 34.

«Referat» betyr at Jev sier siden er et referat fra kampen. To av dem er det
ikke, se «Begrensninger».

| Utfall | Kamper |
|---|---|
| `candidates` | 16 |
| `no_scorers_named` | 25 |
| `needs_review` | 20 |
| Ingen avsnitt om kampen | 4 |
| Ingen åpen utgave | 2 |

Fjorten kamper har faktaboks, og seks av dem en hel målrekke. I alle seks ga
Jev de samme målscorerne for Aalesund som boksen. I to av dem scoret ikke
Aalesund, og da er det eneste de to er enige om at ingen navn skal med.

Det boksene sier om feltene arkivet fører:

| Felt | Nytt | Bekrefter | Avviker |
|---|---|---|---|
| Pausestilling | 8 | 6 | 0 |
| Dommer | 9 | 1 | 0 |
| Tilskuere | 2 | 1 | 2 |

Tilskuertallet avviker 20. juni 1984 (avisa 800, arkivet 500) og 11. august
1985 (avisa 400, arkivet 500).

Kjøringen brukte 2,06 millioner tokens, som er under ti cent.

## Funn om arkivet

Sju kamper der avisa og arkivet er uenige om resultatet. Jeg har lest
avisteksten for alle sju. Ingen er rettet. De må kontrolleres mot faksimile.

| Kamp | Arkivet | Avisa | Arkivets kilde |
|---|---|---|---|
| 8. september 1918, AaFK–Sverre | 0–5 | 5–1 til Aalesund | |
| 12. september 1920, AaFK–Rollon | 2–1 | 2–0 | |
| 14. august 1955, KFK–AaFK | 2–0 til KFK | Spilt på Aksla, 2–0 til Aalesund | Sunnmørsposten, OCR |
| 15. mai 1960, Braatt–AaFK | 1–4 | 2–1 til Braatt | Medlemsbladet 1960, s. 69 |
| 5. august 1962, Clausenengen–AaFK | 0–1 | 2–4 | Medlemsbladet 1962, s. 59 |
| 23. september 1962, AaFK–Braatt | 8–0 | 5–1 | Medlemsbladet 1962, s. 59 |
| 30. september 1962, KFK–AaFK | 4–5 | 1–1 | Medlemsbladet 1962, s. 59 |

Tre av de sju har resultatet fra samme side i medlemsbladet. Den siden gir
resultatet for seks høstkamper i 1962, og bør leses på nytt i sin helhet. For
to av kampene (Braatt 1960 og Clausenengen 1962) har arkivet selv notert at
Sunnmørspostens OCR avviker fra resultatet.

Kampen mot Rollon 20. august 1922 er koblet til avisa samme dag, som bare har
en notis. Referatet står dagen etter.

## Begrensninger

- **Feil kamp på siden.** 25. august 1947 leste piloten Clausenengen–Rollon som
  om det var Aalesund–Nordlandet, og 15. juni 1984 kom avsnitt fra en
  guttekamp med. Begge ble merket `result_conflict` og stoppet, men av feil
  grunn. Resultatspørsmålet har altså slått ut ti ganger: sju ekte, to på feil
  tekst, én ubekreftet.
- **To kamper mot samme motstander på én side** skilles ikke av
  avsnittsspørsmålet.
- **Faktabokser med hull.** Åtte av fjorten bokser ga ikke hel målrekke, og
  brukes da ikke som kontroll. Pause, dommer og tilskuere leses likevel.
- **Antall mål per spiller leses ikke av Jev.** Faktaboksen gir det når den er
  hel.
- **Motstanderens målscorere** leses bare fra faktaboksen.
- **Ingen fasit for Tidens Krav.** Ingen har kontrollert navnene mot avisa.
- **Terskelen fra den forrige piloten gjelder ikke her.** 0,5865 ble kalibrert
  på `jev-1.13.0` for et annet spørsmål.

## Tilgang

Sunnmørsposten til og med 1935 er åpen, og hele siden kan hentes som OCR-fil.
Fra 1936 svarer NB 401 på OCR-fila. Fra en skysesjon utenfor Norge er også
søkeutdragene strippet til selve treffordet, for alle årganger. Piloten
kjenner igjen et slikt strippet treff og melder kampen som `closed`.

Sunnmørsposten etter 1935 må derfor kjøres fra en maskin i Norge, og den
grenen av koden er ikke prøvd mot ekte utdrag. Åpne aviser som Tidens Krav kan
leses hvor som helst fra.

## Kjøring

Nøkkelen settes opp som i [den forrige piloten](JEV_NEWSPAPER_PILOT.md#api-nøkkel).

```powershell
# Uten kall til Jev: teller avsnitt og navnekandidater per kamp
pnpm research:jev-match-report-pilot -- --dry-run

# Koblede utgaver av Sunnmørsposten 1915–1935
pnpm research:jev-match-report-pilot

# Motstanderens avis, for klubbene avisa hører til
pnpm research:jev-match-report-pilot -- --newspaper "Tidens krav"

# Samme avis for andre klubber eller år
pnpm research:jev-match-report-pilot -- --newspaper "Tidens krav" --opponent molde-fk --from 1960 --to 1969

# Én kamp eller de første fem. Skrives til en egen rapport, «-utvalg»
pnpm research:jev-match-report-pilot -- --match 1930-08-31-aalesunds-fk-selbak
pnpm research:jev-match-report-pilot -- --limit 5

# Lagre teksten som ble lest, ignorer lagrede svar, eller lås modellversjonen
pnpm research:jev-match-report-pilot -- --dump-text
pnpm research:jev-match-report-pilot -- --refresh
pnpm research:jev-match-report-pilot -- --model jev-1.14.0
```

I en skysesjon går nøkkelen gjennom proxyen, og Node må bes om å bruke den:

```bash
NODE_USE_ENV_PROXY=1 TYPESAFE_API_KEY=proxy-injected pnpm research:jev-match-report-pilot
```

Svarene lagres i `.cache/jev-match-report/answers.json` med teksten og
spørsmålene som nøkkel. En ny kjøring spør bare om det som er endret, og en
kjøring uten endringer gjør ingen kall.

Rapportene skrives til `.cache/jev-match-report/`: `report.md` for koblede
utgaver og `report-tidens-krav.md` for avisa. Rapporten for en avis lenker til
siden hos Nasjonalbiblioteket. OCR-tekst lagres bare i `.cache/`, som ikke er i
Git.

Fasiten ligger i
`packages/ingest/test/fixtures/jev-match-report-labels.yaml`. Den inneholder
navn og egne merknader, ikke avistekst.

## Veien videre

1. Kontroller de sju resultatkonfliktene mot faksimile, og les side 59 i
   medlemsbladet for 1962 på nytt.
2. Lag fasit for et utvalg Tidens Krav-kamper, så treffsikkerheten der kan
   måles.
3. Kjør de andre avisene i tabellen, og legg til aviser for flere byer.
4. Bygg spillerstall per sesong. Uten den gir personregisteret ingen forslag
   for 1945–1999.
5. Avgjør om kandidatene skal skrives til et versjonert kandidatlag, slik
   NB-discovery gjør, i stedet for bare til `.cache/`.
6. Kjør Sunnmørsposten 1936–1999 fra en maskin i Norge.
