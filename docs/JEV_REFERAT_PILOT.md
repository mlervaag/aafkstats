# Jev-pilot: målscorere og kampfakta fra avisreferater

Piloten måler om Jev kan lese hvem som scoret for Aalesund ut av et
avisreferat, og om en annen avis enn Sunnmørsposten kan bekrefte eller motsi
det arkivet har om kampen. Den skriver aldri til `data/`. Alt den finner er
kandidater til manuell kontroll.

Den forrige piloten, [Jev-pilot for avis-OCR](JEV_NEWSPAPER_PILOT.md), spurte om
et tekstfragment er relevant. Denne spør hva et relevant referat sier.

## Beslutning

Status per 7. desember 2026: metoden virker, både på referatene arkivet alt har
koblet og på motstanderens avis. Piloten skriver fortsatt aldri til `data/`
selv. Det den finner, føres inn når en lesing fra faksimilen sier det samme, se
[Ført inn i arkivet](#ført-inn-i-arkivet-faktaboksene-i-tidens-krav). Først ut
er tretten kamper mot klubbene på Nordmøre 1982–1999, og så atten kamper fra fire
aviser i Bodø, Fredrikstad og Moss.

I tillegg har piloten levert ni kamper der faksimilen sier noe annet enn
arkivet, og funnet at medlemsbladenes resultatlister for 1960 og 1962 var feil
ført inn.

To kjøringer ligger til grunn:

| | Sunnmørsposten 1915–1934 | Tidens Krav 1945–1999 |
|---|---|---|
| Kamper | 21 med koblet, åpen utgave | 67 mot klubber fra Nordmøre |
| Referat funnet | 19 | 61 |
| Navngir målscorer for Aalesund | 12 | 29 |
| Utfall `candidates` | 5 | 16 |
| Fasit | 22 av 23 målscorere funnet, 2 av 27 kandidater feil | 55 av 68 målscorere funnet, 7 av 68 kandidater feil |
| Fasiten er lest fra | OCR-teksten | faksimilen |
| Avisa motsier arkivets resultat | 2, begge bekreftet i faksimile | 5 fanget og bekreftet, 1 oversett |

De to fasitene måler ulike ting. Den for Sunnmørsposten er lest av assistenten
fra samme OCR-tekst som Jev fikk, og sier hvor godt Jev leser OCR-teksten. Den
for Tidens Krav er lest fra bildet av siden, og sier hvor mye av det som står
på trykk piloten får med seg, OCR-feil medregnet. Ingen av dem er kontrollert
av et menneske. Se «Fasit fra faksimile».

I Sunnmørsposten lå alle feil i kamper koden selv hadde merket `needs_review`.
I Tidens Krav gjør de ikke det: 4 av 16 kamper med utfall `candidates` har en
feil mot fasiten. To mangler en målscorer, én har et fornavn som kan være to
spillere, og én fører opp spilleren som skjøt da motstanderen styrte ballen i
eget mål.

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
område og kampen der det er kontrollert at avisa har eget referat. Alle seks
er kjørt i sin helhet, se resultatene for
[Tidens Krav](#resultat-tidens-krav-19451999) og for
[de fem avisene fra andre byer](#resultat-fem-aviser-fra-andre-byer).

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

Kjørt 6. desember 2026 med `jev-1.14.0`, og på nytt dagen etter med de nye
navnereglene (se «Målt mot fasiten»), på alle spilte kamper med eksakt dato
mot KFK, Clausenengen, Braatt, Nordlandet, Dahle, Averøykameratene, Sunndal og
Surnadal.

| Tiår | Kamper | Referat | Navngir målscorer | Faktaboks |
|---|---|---|---|---|
| 1940-tallet | 14 | 10 | 3 | 0 |
| 1950-tallet | 10 | 10 | 6 | 0 |
| 1960-tallet | 11 | 10 | 10 | 0 |
| 1970-tallet | 5 | 5 | 1 | 0 |
| 1980-tallet | 15 | 14 | 8 | 7 |
| 1990-tallet | 12 | 12 | 8 | 7 |

Avisa dekket hjemmekampene i Ålesund like godt som bortekampene: 31 av 33
mot 30 av 34.

«Referat» betyr at Jev sier siden er et referat fra kampen. To av dem er det
ikke, se «Begrensninger».

| Utfall | Kamper |
|---|---|
| `candidates` | 18 |
| `no_scorers_named` | 22 |
| `needs_review` | 21 |
| Ingen avsnitt om kampen | 4 |
| Ingen åpen utgave | 2 |

Fjorten kamper har faktaboks, og ni av dem en hel målrekke. I sju ga Jev de
samme målscorerne for Aalesund som boksen. I to av de sju scoret ikke
Aalesund, og da er det eneste de to er enige om at ingen navn skal med. I de to
siste, 22. september 1991 og 2. mai 1999, var boksen og Jev uenige, og kampen
stoppet.

Det boksene sier om feltene arkivet fører:

| Felt | Nytt | Bekrefter | Avviker |
|---|---|---|---|
| Pausestilling | 8 | 6 | 0 |
| Dommer | 9 | 1 | 0 |
| Tilskuere | 2 | 1 | 2 |

Tilskuertallet avviker 20. juni 1984 (avisa 800, arkivet 500) og 11. august
1985 (avisa 400, arkivet 500).

Første kjøring brukte 2,06 millioner tokens, som er under ti cent. Den andre
trengte 45 nye kall og 0,35 millioner tokens; resten kom fra lagrede svar.

## Resultat: fem aviser fra andre byer

Desember 2026. Moss Dagblad, Moss Avis, Halden Arbeiderblad, Fredriksstad Blad
og Nordlandsposten er kjørt for alle kampene mot klubbene fra avisenes område.
Tallene er ikke målt mot noen fasit. Ingen av sidene er lest i faksimile.

| Avis | Kamper | Kandidater | Til gjennomgang | Ingen målscorer navngitt | Ikke lest |
|---|---|---|---|---|---|
| Moss Dagblad | 10 | 1 | 1 | 7 | 1 |
| Moss Avis | 10 | 2 | 2 | 6 | 0 |
| Halden Arbeiderblad | 2 | 1 | 1 | 0 | 0 |
| Fredriksstad Blad | 4 | 1 | 1 | 2 | 0 |
| Nordlandsposten | 11 | 5 | 4 | 1 | 1 |
| **Alle** | **37** | **10** | **9** | **16** | **2** |

De to som ikke ble lest: Moss Dagblad har ingen åpen utgave etter kampen
7. juli 1953, og Nordlandsposten 5. juli 1948 har ingen avsnitt Jev kjenner
igjen som referat. Kjøringene brukte 183 kall og 1,2 millioner tokens inn.

Arkivet har ingen målscorere for noen av de 17 kampene der avisene navngir
en. Navnene piloten fant:

| Kamp | Avis | Navn |
|---|---|---|
| 13.9.1936, Torp | Fredriksstad Blad | Til gjennomgang, ingen over terskelen |
| 9.7.1946, Kvik Halden | Halden Arbeiderblad | Smith |
| 10.6.1951, Kvik Halden | Halden Arbeiderblad | Ole Walderhaug, Thor Refsnes (til gjennomgang, OCR-varianter) |
| 1.8.1971, Bodø/Glimt | Nordlandsposten | Arnulf Klausen |
| 11.5.1974, Moss | Begge Moss-avisene | Kjell Bjørn Røssevold (til gjennomgang i begge) |
| 16.5.1976, Moss | Moss Avis | Hans Akslen (til gjennomgang) |
| 16.4.1979, Bodø/Glimt | Nordlandsposten | Reidar Vågnes, Bjørn Andersen |
| 9.10.1983, Bodø/Glimt | Nordlandsposten | Erik Fosse, Frode Furseth (til gjennomgang, faktaboksen er enig) |
| 28.4.1985, Grand Bodø | Nordlandsposten | Stig Kavli |
| 4.8.1985, Grand Bodø | Nordlandsposten | Tore Krogstad, Jan Erik Sørnes (til gjennomgang, faktaboksen er uenig med arkivet) |
| 29.6.1986, Grand Bodø | Nordlandsposten | Tore Brogstad |
| 12.10.1986, Grand Bodø | Nordlandsposten | Erling Ytterland, Arild Holm, Roth (til gjennomgang) |
| 13.6.1987, Bodø/Glimt | Nordlandsposten | Rune Ulvestad, Erling Ytterland (til gjennomgang, faktaboksen er uenig med arkivet) |
| 12.9.1987, Bodø/Glimt | Nordlandsposten | Tore Brokstad, Einar A. Roth, Erling Ytterland |
| 9.7.1989, Fredrikstad | Fredriksstad Blad | Rune Sunde |
| 15.8.1993, Moss | Moss Avis | Bjarte Skuseth |
| 9.7.1995, Moss | Begge Moss-avisene | Kai Birger Myrvold |

Det piloten lærte av disse avisene:

- **To aviser fra samme by kontrollerer hverandre.** Moss Dagblad og Moss Avis
  navngir samme målscorer i de to kampene begge har navn fra. Moss Avis
  navngir i tillegg to som Moss Dagblad ikke har.
- **Motstanderens avis navngir sjeldnere Aalesunds målscorere jo lenger unna
  den ligger.** Moss-avisene navngir noen i 4 av 10 kamper, Nordlandsposten i
  9 av 11. Bodø-avisa trykker faktaboks fra 1983. Moss-avisene skriver om
  hjemmelaget.
- **Faktaboksen i Moss Avis leses ikke.** Den skriver «Mål: 1-3 Bjarte
  Skuseth (75)» uten overskriften med resultat og pausestilling som
  faktaboksleseren krever. Navnet ble funnet i brødteksten i stedet.
- **Bynavnet fulgte med navnet.** Fredriksstad Blad skriver «Rune Sunde,
  Ålesunds», og OCR-en mister ringen over Å-en. Kandidaten ble «Rune Sunde
  Alesunds». «Alesund» og «Alesunds» regnes nå ikke som navn.
- **Samme mann har flere skrivemåter.** Brogstad, Brokstad og Krogstad er
  trolig én spiller, lest på tre måter over tre sesonger. Uten spillerstall
  kan ikke piloten slå dem sammen.

To faktabokser er uenige med arkivets resultat, 4. august 1985 og 13. juni
1987. De er ikke lest i faksimile.

## Ført inn i arkivet: faktaboksene i Tidens Krav

7. desember 2026 ble regelen for å skrive bestemt: bare tomme felt fylles, og
målscorere føres bare der Jev og faktaboksen er enige.

Fjorten av sidene piloten valgte i Tidens Krav har en faktaboks. Tretten av
dem er lest på nytt fra utsnitt av faksimilen og ført i
`data/discovery/facsimile-readings/tidens-krav-1982-1999.yaml`. Den
fjortende, 12. mai 1993, er en notis uten boks. Lesefila kjøres inn med
`pnpm ingest:nb-facsimile-ledger`, samme kommando som lesingene av
Sunnmørsposten bruker.

| | Kamper |
|---|---|
| Lest fra faksimile | 13 |
| Mål ført med minutt og målscorer | 10 |
| Mål holdt tilbake fordi Jev ikke bekreftet boksen | 2 |
| Mål ikke ført fordi boksen mangler minuttet for ett mål | 1 |
| Laget til klubben fra Nordmøre ført | 9 |
| Pausestilling ny | 7 |
| Dommer ny | 9 |
| Tilskuertall nytt | 4 |

De to kampene der målene er holdt tilbake:

- **22. september 1991, Surnadal (1–1).** Jev navnga ingen målscorer i
  referatet. Boksen skriver «1-0» for Aalesunds ledermål ved Kai Birger Myrold
  og «1-1» for Surnadals straffemål ved Steinar Sæter.
- **2. mai 1999, Sunndal (1–1).** Boksen har Roy M. Sunde som Aalesunds
  målscorer. Jev navnga i tillegg Stig Arne Husby, som spilte for
  Averøykameratene.

I begge er boksen tydelig i faksimilen. Målene står i lesefila med
`eventsWithheld` og kan føres når et menneske har sett på siden.

Tre tilskuertall avviker fra arkivet og er ikke rettet: 20. juni 1984 (avisa
800, arkivet 500), 11. august 1985 (400 mot 500) og 10. juli 1999 (303 mot
300).

Det lesingen fra faksimilen viste om faktaboksleseren i koden:

- **Tallene den leste, var riktige.** Resultat, pause, tilskuere, minutter og
  dommer stemte med faksimilen i alle tretten. Ett navn hadde en OCR-feil,
  «Myroid» for Myrold.
- **Den gikk glipp av deler av seks bokser.** «Tilskuere: 400» som egen linje
  nederst leses ikke, heller ikke «500 betalende tilskuere» eller «tiiskuere»
  når OCR-en har lest feil. Mållinjer på formen «1-0 10. min selvmål»,
  «KFK 1-0 Jan Åge Wiik (8. min.)» og «Mål: Jonny Sørvik (9)» leses ikke
  eller bare delvis.
- **Stillingen skrives ikke alltid med hjemmelaget først.** 12. september
  1982 og 22. september 1991 skriver boksen laget som scoret først. Koden
  regner ut hvem som scoret av stillingen og ga begge ganger målene til feil
  lag. 22. september 1991 var det grunnen til at kampen stoppet på
  `factbox_disagrees`.

## Ført inn i arkivet: faktaboksene i fire aviser fra andre byer

Samme regel og samme løype er brukt på Nordlandsposten, Fredriksstad Blad,
Moss Dagblad og Moss Avis. Atten kamper fra 1976 til 1997 har en faktaboks
ved referatet. Alle er lest fra utsnitt av faksimilen og ført i fire
lesefiler under `data/discovery/facsimile-readings/`.

| Avis | Kamper | Mål ført | Mål holdt tilbake |
|---|---|---|---|
| Nordlandsposten 1983–1987 | 8 | 5 | 2 |
| Fredriksstad Blad 1989 | 2 | 2 | 0 |
| Moss Dagblad 1976–1995 | 4 | 2 | 2 |
| Moss Avis 1993–1997 | 4 | 4 | 0 |
| I alt | 18 | 13 | 4 |

Den attende kampen, Bodø/Glimt–Aalesund 26. juni 1983, endte 0–0 og har
ingen mål å føre.

| | Kamper |
|---|---|
| Pausestilling ny | 9 |
| Dommer ny | 12 |
| Bane ny | 8 |
| Tilskuertall nytt | 8 |
| Laguttak ført | 5 |
| Kamper som ikke hadde referatlenke fra før | 5 |

Fredriksstad Blad trykker begge lag, så de to kampene i 1989 har fått
Aalesunds laguttak også.

De fire kampene der målene er holdt tilbake:

- **9. oktober 1983, Bodø/Glimt (2–1).** Boksen fører pause 2–0, men det
  andre målet i 54. minutt. Minuttet eller pausen er feil trykt.
- **13. juni 1987, Bodø/Glimt (3–2).** Boksen har Rune Ulvestad og Erling
  Ytterland (to) som Aalesunds målscorere. Jev navnga i tillegg Torfinn
  Rolandsen, som står i nabosaken om en annen kamp.
- **16. mai 1976, Moss (1–3).** Boksen gir minuttet for Aalesunds mål, men
  ikke målscoreren. Jev leste Hans Akslen i referatet i Moss Avis.
- **23. mai 1993, Moss (0–1).** Moss Dagblad fører målet i 4. minutt, Moss
  Avis i 3. minutt.

Ett tilskuertall avviker fra arkivet og er ikke rettet: 8. oktober 1989
(avisa 382 betalende, arkivet 392). To tilskuertall er trykt med «ca.» og er
ikke ført: 16. mai 1976 (1 000) og 13. juni 1987 (1 200, arkivet har 1 275).

Det lesingen viste:

- **De to boksene piloten merket `factbox_disagrees`, er tydelige i
  faksimilen.** 4. august 1985 kom uenigheten fra OCR-feil i navnene
  («Krogstad», «Jau Krik Surnes»), og boksen og Jev er enige. 13. juni 1987
  kom den fra navnet Jev hentet i nabosaken.
- **Koden flyttet minutter i to bokser.** 13. juni og 12. september 1987
  står hvert mål på egen linje med minuttet etter navnet. Koden ga målene
  minuttet fra linja over, så Einar Arne Roth fikk minuttet til Lars
  Helbostad. 28. april 1985 gikk den glipp av minuttet i «(20. min.)».
- **Moss-avisene har faktaboks på 1990-tallet.** Piloten fant ingen, fordi
  boksen står som en smal spalte med resultatet i store typer øverst og
  «Mål:» til slutt. Seks kamper har slik boks.

Ni kamper fra de fem avisene har ingen faktaboks. De er ikke ført.

## Fasit fra faksimile

De 65 sidene piloten valgte i Tidens Krav er lest på nytt fra bildet av siden.
Leseren fikk lagene og kampdatoen, men ikke arkivets resultat, ikke hvem som
hadde hjemmebane og ikke noe Jev hadde svart.

| Lest av | Sider |
|---|---|
| Bildemodellen `gpt-5.6-terra` hos OpenAI | 49 |
| Assistenten, fra utsnitt av faksimilen | 16 |

Kreditten på OpenAI-kontoen tok slutt etter 49 sider. De 16 siste, 1947 og
1988–1999, leste assistenten selv. Assistenten kontrollerte også 14 av
bildemodellens sider i faksimilen. Modellen hadde rett på tretten av dem og
manglet en målscorer på én (6. august 1967, der referatet fortsetter fra en
annen spalte). 35 sider har altså bare bildemodellens lesing bak seg. De står
i [stikkprøvelista](research/JEV_FASIT_STIKKPROVE_TIDENS_KRAV.md), klare for
kontroll av et menneske.

En hel avisside sendt som ett bilde dikter modellen navn fra. Delt i tolv
ruter i full oppløsning, med litt overlapp, leser den riktig. Det er grunnen
til at `facsimile-read-report` henter tolv utsnitt per side.

### Målt mot fasiten

| | Tidens Krav 1945–1999 |
|---|---|
| Sider med fasit | 65 |
| Navngitte målscorere funnet | 65 av 68 |
| Kandidater som var feil | 7 av 80 |
| Riktige kandidater med OCR-ens feilstaving | 6 |
| Referater gjenkjent | 57 av 58 |
| Sider uten referat tatt for referat | 1 av 4 |
| Annet resultat enn arkivet fanget | 4 av 6 |
| Flagget annet resultat uten grunn | 2 av 54 |

Hvor feilene ligger, etter utfallet piloten ga kampen:

| Utfall | Kamper | Målscorere oversett | Kandidater feil |
|---|---|---|---|
| `candidates` | 18 | 0 | 2 |
| `needs_review` | 21 | 3 | 5 |
| `no_scorers_named` | 22 | 0 | 0 |
| Ingen avsnitt om kampen | 4 | 0 | 0 |

Første måling mot fasiten fant 55 av 68. Ti av de tretten oversette var fra
1945–1964, og årsaken var den samme for nesten alle:

- **Plassforkortelsen foran navnet skjulte det.** Avisene fra den tida skriver
  «ch. Hågensen», «cl. Finsnes», «ih. Rutgerson» og «i. v. Iversen». Punktumet
  i forkortelsen fikk navnet til å se ut som første ord i en setning, og første
  ord i en setning regnes ikke som navn. Navnet ble derfor aldri en kandidat,
  og Jev ble aldri spurt om det. Samme feil rammet forbokstaven i «H. Ødegård».
  Navn etter en plassforkortelse eller en forbokstav regnes nå som navn midt i
  setningen. Det ga ti målscorere til og ingen nye feil.
- **Ingen kamp med `no_scorers_named` navngir lenger en målscorer.** Før var
  det tre.
- **De tre som fortsatt mangler, står alle i kamper som stoppet i
  `needs_review`:** Steinar Nedregård 13. mai 1962, Bugge-Aarø 6. august 1967
  (referatet fortsetter fra en annen spalte) og Myrold 22. september 1991.
- **Seks kandidater har OCR-ens stavemåte og ikke avisas,** blant dem Neergård
  for Nedregård, Refenes for Refsnes, Toiås for Tolås og Odegård for Ødegård.
  Piloten fant rett mann, men navnet kan ikke skrives av uten faksimilen.
- **Fornavn alene regnes som feil.** «Kjell» 3. juni 1962 kan være Iversen
  eller Lutentun, som begge scoret.
- **Selvmål.** 30. juli 1989 skjøt Rekdal, og en motspiller styrte ballen i
  eget mål. Fasiten fører det som selvmål, piloten som Rekdals mål. Dette og
  «Kjell» er de to feilene blant kampene som endte som `candidates`.
- **Faktaboksen 22. september 1991 ble ikke lest i det hele tatt.** Boksen
  setter minuttet mellom stillingen og navnet, «1-0 (48) Kai Birger Myrold», og
  det formatet kjente ikke koden. Nå leses det. Boksen fører Aalesunds ledermål
  som 1–0 selv om Surnadal var hjemmelag, så målet regnes til feil lag, boksen
  og brødteksten blir uenige, og kampen stopper på `factbox_disagrees`. Det er
  riktig utfall: et menneske må se på den.
- **To resultatkonflikter fanges ikke.** Kampen 14. juni 1964 ble avbrutt, og
  piloten fant ingen avsnitt om den på siden, enda notisen står der. Kampen
  14. august 1955 hadde samme sluttresultat i avisa som i arkivet, 2–0; feilen
  er hjemmelaget, og det spør ikke piloten om. Den stopper likevel på
  `unsettled_result`.
- **Tippespalten 29. juni 1999** nevner 13–2 i forbifarten og ble tatt for et
  referat. Den ga ingen kandidater.

Navnene piloten spurte om og la til side, følger nå med i beslutningen som
`dismissed`. Da kan en oversett målscorer skilles i to slag: navnet ble aldri
en kandidat, eller Jev svarte lavt på det.

Sunnmørsposten 1915–1934 ble kjørt på nytt etter endringen: 21 av 23
målscorere funnet og 3 av 27 kandidater feil, mot 22 av 23 og 2 av 27 før.
Forskjellen ligger i én kamp, Gjøa 1. juni 1925, som stoppet i `needs_review`
både før og etter. Et feillest navn falt under terskelen, og en ny OCR-variant
kom over den.

Fasiten bruker to merker. `|` skiller former for samme spiller, og `~` foran
en form sier at den er OCR-tekstens feillesing. Etternavnet alene regnes som
samme mann som det fulle navnet, fornavnet alene gjør det ikke.

## Funn om arkivet

Piloten leser avisa uten å stole på arkivets resultat. Det har avdekket feil i
arkivet som ikke handler om målscorere. Sidene er lest i faksimile hos
Nasjonalbiblioteket av assistenten, ikke av et menneske.

Funnene, kildene bak dem og hva som er gjort med hvert av dem står i
[Medlemsbladene kontrollert mot faksimile](data/MEDLEMSBLAD_KONTROLL_MOT_FAKSIMILE.md).
I korte trekk:

- **Elleve kamper er feil ført, og to uavhengige kilder er enige mot
  arkivet.** Sju har feil resultat (tre fra 1960, fire fra 1962), to har feil
  hjemmelag (KFK 14. august og 9. oktober 1955), én ble aldri spilt (Langevåg
  25. september 1955, da Aalesund møtte Molde), og én har feil dato, resultat
  og lag (Tatran Presov 1959). Alle elleve er rettet.
- **Fem kamper er lagt ut som verifiseringssaker,** fordi kildene spriker
  eller bare én er lest: Sverre 1918, Rollon 1920, Hødd 6. november 1955,
  datoen for Westbahn Linz-kampen i 1957 og den avbrutte kampen mot Braatt
  14. juni 1964.
- **Medlemsbladet for 1960 er ført inn fra feil side.** Arkivet viser til side
  69, som er en prosaoppsummering. Resultatlisten står på side 60, og ingen av
  de seksten påstandene med side 69 som kilde står i bladet.
- **Medlemsbladet for 1959 er ført inn med feil tall.** Fjorten av tjueni
  rader fra resultatlisten har et annet resultat i arkivet enn i bladet.
- **To lagoppstillinger sto ikke i kilden de viser til,** mot Westbahn Linz
  i 1957 og Tatran Presov i 1959. Begge er rettet etter referatene.

Kampen mot Sunndal 20. mai 1987 er ikke et avvik. Den endte 0–0, og Sunndal
vant straffesparkkonkurransen 4–3. Selbak 31. august 1930, der Jev svarte
0,71 på resultatspørsmålet, er fortsatt ikke kontrollert. Kampen mot Rollon
20. august 1922 er koblet til avisa samme dag, som bare har en notis.
Referatet står dagen etter.

## Begrensninger

- **Feil kamp på siden.** 25. august 1947 leste piloten Clausenengen–Rollon som
  om det var Aalesund–Nordlandet, og 15. juni 1984 kom avsnitt fra en
  guttekamp med. Begge ble merket `result_conflict` og stoppet, men av feil
  grunn. Resultatspørsmålet har altså slått ut ti ganger: sju ekte, to på feil
  tekst, én ubekreftet. Faksimilen bekrefter de sju.
- **To kamper mot samme motstander på én side** skilles ikke av
  avsnittsspørsmålet.
- **Faktabokser med hull.** Fem av fjorten bokser ga ikke hel målrekke, og
  brukes da ikke som kontroll. Pause, dommer og tilskuere leses likevel.
- **Antall mål per spiller leses ikke av Jev.** Faktaboksen gir det når den er
  hel.
- **Motstanderens målscorere** leses bare fra faktaboksen.
- **Fasiten er lest av maskiner.** 35 av 65 sider i Tidens Krav har bare
  bildemodellens lesing bak seg, og ingen side er kontrollert av et menneske.
  På de 14 sidene assistenten kontrollerte, manglet bildemodellen én målscorer.
- **Navn skrives slik OCR-en leste dem.** Seks av 73 riktige kandidater har en
  stavemåte avisa ikke bruker.
- **`candidates` er ikke feilfritt.** I Tidens Krav har 2 av 18 slike kamper en
  feil mot fasiten.
- **De fem avisene fra andre byer er ikke målt.** Det finnes ingen fasit for
  dem, og ingen av sidene er lest i faksimile.
- **Faktaboksen må ha overskrift med resultat og pausestilling.** Bokser uten
  den, som i Moss Avis, leses ikke.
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

Fasiten ligger i `packages/ingest/test/fixtures/`:
`jev-match-report-labels.yaml` for de koblede referatene og
`jev-match-report-labels-tidens-krav.yaml` for avisa. Fila for en avis gjelder
bare siden den ble lest fra. Velger piloten en annen side for kampen, måles
ikke kampen. Filene inneholder navn og egne merknader, ikke avistekst.

### Lese siden fra faksimile

`facsimile-read-report` leser sidene i en pilotrapport med en bildemodell og
skriver et utkast til fasit. Den trenger `OPENAI_API_KEY` i miljøet.

```bash
# Viser hva som ville blitt lest, uten kall
pnpm research:facsimile-read-report -- --dry-run

# Alle sidene i rapporten for Tidens Krav, eller én kamp
NODE_USE_ENV_PROXY=1 pnpm research:facsimile-read-report
NODE_USE_ENV_PROXY=1 pnpm research:facsimile-read-report -- --match 1962-08-05-clausenengen-aalesunds-fk

# En annen rapport eller en annen modell
pnpm research:facsimile-read-report -- --report .cache/jev-match-report/report.json --model gpt-5.6-terra
```

Én side er tolv bilder og rundt 36 000 tokens inn. Svarene lagres i
`.cache/facsimile-read/answers.json`, og verktøyet slutter å spørre når
tjenesten melder at kreditten er brukt opp. Utkastet
`.cache/facsimile-read/<rapport>.labels-utkast.yaml` er ikke fasit før noen har
gått gjennom det: OCR-former og selvmål måtte føres inn for hånd.

## Veien videre

1. Før inn kildepåstandene fra medlemsbladene for 1959 og 1960 på nytt fra
   resultatlistene. Listene står i
   [Medlemsbladene kontrollert mot faksimile](data/MEDLEMSBLAD_KONTROLL_MOT_FAKSIMILE.md).
2. La et menneske kontrollere et utvalg av fasiten for Tidens Krav. De 35
   sidene bare bildemodellen har lest står i
   [stikkprøvelista](research/JEV_FASIT_STIKKPROVE_TIDENS_KRAV.md).
3. Lær faktaboksleseren boksen i Moss-avisene fra 1990-tallet, og at
   minuttet kan stå etter navnet på egen linje.
4. Legg til aviser for flere byer.
5. Bygg spillerstall per sesong. Uten den gir personregisteret ingen forslag
   for 1945–1999, og skrivemåter som Brogstad, Brokstad og Krogstad blir ikke
   slått sammen.
6. Les referatene bak de atten kampene fra Tidens Krav uten faktaboks der
   piloten navngir målscorere, og før dem i en lesefil. Uten boks har de
   ikke minutter, så kampfila kan ikke ta imot målene som hendelser ennå.
7. Lær faktaboksleseren linjeformene den gikk glipp av, og at stillingen kan
   stå med laget som scoret først.

Sunnmørsposten 1936–1999 leses nå med innlogget tilgang i en egen løype, se
[arbeidslista](research/NB_INNLOGGET_ARBEIDSLISTE.md).
