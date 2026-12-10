# Datoankret avisberikelse

Denne løypa starter med en kanonisk kamp som har eksakt dato, motstander og resultat. Den er separat fra source-result-discovery, som fortsatt brukes når oppgaven er å finne hvilken kamp en udatert kildepåstand gjelder.

Den skalerte, kostnadsstyrte løypa for udaterte source-result-claims er dokumentert i [`NB_DATELESS_DISCOVERY_SCALE_PLAN.md`](NB_DATELESS_DISCOVERY_SCALE_PLAN.md).

## Status desember 2026: API-et gir ikke lenger tekst rundt treffet

Løypa under hviler på at NBs søke- og fragment-API returnerer tekst rundt søketreffet
(`fragSize`). Kontrollert 6.–7. desember 2026 gjør det ikke det lenger: både
`/items?snippets=aviser` og `/items/{id}/contentfragments` svarer med selve treffordet og
ingenting mer («... <em>Skeid</em> ...»), uansett `fragSize`. Det gjelder lukkede årganger
(Sunnmørsposten 1996 og 2004) og åpne (Tidens Krav 1984).

Følgen er at discovery fortsatt finner utgaven og siden, men at review ikke kan binde
klubbene lokalt, klassifisere sjanger eller lese kampboksfakta. En kjøring for 2000–2009
(309 kamper) fant en kandidatutgave for 307, og review ga `no_ocr_candidate` for alle.
Ingenting ble skrevet.

Det som fortsatt virker, er åpne utgaver: der kan sideteksten leses fra ALTO gjennom
IIIF-manifestet. Det er grunnlaget for `pnpm ingest:nb-result-box`, som leser
resultatboksene i Dagsavisen (åpen fra 1998). For Sunnmørsposten etter 1935 finnes det
ingen tilsvarende vei uten tilgang hos NB.

Før løypa under kjøres igjen, bør det avklares om endringen er varig, eller om den
skyldes hvor kallet kommer fra.

## Faksimilelesing med innlogget tilgang (fra 7. desember 2026)

Arkivet har fått innvilget tilgang hos NB til lukkede aviser for forsknings- og
dokumentasjonsformål. Sunnmørsposten etter 1935 leses nå i faksimile, i NBs egen viser,
etter at formålet er bekreftet for hver utgave. Det skjer for hånd, én kamp om gangen.
Ingen side hentes automatisk, og ingen avistekst eller bilder lagres.

API-et brukes fortsatt til å finne fram: IIIF-innholdssøket
(`/catalog/v1/contentsearch/{id}/search?q=`) er åpent og gir side og koordinater for
hvert treff. Med treff på motstanderen, «AaFK» og «tilskuere» på samme side kan
faktaboksen ved referatet pekes ut, og bare den leses i viseren. Søket gir ingen tekst,
så det kan ikke erstatte lesingen. Det gjør bare at en kamp koster én målrettet titt.

Det som leses, føres i `data/discovery/facsimile-readings/<avis>-<sesong>.yaml`
(kontrakt `nb-facsimile-readings@1`, skjema i
`packages/schema/src/historical/facsimile-readings.ts`): utgave, URN, side,
resultat og pause slik avisa trykte dem, bane, tilskuere, dommer med klubb, mål, kort og
laguttak med formasjon og innbyttere. Kort uten minutt og omtrentlige tilskuertall
(«ca. 500») står bare der, fordi kampfila krever minutt på kort og eksakte tall. Mål uten
minutt føres i kampfila. Da står målene og kortene med minutt i den rekkefølgen lesingen
har dem, og byttene etter dem, fordi lesingens rekkefølge er den eneste kampfila har. Navn som avisa
skriver ulikt for samme spiller, føres i `names` med formen arkivet bruker. Det er
leserens avgjørelse, og den står synlig i fila.

Tre felt gjelder motstanderens avis, som Tidens Krav. `openAccess: true` øverst i fila
sier at avisa er åpen for alle hos NB, og styrer bare hvordan kilden omtales i kampfila.
`reviewLog: false` lar gjennomgangsloggen stå urørt: den har én oppføring per kamp og
følger Sunnmørsposten, og en lesing fra en annen avis ville byttet den ut.
`eventsWithheld` på en lesing holder mål og kort ute av kampfila og sier hvorfor. Det brukes når boksen er lest, men en annen lesing av samme side ikke
bekrefter målscorerne. Pause, tilskuere, dommer og laguttak føres likevel. Et mål uten
navn stanser ellers hele lesingen, men ikke når målene er holdt tilbake. Lesingene av
Tidens Krav, Nordlandsposten, Fredriksstad Blad, Moss Dagblad og Moss Avis er beskrevet i
[JEV_REFERAT_PILOT.md](JEV_REFERAT_PILOT.md). Der Sunnmørsposten ikke har boksen, er tre kamper
lest i en annen avis, hver i sin fil: AaFK–Varegg 1982 i Bergens Arbeiderblad, AaFK–Hødd 1982
i NTB-boksen i Tidens Krav og AaFK–Ham-Kam 1990 i Hamar Arbeiderblad. Namsos–AaFK 1986 er
lest i både Sunnmørsposten og Namdal Arbeiderblad. Lokalavisa bekrefter boksen, men har ikke
Namsos' startellever.

For 2000–2004 er motstandernes aviser lest for å fylle laguttakene Sunnmørsposten ikke har:
61 lesinger i 21 filer, fra Adresseavisen, Tidens Krav, Romsdals Budstikke, Sør-Trøndelag,
Driva, Sunnmøringen, Fjordenes Tidende, Firda, Vikebladet Vestposten, Bergensavisen,
Haugesunds Avis, Aftenposten, Romerikes Blad, Ringerikes Blad, Sandefjords Blad, Tønsbergs
Blad, Lindesnes, Fædrelandsvennen, Oppland Arbeiderblad, Hamar Arbeiderblad og Glåmdalen.
Fire regler går igjen i filene:
- Et bytte får minutt bare når avisa skriver tidspunktet («fra 64.», «56. min.», «inn 81»).
  «I 25 min.» er spilletid, og et nakent tall bak navnet kan være begge deler. Da føres
  byttet uten minutt.
- Et laguttak der en spiller står med bare etternavn eller ett navn («Karim», «Flaco»),
  føres ikke. Det gjelder Tromsdalen i begge kampene 2001, Kongsvinger borte 2001 og Dahle
  hjemme 2000.
- Et tilskuertall som er rundet av til hele femti eller hundre og ikke stemmer med arkivets
  telling, føres i `attendanceApprox`. Andre tall som spriker, føres som de står og blir en
  uenighet på kampen.
- Mangler avisa et straffemerke som arkivet har, holdes målrekka tilbake med
  `eventsWithheld` (Mandalskameratene–AaFK 2001). Ellers ville forskjellen i måltype sett ut
  som uenighet om målscorer.

Referatene i Tidens Krav fra 1948–1954 har ingen boks. Målscorere, minutter og dommer står i
løpende tekst, og spillerne kalles ofte bare ved plassen på laget («i.h.», «c.l.»). Lesingene
står i `tidens-krav-1948-1954.yaml`. Minutt i andre omgang er regnet fra pause og ført med 45
lagt til, og «åtte minutter før slutt» er ført som 82. Mangler navnet på én målscorer, er
hele mållista holdt tilbake med `eventsWithheld`. Kampene der avisa bare har resultatet i en
spalte, er ikke lest.

Laguttaket føres bare når boksen gir elleve fra start. Et innbytte blir en hendelse i
kampfila bare når avisa sier både minuttet og hvem som gikk ut. Karakterene i
«Spillerbørsen» er en vurdering og føres aldri. Fra 2001 gir Sunnmørsposten AaFKs lag i
spillerbørsen og motstanderens i boksen:

- 2001: innbytteren står som «(Sub NN. minutt)» under spilleren han erstattet.
- 2002: innbytteren står i parentes rett under spilleren han erstattet. «Sum 11
  spillere» skiller de elleve som startet fra innbytterne. Står innbytteren øverst i
  en ny spalte, eller uten parentes, er det uklart hvem han erstattet, og bare minuttet
  føres.
- 2003: innbytteren har egen rad i spillerbørsen, med minuttet han kom inn og hvem han
  erstattet («Inn 69. min. for Skumawitz»). Står det hvor lenge han spilte («Spilte 28
  minutter for Sandø»), regnes minuttet fra 90, her 62. «Etter pause» eller 45 minutter
  gir 46. Motstanderens innbyttere står i boksen som «(Navn fra NN.)» etter spilleren de
  erstattet.
- 2004: spillerbørsen er et rutenett med to bilder i bredden. Den står øverst i venstre
  spalte eller ytterst til høyre på siden, og «Sum 11 spillere» markerer bunnen.
  Innbytteren har egen rute med «Inn 54. min. for J. Hansen» under navnet. Står bare
  minuttet, føres bare minuttet. Mot Hødd står begge lagenes spillerbørser side om side,
  og begge laguttakene er hentet derfra. Boksen kan stå på en annen side enn referatet,
  og et treff på «Dommer» kan høre til en annen kamp. Les derfor kamptittelen i boksen
  før noe føres.
- 2005: boksen gir resultat og pause, bane, tilskuere, målrekka med minutt, målsjanser,
  dommer med klubb, gule og røde kort, og motstanderens lag med formasjon («LILLESTRØM
  (4-2-1-3)»). Tilleggstid står i målrekka som «90+1». AaFKs lag står i spillerbørsen
  som før, med innbytterne på egne rader («Inn 87. minutt for Ekeberg»). Står det «inn
  for dos Santos etter 85 minutter», føres 85, fordi avisa bruker uttrykket slik hele
  sesongen. Cupkampene har ingen spillerbørs. Der gir boksen begge lagene, eller bare
  det ene.
- 2006: spillerbørsen er et bildegalleri med to bilder i bredden, øverst i venstre spalte,
  og står ofte på siden før faktaboksen. Innbytterne har egne ruter, som regel med minutt
  og hvem de erstattet («Inn for Olsen i 72. min.»). Mangler minuttet, føres innbyttet
  uten. Boksen gir motstanderens lag med formasjon og innbyttere i parentes. Mot Hødd har
  begge lagene egen spillerbørs, og Hødds laguttak er hentet derfra. NB stenger en utgave
  i to timer etter at den er vist. Les derfor boksen og spillerbørsen i samme besøk.
- 2007: AaFKs lag står i spillerbørsen, oftest på nabosiden til referatet, og
  motstanderens i boksen med formasjon og innbyttere. Børsen sier med egne ord når
  innbytterne kom inn og for hvem. «Til 2. omgang» eller «fikk bare en omgang» gir 46. Kom to
  inn samtidig uten at det står hvem som erstattet hvem, føres de uten `replaced`, og
  kampfila får ingen innbyttehendelse for dem. Målsjansene og tallet etter dommerens navn,
  som er en karakter, føres ikke. NM-boksene fra kampene mot lag i distriktet er på nynorsk
  og gir ofte bare AaFKs lag.
- 2008: som 2007, men boksen gir som regel bare motstanderens lag, også i seriekampene.
  Børsen fører innbytteren med «Inn NN. min. for» og navnet, noen ganger bare «Inn 32.
  minutt» uten hvem han erstattet. Da føres bare minuttet. I NM mot Hødd står innbytterne i
  parentes under spilleren de erstattet, som i 2002.
- 2009: boksen gir motstanderens lag med formasjon og innbyttere i parentes i seriekampene,
  og AaFKs lag eller begge i cupkampene. AaFKs lag står i spillerbørsen, med innbytterne på
  egne rader med minutt og hvem de erstattet. Cupfinalen står som 2–2 etter ekstraomganger i
  toppen av boksen. Hvordan målene fordelte seg på ordinær tid og ekstraomganger, står i
  lesingens `note`.
- 1980: de fleste referatene fra 3. divisjon har ingen faktaboks. Der det er en boks, gir den
  resultat og pause, bane, mål med minutt, kort, dommer med klubb og tilskuere, men ikke
  laguttak. Ellers leses minutt, dommer og tilskuere i referatteksten. Flere referater teller
  minuttene fra pause. Da er 45 lagt til, og lesingens `note` sier det.
- 1981: de fleste referatene fra 3. divisjon har ingen faktaboks. Der det er en boks, gir den
  resultat og pause, bane, tilskuere, mål med minutt, dommer med klubb og kort, men ikke
  laguttak. Ellers leses minutt, dommer og tilskuere i referatteksten. Mål uten minutt føres
  i den rekkefølgen referatet gir dem. AaFKs annonse i avisa dagen før gir avsparkstiden for
  hjemmekampene.
- 1982: boksen står under kamptittelen («ÅFK–Steinkjer 1–1 (0–0)») og gir bane,
  tilskuere, målrekka med minutt («Mål: 1–0 Harald Thorsen (60)» eller «65 min. 1–0»),
  dommer med klubb og gule kort. Den har ikke laguttak. «Ca. 2000 tilskuere» føres som
  `attendanceApprox`. Bortekampene står ofte uten bane, og banen tas da fra referatet.
  Noen kamper har bare et referat uten minutter og er ikke ført.
- 1983: boksen står ved referatet og gir det samme som i 1982, og i tillegg AaFKs lag med
  innbytterne i parentes («Jarle Myking (75 min. Erik Fosse)»). Noen bokser gir begge lag.
  Stjernene etter laget er en vurdering og føres ikke. Kallenavnet «Bobbo» Aam føres som
  John Helge Aam.
- 1984: NM-boksen er som i 1982, uten laguttak. Boksen fra Atlanten gir innbytterne i
  stedet for dommeren. Uten startelleveren føres de ikke, men står i lesingens `note`.
  Seriekampboksen gir i tillegg AaFKs lag med innbyttere, minutt og hvem de erstattet, og
  noen ganger motstanderens lag. To bokser gir laget bare med etternavn. Fotballrunden i
  lørdagsavisa gir dag og avsparkstid for helgens kamper.
- 1985: boksen er som i 1983, med AaFKs lag og innbytterne i parentes. Gule kort står uten
  minutt. En boks som lister flere spillere enn elleve uten å si hvem som gikk ut, gir ikke
  laguttak.
- 1986: boksen er som i 1985. Noen bokser gir laget bare med etternavn. Fornavnene tas da
  fra de andre boksene samme år, og det står i lesingens `note`. Står en spiller hos
  motstanderen bare med etternavn, føres ikke det laget.
- 1987: boksen er som i 1986. Etter uavgjort gir boksen straffesparkkonkurransen. Kampfila
  har ikke noe felt for den, så den står i lesingens `note`.
- 1988: boksen er som i 1987. Står laget bare med etternavn, og ingen annen boks samme år
  gir fornavnene, føres ikke laget. Kampprogrammet i avisa dagen før gir dag og avsparkstid
  for seriekampene. En boks som gir færre enn elleve spillere, gir ikke laguttak.
- 1989: boksen heter «kampfakta» fra juni, men innholdet er som i 1988.
- 1990: boksen heter «kampfakta» hele året og er som i 1989. En boks der laget mangler et
  navn, føres uten lag.
- 1991: boksen er som i 1990. Innbytterne står i parentes etter spilleren de erstattet
  («Roger Lervik (Kai Birger Myrold 70. minutt)»). Tallet etter dommerklubben og stjernene
  under laget er vurderinger og føres ikke. NM-boksene kan stå uten laguttak. Er
  Sunnmørsposten og Tidens Krav uenige om et målminutt, holdes målene tilbake med
  `eventsWithheld`.
- 1992: boksen har ikke laguttak lenger. AaFKs lag står i poengbørsen på samme side, med
  innbytterne i parentes under spilleren de erstattet («(Petter Hagen 58. min.)»). Mot Hødd har
  børsen begge lagene. Poengene i børsen og tallet etter dommerens klubb føres ikke. Et omtrentlig
  tilskuertall («Ca. 700») står som `attendanceApprox` i lesingen.
- 1993: boksen og børsen er som i 1992. Mot Hødd har spelarbørsene begge lagene og gir
  spilletid («i 7 min.»), ikke innbyttingsminutt, så byttene føres uten minutt. Står innbytteren
  på egen rad med minutt, føres bare minuttet. For kampene mot Moss er lesingene fra Moss Avis og
  Moss Dagblad lest først. Der Sunnmørsposten avviker, holdes mål og kort tilbake.
- 1994: boksen heter «fakta» og står ved referatet. Den gir divisjon, resultat med pause,
  bane, tilskuere, målrekka med stilling og minutt, dommer med klubb og gule kort, men ikke
  laguttak. Tallet etter dommerens klubb og «Stjerner AaFK» er vurderinger og føres ikke.
  Avisa har ingen spillerbørs for AaFK, og resultatspalten på sportssidene gir bare
  resultater og tabeller. Dagsordet står i ingressen, i bildeteksten eller i referatet, ikke
  i boksen. Boksene fra Ørsta er på nynorsk. I NM gir boksen sluttresultatet etter
  ekstraomgangene, og målrekka viser med minutt over 90 hvordan målene fordelte seg. Et mål
  uten minutt («1–11 Klausen») gjør at hendelsene ikke føres. Lagene er lest i andre aviser:
  Adresseavisen trykker begge lagene for kampene mot lag fra Trøndelag og Sunndal, og
  lokalavisene trykker laget til sin egen klubb.
- 1995: boksen heter «fakta» og gir resultat med pause, bane, tilskuere, målrekka med stilling
  og minutt, dommer med klubb og kortene. AaFKs lag står i spillerbørsen («AaFK-børsen»,
  «Poengbørs AaFK» eller «Spillerbørs AaFK»), med innbytteren i parentes under spilleren han
  erstattet. Står innbytteren på egen rad med minutt, føres bare minuttet. Mot Sogndal i mai og
  i to av NM-kampene har avisa ingen børs. Mot Molde i NM står begge lagene. Karakterene i børsen
  og tallet etter dommerens klubb føres ikke. For kampene mot Moss er lesingene fra Moss Avis og
  Moss Dagblad lest først. Der Sunnmørsposten avviker, holdes mål og kort tilbake.
- 1996: boksen heter «fakta» og er som i 1995. AaFKs lag står i «AaFK-børsen», med innbytteren
  i parentes under spilleren han erstattet. Står innbytteren på samme rad som en spiller, med
  minutt og karakter, er det uklart hvem han erstattet, og bare minuttet føres. To børser
  oppgir hvor lenge innbytteren spilte («i 38 min.»), ikke når han kom inn. Da føres ingen
  minutt. Mot Hødd hjemme og borte står begge lagene. I NM mot Skarbøvik har avisa ingen børs.
  Karakterene i børsen og tallet etter dommerens klubb føres ikke.
- 1997: faktaboksen står ved referatet og gir resultat og pause, bane, tilskuere, målrekka
  med minutt, dommer med klubb og kortene uten minutt. AaFKs lag står i spillerbørsen, med
  innbytterne i parentes under spilleren de erstattet. Mot Hødd har begge lagene egen børs,
  ellers står bare AaFKs lag. En innbytter som spilte lenge nok til å få karakter, står på egen
  rad, som «Navn (46. min.)», uten å si hvem han erstattet. Da føres bare minuttet. Karakterene
  i børsen og tallet etter dommerens klubb føres ikke.
- 1998: som i 1997. Fra høsten skriver flere børser spilletid («i 21 min.») i stedet for
  innbyttingsminutt. Da føres hvem som gikk ut, og minuttet regnes som 90 minus spilletiden.
- 1999: boksen heter «fakta» og gir resultat og pause, bane, tilskuere, målrekka med minutt,
  dommer med klubb og kortene uten minutt. Den har ikke laget, og det er ingen spillerbørs ved
  referatet. Bare returkampen i kvalifiseringen mot Tromsdalen har «AaFKs lag» med innbyttere.
  «Stjerner AaFK» er en vurdering og føres ikke, og det gjør heller ikke tallet etter dommerens
  klubb.
- En boks som strider mot seg selv, for eksempel en spillerbørs uten en av målscorerne,
  gir ikke laguttak. Det står i lesingens `note`.
- Et innbytte i tilleggstid («92. min.») føres uten minutt, fordi lesingen ikke har
  tilleggstid for innbyttere og kampfila skriver 90+2, ikke 92. Det samme gjelder «på
  overtid».
- En pausestilling som ikke går opp med målrekka, føres ikke. Et straffespark som ble
  reddet eller gikk utenfor, føres bare i `note` når minuttet mangler.

```bash
pnpm ingest:nb-facsimile-ledger -- --ledger data/discovery/facsimile-readings/sunnmorsposten-2000.yaml
pnpm ingest:nb-facsimile-ledger -- --ledger data/discovery/facsimile-readings/sunnmorsposten-2000.yaml --write
```

Kommandoen henter ingenting. Den kontrollerer at hver lesing går opp i seg selv
(målrekka mot resultatet og målene før pause mot pausen) og mot arkivets resultat, og
fører så tomme felt inn etter regelen i `packages/ingest/src/enrich.ts`. Den lenker
referatet fra `externalReports` og fører gjennomgangen i
`newspaper-enrichment-reviews.yaml` som `reviewMethod: facsimile`,
`facsimileReviewed: true`. Baner som ikke finnes i arkivet, blir stående tomme og
listet. En berikelse oppretter ikke baner. Kjøres samme utgave inn igjen med `--write`,
beholder gjennomgangen `fieldsAdded` fra første kjøring. Er avisa uenig med kampfila om hvem
som scoret, føres uenigheten som konflikt på kampen. Rene minuttavvik meldes som `MINUTT`.

Sesongen 2000 er lest først: 23 kamper i 2. divisjon og NM, alle med faktaboks. Så
fulgte 2001 (33 kamper) og 2002 (34 av 36) i 1. divisjon og NM, 2003 (alle 31 kamper)
i Tippeligaen og NM og 2004 (alle 33 kamper) i 1. divisjon og NM. 2005 og 2007 er lest
med alle 30 kamper i Tippeligaen og NM, 2006 med alle 34 i 1. divisjon og NM, 2008 med alle
32 kamper i Tippeligaen, NM og kvalifiseringen mot Sogndal, og 2009 med alle 37 i Tippeligaen
og NM. Fra tiden før 2000 er 1980 lest med de 21 seriekampene i 3. divisjon som manglet, og 1981 med de 18 som manglet. Begge er opprettet fra lesingen. 1982 er lest, med 20 av 24 kamper i 2. divisjon og NM, og 1983 med alle 24 i 2. divisjon og NM. Nivå 2 het 2. divisjon fram til 1990. 1984 er lest med alle 26 kampene i 3. divisjon og NM. De 22 seriekampene er opprettet fra lesingen. 1985 er lest med alle 22 kampene i 2. divisjon, 1986 med 21 av 22 og 1987 med alle 22. 1988 er lest med alle 24 kampene i 2. divisjon og NM. De 22 seriekampene er opprettet fra lesingen. 1989 er lest med alle 22 kampene i 2. divisjon, og 1990 med 25 av 26 kamper i 2. divisjon og NM. Nivå 2 heter 1. divisjon fra 1991, og 1991 er lest med 24 av 25 kamper i 1. divisjon og NM. 1992 er lest med alle 24 kamper i 1. divisjon og NM, og 1993 med alle 25. 1994 er lest med alle 24 kampene i 2. divisjon, som da var nivå 3, og NM, og 1995 med alle 25 kampene i 1. divisjon og NM. 1996 er lest med alle 23 kampene i 1. divisjon og NM. 1997 er lest med alle 27 kamper i 1. divisjon og NM, og 1998 med alle 29. 1999 er lest med alle 25 kampene i 2. divisjon, som da var nivå 3, NM og kvalifiseringen. For Velledalen/Ringen–AaFK
i NM og Åsane–AaFK i 2002 er det ikke funnet noen utgave med referat. Ekstraomganger og
straffesparkkonkurranse leses av boksen, men fylles ikke av kommandoen. Et avvik der,
som AaFK–Tromsø i NM 2002, meldes og rettes for hånd. Avvikene og det som gjenstår, står i
[`research/NB_INNLOGGET_ARBEIDSLISTE.md`](research/NB_INNLOGGET_ARBEIDSLISTE.md).

## Produksjonsflyt

1. Regenerer køen med `pnpm data:newspaper-enrichment-status`.
2. Velg sesong eller kamp deterministisk fra `data/discovery/newspaper-enrichment-status.yaml`.
3. Kjør discovery, for eksempel `pnpm ingest:nb-newspaper-batch -- --from 1979 --to 1979`.
4. Kjør `pnpm data:nb-newspaper-review -- --report <rapport>`. NB OCR-API er godkjent reviewgrunnlag for denne datoankrede canonical-løypa.
5. Bruk `--write` for å knytte korrelerte avisutgaver og entydig ankrede kampboksfakta additivt til canonical data.
6. Kjør statusgeneratoren på nytt. Etter en sesongbatch regenereres også `pnpm data:discovery-status`, slik at PR #212-restkøen kan avstemmes mot nye kamper og avisbevis.

Standardvinduet er D-2 til D+2. Dersom første pass ikke har en sterk kandidat, utvides det til D-3 til D+3. Begge radiusene kan overstyres med `--window-days` og `--expanded-window-days`. Resultatet påvirker rangeringen, men filtrerer aldri bort en kandidat. Mandagsutgaven får høyest datoprioritet etter en søndagskamp.

Discoveryrapporten ligger under `.cache/ingest/nb-newspaper-batch/`. Den bevarer flere kandidatutgaver og flere evidensbiter fra samme utgave, men ingen OCR-tekst. Kandidatene klassifiseres som kampreferat, resultatnotis, forhåndsomtale, laguttak, resultatbørs, tabell, terminliste, annonse eller ukjent.

## Reviewregler

### Produksjonspolicy

En Sunnmørsposten-utgave kan kobles til en canonical kamp uten obligatorisk faksimilekontroll når kampen har eksakt dato, kjent sluttresultat og begge klubber, OCR binder klubbene lokalt i samme kampkontekst innen søkevinduet, sjanger og tidsplassering passer, og ingen samtidig kamp gjør koblingen tvetydig. Resultatet er et rangeringssignal; et avvik blir `conflict_candidate` og overskriver aldri canonical data.

Policyen registreres ærlig som `reviewMethod: ocr_api` og `facsimileReviewed: false`. Den bygger på et manuelt kontrollert utvalg av 1979-faksimilene som ga 100 prosent korrekt kampkobling. Det betyr ikke at alle 39 faksimiler ble kontrollert.

- `ocr_correlated` betyr at begge klubber står lokalt bundet i relevant avisstoff innen søkevinduet. `reviewMethod: ocr_api`, `facsimileReviewed: false` og null visuelt kontrollerte sider skal alltid følge funnet.
- `no_ocr_candidate` betyr at API-et ikke ga en lokalt bundet kandidat. Det er ikke det samme som et visuelt fastslått `not_found`.
- `candidate_found` og `candidate_review` er rå discoveryutfall og skal ikke skrives direkte til canonical data.
- `not_found` er et gyldig terminalt reviewutfall etter at det konfigurerte vinduet er undersøkt.
- En tabell, terminliste eller annonse bekrefter ikke at kampen ble spilt.
- Et avvikende resultat registreres som `conflict_candidate`. Canonical data overskrives ikke automatisk.
- Artikkelen gjennomgås komplett for dato, hjemme/borte, konkurranse, arena, avspark, publikum, dommer, pause, lag, mål, kort, bytter og kildeførte historiske observasjoner.
- Personer opprettes ikke fra tvetydig OCR.
- Skalarfakta kan skrives additivt når de kommer fra den samme lokalt forankrede kampboksen, har én plausibel tolkning og canonical felt mangler. Personnavn krever i tillegg en eksplisitt rollemarkør, som `Dommer: Navn`.
- Avis-OCR lagres ikke i repoet. Reviewledgeren kan lagre NB-id, URN, permanent lenke, utgivelsesdato, side, sikker tittel, strukturerte fakta og en kort note.

OCR-feltets sidenummer er det trykte sidenummeret. NB-viseren bruker nullbasert
`page`-parameter, slik at trykt side 1 lenkes med `?page=0`. Den visuelle
kalibreringen er dokumentert i `docs/NB_NEWSPAPER_FACSIMILE_PILOT.md`.

`canonicalLinked` betyr bare at avisutgaven er knyttet til kampen. Statusen skiller dette fra `hasSmpMention`, `hasMatchReport`, `hasPostMatchEvidence`, faktaskriv, konflikt og `enrichmentStatus`. Konflikter, preview-only, fixture-only, svake kandidater og manglende OCR-kandidat blir i residualkøen. Et sterkt, etterkampbasert kampreferat eller resultatnotis kan gjøre berikelsen komplett.

Denne policyen gjelder bare `canonical kamp -> datoankret samtidig avis -> OCR-berikelse`, fordi kampidentiteten allerede er etablert uavhengig. Den gjelder ikke udaterte source-results, ukjent kampidentitet, medlemsblad-OCR, retrospektive lister, personhistorikk uten kjent hendelse eller PR #212-hypoteser. De generelle kildekritiske guardrails gjelder uendret der.

1979-resultatene er dokumentert i `docs/NB_CANONICAL_NEWSPAPER_1979_PILOT.md` og fungerer som regresjonsgrunnlag for videre sesongbatcher.
