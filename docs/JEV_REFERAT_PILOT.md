# Jev-pilot: målscorere fra kampreferater

Piloten måler om Jev kan lese hvem som scoret for Aalesund ut av avisreferatet
til en kamp arkivet allerede har koblet til en avisutgave. Den skriver aldri
til `data/`. Alt den finner er kandidater til manuell kontroll.

Den forrige piloten, [Jev-pilot for avis-OCR](JEV_NEWSPAPER_PILOT.md), spurte om
et tekstfragment er relevant. Denne spør hva et relevant referat sier.

## Beslutning

Status per 6. desember 2026: metoden virker på åpne aviser fra 1915 til 1934, og
er klar til å prøves på opphavsrettsbeskyttede årganger fra en maskin i Norge.
Den er ikke godkjent for å skrive hendelser inn i arkivet.

| | |
|---|---|
| Kamper med koblet, åpen avisutgave | 21 |
| Navngitte målscorere i fasiten | 23 |
| Funnet | 21 |
| Kandidater som var feil | 4 av 26 |
| Kamper med utfall `candidates` | 6, alle helt riktige |
| Kamper der feilene lå | 2, begge merket `needs_review` av koden |

Det viktigste funnet er ikke treffprosenten, men at feilene havnet der koden
selv hadde stoppet. Ingen kamp gikk gjennom som `candidates` med feil navn.

Fasiten er lest av assistenten fra samme OCR-tekst før navnesvarene fra Jev
forelå. Den er ikke kontrollert mot faksimile av et menneske. Tallene sier
derfor hvor godt Jev leser OCR-teksten, ikke hvor riktig OCR-teksten er.
Utvalget er lite og fra én avis. Før noe skrives videre, må et menneske
kontrollere fasiten mot faksimilene.

## Arbeidsdeling

Jev svarer bare på ja/nei-spørsmål med en sannsynlighet. Alt som kan avgjøres
uten skjønn, gjøres i kode.

| Steg | Hvem | Hva |
|---|---|---|
| 1 | Kode | Henter avissiden og deler den i avsnitt |
| 2 | Jev | Ett spørsmål per avsnitt: handler det om denne kampen? |
| 3 | Kode | Beholder sikre avsnitt og uavklarte naboer |
| 4 | Kode | Finner navnekandidater: ord med stor forbokstav midt i en setning |
| 5 | Jev | Fire spørsmål om referatet, tre per navn |
| 6 | Kode | Sannhetstabell, kontroll mot resultatet, forslag fra personregisteret |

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
brukes bare til `--dry-run`, som ikke har nettverk.

### Spørsmålene

Om hvert avsnitt:

- Handler dette avisavsnittet om fotballkampen mellom Aalesund og motstanderen?

Om referatet:

- Forteller det hvordan kampen gikk, etter at den er spilt?
- Oppgir det navnet på minst én spiller som scoret?
- Regner det opp laget Aalesund stilte med?
- Er personnavnene så ødelagt av tekstgjenkjenningen at de ikke kan leses
  sikkert?

Om hvert navn:

- Er navnet en person?
- Sier referatet at vedkommende scoret for Aalesund?
- Omtales vedkommende som spiller på Aalesunds lag?

Hvert spørsmål har kriterier for ja og nei. Ordlyden ligger samlet i
`packages/ingest/src/jev/match-report.ts`.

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
| `needs_review` | Minst ett av flaggene under |

| Flagg | Stopper | Slår ut når |
|---|---|---|
| `unsettled_report` | ja | Jev er uavklart om teksten er et referat |
| `unsettled_scorer` | ja | Et navn er uavklart som målscorer |
| `more_scorers_than_goals` | ja | Flere navn scoret enn Aalesund har mål i arkivet |
| `scorer_in_scoreless_match` | ja | Et navn scoret, men arkivet fører null mål |
| `scorer_not_aafk_player` | ja | Et navn scoret, men er ikke Aalesund-spiller |
| `names_damaged` | ja | Navnene er for ødelagt av OCR |
| `fewer_scorers_than_goals` | nei | Færre navn enn mål. Én kan ha scoret flere |
| `lineup_listed` | nei | Referatet har lagoppstilling |

Et navn Jev sier ikke er en person, leses aldri. Uten det spørsmålet måtte
klubbnavn holdes unna med en liste, og «Skarbøvik» er både en klubb og to
brødre på laget.

### Personregisteret foreslår, og velger ikke

For hvert navn slår koden opp i `data/people`. Forslagene merkes
`aktiv_spiller_i_perioden` eller `navnelikhet`. Alle treff vises.

- «Skarbøvik» i 1933 gir både Olav og Reidar Skarbøvik.
- «Jørgen» gir Jørgen Hollevik og tre navnebrødre.
- «Klakken» er et kallenavn for Karl Ingebrigtsen.

Hvem det faktisk var, avgjør et menneske.

## Resultat

Kjørt 6. desember 2026 med `jev-1.14.0` på Sunnmørsposten 1915–1934.

| Utfall | Kamper |
|---|---|
| `candidates` | 6 |
| `no_scorers_named` | 7 |
| `needs_review` | 6 |
| `not_a_report` | 2 |

De to kampene med feil:

- **1. juni 1925, Gjøa (4–0).** Siden har referat fra begge pinsekampene mot
  Gjøa. Jev tok med målscorerne fra dagen før, og to OCR-bruddstykker av
  «Hollevik». Johannessen ble uavklart på 0,66. Koden stoppet på
  `more_scorers_than_goals`.
- **26. august 1928, National (2–1).** Hanne scoret på straffespark, «settes
  pent inn av Hanne». Jev svarte 0,42. Koden stoppet på `unsettled_scorer`.

De fire andre `needs_review`-kampene hadde riktige målscorere, men et uavklart
navn eller en uoverensstemmelse med arkivet.

Hele kjøringen brukte under 100 000 tokens. Med alle forsøk underveis er
kostnaden under to cent.

## Funn om arkivet

Piloten fant to kamper der avisa og arkivet er uenige om resultatet. Ingen av
dem er rettet. De må kontrolleres mot faksimile.

| Kamp | Arkivet | Avisa |
|---|---|---|
| 8. september 1918, Sverre | 0–5 | 5–1 til Aalesund, Flem scoret |
| 12. september 1920, Rollon | 2–1 | 2–0 |

Kampen mot Rollon 20. august 1922 er koblet til avisa samme dag, som bare har
en notis. Referatet står dagen etter.

## Begrensninger

- **To kamper på én side.** Avsnittsspørsmålet skiller ikke to kamper mot samme
  motstander. Kontrollen mot antall mål fanger det, men bare når summen blir
  for høy.
- **Samme spiller under to navn.** «Hollevik» og «Jørgen» telles som to
  målscorere. Det gir falske `more_scorers_than_goals`. Koden slår dem ikke
  sammen, fordi det ville vært å velge identitet.
- **Antall mål per spiller leses ikke.** Jev er dårlig til å telle, og piloten
  spør ikke.
- **Motstanderens målscorere leses ikke.**
- **Terskelen fra den forrige piloten gjelder ikke her.** 0,5865 ble kalibrert
  på `jev-1.13.0` for et annet spørsmål.

## Aviser etter 1935

Sunnmørsposten til og med 1935 er åpen, og hele siden kan hentes som OCR-fil.
Fra 1936 svarer NB 401 på OCR-fila, og bare søkeutdrag er tilgjengelige.

Fra en skysesjon utenfor Norge returnerer NB bare selve treffordet som utdrag,
for alle årganger. Piloten kjenner igjen et slikt strippet treff og melder
kampen som `closed` i stedet for å spørre Jev om ett ord. 1979-piloten og alt
annet etter 1935 må derfor kjøres fra en maskin i Norge. Den grenen av koden er
ikke prøvd mot ekte utdrag.

## Kjøring

Nøkkelen settes opp som i [den forrige piloten](JEV_NEWSPAPER_PILOT.md#api-nøkkel).

```powershell
# Uten kall til Jev: teller avsnitt og navnekandidater per kamp
pnpm research:jev-match-report-pilot -- --dry-run

# Alle åpne kamper 1915–1935
pnpm research:jev-match-report-pilot

# Én årgang, én kamp eller de første fem
pnpm research:jev-match-report-pilot -- --from 1979 --to 1979
pnpm research:jev-match-report-pilot -- --match 1930-08-31-aalesunds-fk-selbak
pnpm research:jev-match-report-pilot -- --limit 5

# Ignorer lagrede svar, eller lås modellversjonen
pnpm research:jev-match-report-pilot -- --refresh
pnpm research:jev-match-report-pilot -- --model jev-1.14.0
```

I en skysesjon går nøkkelen gjennom proxyen, og Node må bes om å bruke den:

```bash
NODE_USE_ENV_PROXY=1 TYPESAFE_API_KEY=proxy-injected pnpm research:jev-match-report-pilot
```

Svarene lagres i `.cache/jev-match-report/answers.json` med teksten og
spørsmålene som nøkkel. En ny kjøring spør bare om det som er endret.
Rapporten skrives til `.cache/jev-match-report/report.json` og `report.md`.
OCR-tekst lagres bare i `.cache/`, som ikke er i Git.

Fasiten ligger i
`packages/ingest/test/fixtures/jev-match-report-labels.yaml`. Den inneholder
navn og egne merknader, ikke avistekst.

## Veien videre

1. Kjør 1979 lokalt og se om søkeutdrag holder til å lese målscorere.
2. La et menneske kontrollere fasiten for de 21 kampene mot faksimile.
3. Avgjør om kandidatene skal skrives til et versjonert kandidatlag, slik
   NB-discovery gjør, i stedet for bare til `.cache/`.
4. Kontroller de to resultatkonfliktene.
