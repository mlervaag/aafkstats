# Arbeidsliste for innlogget lesing hos NB

Fra 7. desember 2026 har arkivet innlogget forsknings- og dokumentasjonstilgang til de
lukkede avisene hos Nasjonalbiblioteket. Hvordan lesingen gjøres og føres, står i
[`../NB_CANONICAL_NEWSPAPER_ENRICHMENT.md`](../NB_CANONICAL_NEWSPAPER_ENRICHMENT.md). Denne
lista holder rede på hva som er lest, hva lesingen fant, og hva som gjenstår.

## Lest

| Sesong | Avis | Kamper lest | Ikke funnet |
| --- | --- | --- | --- |
| 2000 | Sunnmørsposten | 23 av 23 | |
| 2001 | Sunnmørsposten | 33 | |
| 2002 | Sunnmørsposten | 34 av 36 | Velledalen/Ringen–AaFK (NM), Åsane–AaFK 2. juni |
| 2003 | Sunnmørsposten | 31 av 31 | |
| 2004 | Sunnmørsposten | 33 av 33 | |
| 2007 | Sunnmørsposten | 30 av 30 | |
| 2008 | Sunnmørsposten | 31 av 32 | Tromsø–AaFK 24. august er ikke lest ennå |

Lesingene ligger i `data/discovery/facsimile-readings/`. Alle er kjørt inn med
`ingest:nb-facsimile-ledger`, og en ny kjøring endrer ingenting.

## Rettet for hånd

Kommandoen fyller bare tomme felt og fører ikke hendelser inn i kamper som har hendelser fra
før. Det lesingen fant, er derfor rettet for hånd, med unntak i
`data/preservation-exceptions.yaml`. Der to kilder er uenige om noe annet enn en avskrift,
står avgjørelsen og begrunnelsen som en konflikt i kampfila.

- `2002-08-28-aalesunds-fk-tromso` (NM): ekstraomgangene endte 2–0, ikke 0–0. Begge målene
  falt etter 90 minutter hos både rsssf og Sunnmørsposten.
- `2002-07-14-aalesunds-fk-raufoss-il`: Aarøys andre mål kom på overtid (90+3), ikke i 45.
  Med målet før pause hadde pausestillingen vært 4–1, ikke 3–1.
- Overtidsmål som sto uten tilleggstid: `2002-04-21-raufoss-il-aalesunds-fk` (90+3),
  `2002-06-19-fk-haugesund-aalesunds-fk` (45+2) og `2002-10-06-aalesunds-fk-fk-haugesund`
  (90+2). Fra 2003: `2003-04-26-aalesunds-fk-sk-brann` (90+1),
  `2003-06-22-molde-fk-aalesunds-fk` (90+3 og 90+5) og `2003-08-16-aalesunds-fk-rosenborg-bk`
  (90+1). Fra 2004: `2004-04-25-aalesunds-fk-stromsgodset` (90+2) og
  `2004-10-24-aalesunds-fk-kongsvinger` (90+3).
- OCR-feil i målscorerne: «Trond Fredrik Lundvigsen» er Trond Fredriksen
  (`2002-04-21-raufoss-il-aalesunds-fk`), og «Frednk Thorsen» er Fredrik Thorsen
  (`2001-07-29-aalesunds-fk-sandefjord`).
- `2002-06-26-aalesunds-fk-sogndal`: «Tor H. Aarøy» og «Nils O. Sandø» er skrevet fullt ut.
- Dommernavn kuttet ved et punktum: «Erik R. Sannerholt»
  (`2001-08-12-mandalskameratene-aalesunds-fk`), «Hans Christian Stormoen»
  (`2002-09-24-skeid-aalesunds-fk`), «Jon E. Skjervold» (`2002-10-27-aalesunds-fk-sandefjord`
  og `2004-06-27-kongsvinger-aalesunds-fk`) og «Petter K. Poppe»
  (`2006-07-16-kongsvinger-aalesunds-fk`). Feilen lå i parseren for resultatboksene i
  Dagsavisen (`nb-result-box`), som stoppet ved første punktum. Den er rettet, og de fulle
  navnene er lest av de samme boksene på nytt.

## Avvik som står åpne

Hvert punkt må vurderes mot de andre kildene for kampen før noe endres. At Sunnmørsposten
sier noe annet, betyr ikke at avisa har rett.

- `2001-08-01-l-f-honefoss-aalesunds-fk`: arkivet har Jon Kenneth Svendsen som scorer i
  9. minutt, avisa Garret Kusch i 10.
- `2002-07-14-aalesunds-fk-raufoss-il`: dommer «Bjørn Gunnar Sælen» i arkivet (som i to
  andre kamper), «Bjørn Helge Sælen» hos avisa.
- `2002-04-21-raufoss-il-aalesunds-fk`: avisa skriver både «Christian» og «Kristian» Johnsen.
  Arkivet har 714 tilskuere, avisa 718.

Skrivemåter der arkivet og avisa er uenige:

- `2001-05-16-hodd-aalesunds-fk`: Harald Aasland «Ruse» eller «Riise».
- `2001-08-12-mandalskameratene-aalesunds-fk`: «Tor Henning Hamre» eller «Tom Henning Hamre».
- `2001-08-27-valerenga-aalesunds-fk`: Knut «Hovel» eller «Haavel» Heiaas.
- `2002-05-12-tromsdalen-aalesunds-fk`: dommer «Johnny Dittefsen» eller «Jonny Ditlefsen».
- `2002-06-19-fk-haugesund-aalesunds-fk`: dommer «Thor» eller «Tor» Haaversen.
- `2007-06-10-tromso-aalesunds-fk` og `2007-10-28-valerenga-aalesunds-fk`: arkivet har
  dommeren som «Svein-Erik Edvardsen» og «Svein Erik Edvartsen», avisa «Svein-Erik Edvartsen»
  begge gangene.
- `2007-06-13-volda-aalesunds-fk`: dommer «Helge Roar Åndal» eller «Aandal».

Tilskuere: `2001-06-10-aalesunds-fk-kjelsas` har 800 i arkivet, 703 hos avisa.
`2001-07-15-byasen-aalesunds-fk` har 130 i arkivet, 120 hos avisa.
`2003-10-18-aalesunds-fk-molde-fk` har 11 000 i arkivet, 9 667 hos avisa.

Fra 2007. Disse må rettes i en egen PR, med unntak først:

- Overtidsmål som står uten tilleggstid: `2007-06-17-aalesunds-fk-stabaek` (Hauger, 90+2),
  `2007-07-02-rosenborg-bk-aalesunds-fk` (keeper Adin Brown, 90+4) og
  `2007-09-17-aalesunds-fk-stromsgodset` (Aubynn, 90+3).
- `2007-09-17-aalesunds-fk-stromsgodset`: scoreren heter «Jeffey Aubynn» i arkivet. Det er
  Jeffrey Aubynn, som han heter i laguttaket.
- `2007-06-13-volda-aalesunds-fk` (NM): kampen sto 0–0 etter ordinær tid, og alle fire målene
  falt i ekstraomgangene. Arkivet har likevel `extraTime` 0–0. Arkivet har også Johnny Nerbø
  som straffescorer i 119. minutt, men boksen viser at Nerbø ble byttet ut i 82. Boksen fører
  ikke Voldas mål, så scoreren må finnes i en annen kilde.

Målminutter som skiller med ett minutt: `2001-08-12` Mandalskameratene (flere mål),
`2001-09-23` Kjelsås, `2002-05-20` Tollnes, `2002-06-16` Strømsgodset, `2002-07-07` Oslo Øst,
`2002-09-08` HamKam, `2002-09-15` Åsane (54 eller 56), `2002-09-24` Skeid og
`2002-08-28` Tromsø (97 eller 98) og `2003-10-18` Molde (straffe i 77 eller 78). Fra 2007:
`2007-04-15` Sandefjord (alle tre), `2007-05-16` Strømsgodset, `2007-05-28` Viking (Soma 80
eller 81, Pimpong 81 eller 83), `2007-09-02` Lyn (tre mål) og `2007-09-30` Tromsø (tre mål). Slike forskjeller er vanlige mellom kilder. De bør bare
rettes når en tredje kilde avgjør.

### 2004

Målminuttene i arkivet for 2004 er for det meste lest av resultatboksene i Dagsavisen.
Sunnmørsposten skiller seg fra dem i 17 av 33 kamper, oftest med ett eller to minutter. Det
gjelder `2004-04-12` Haugesund, `2004-04-18` Skeid, `2004-04-25` Strømsgodset, `2004-05-02`
Pors, `2004-05-09` Mandalskameratene, `2004-05-31` Vard, `2004-06-06` Sandefjord,
`2004-06-09` Kongsvinger (NM), `2004-06-20` Hønefoss, `2004-06-27` Kongsvinger, `2004-07-04`
Moss, `2004-08-28` Hødd, `2004-09-05` Tromsdalen, `2004-09-26` Sandefjord, `2004-10-03`
Bryne, `2004-10-17` Hønefoss og `2004-10-31` Moss. Regelen over gjelder også her.

- Målscorere: i `2004-04-12-aalesunds-fk-fk-haugesund` har arkivet Rune Wiken (32) og
  avisa Christian Grindheim (33). I `2004-10-03-bryne-aalesunds-fk` har arkivet Austnes på
  to mål (85 og 87), avisa Austnes i 84 og Trond Fredriksen i 88.
- Straffe hos avisa, vanlig mål i arkivet: Theting for Skeid (`2004-04-18`, 36 eller 37),
  Ørsal for Hødd (`2004-08-28`, 60) og Rune Johansen mot Tromsdalen (`2004-09-05`, 88
  eller 89).
- Tilskuere: `2004-06-20` Hønefoss har 4 447 i arkivet og 4 477 hos avisa, `2004-09-26`
  Sandefjord 4 444 og 4 544, og `2004-10-24` Kongsvinger 4 789 og 5 046.
- Skrivemåter i arkivet: dommer «Svein-Erik» eller «Svein Erik» Edvartsen (`2004-04-25`) og
  «Kjell Alseth» eller «Kjell Ahlseth» (`2004-06-13`). Selvmålet i `2004-06-09` står på
  «Kim Deinhoff», ellers heter keeperen Kim Deinoff. Arkivet har «Vegard Berg-Johansen»
  (`2004-09-05`), «Kristian Simonsen» (`2004-09-19`) og «Jon André Fredriksen»
  (`2004-10-31`), der avisa og de andre kampene har Vegard Berg Johansen, Christian
  Simonsen og John André Fredriksen. Skeids scorer i `2004-04-18` heter Ånensen, Hågensen
  eller Håkonsen.

### 2008

Disse må rettes i en egen PR, med unntak først, som funnene fra 2007:

- Overtidsmål som står uten tilleggstid: `2008-04-05-aalesunds-fk-sk-brann` (Selimovic,
  90+3), `2008-07-09-hodd-aalesunds-fk` (Aarøy, 90+2), `2008-07-12-aalesunds-fk-tromso`
  (Rushfeldt, 90+3) og `2008-11-08-sogndal-aalesunds-fk` (Silva, 90+4).
- `2008-06-04-asane-aalesunds-fk` (NM): kampen sto 3–3 etter ordinær tid, og tre mål falt i
  ekstraomgangene (Silva 95, Gjesdal 105 og Fløtre 114). Arkivet har likevel `extraTime`
  0–0, som Volda-kampen fra 2007. Fem målminutter i ordinær tid skiller seg også, med opptil
  sju minutter: Hansen 9 eller 8, Aarøy 53 eller 60, Silva 61 eller 64, Parr 63 eller 66 og
  Raunehaug 78 eller 80 (arkivet først).
- Målscorere: i `2008-10-26-lyn-aalesunds-fk` har arkivet Kim Holmen i 62. minutt, avisa
  Espen Hoff. I `2008-11-08-sogndal-aalesunds-fk` har arkivet selvmål av «Lubieniecki» i 61.,
  avisa selvmål av Lukasz Nadolski i 60. I `2008-07-09-hodd-aalesunds-fk` har arkivet selvmål
  av Oddbjørn Lie. Avisa sier ikke hvem som laget det.
- `2008-11-08-sogndal-aalesunds-fk`: dommer Roy Helge Olsen i arkivet, Kristoffer Helgerud
  hos avisa.
- Tilskuere: `2008-08-30-aalesunds-fk-fredrikstad` har 9 741 i arkivet og 9 731 hos avisa.
- Målminutter som skiller med ett til fem minutter: `2008-05-12` Førde (Aarøy 86 eller 83),
  `2008-06-28` Molde (Diouf 55 eller 56), `2008-07-02` Rosenborg (to mål), `2008-07-09` Hødd
  (Sandal 60 eller 58), `2008-07-12` Tromsø (Moldskred 33 eller 28), `2008-09-14` HamKam
  (alle tre), `2008-10-05` Strømsgodset, `2008-10-19` Bodø/Glimt og `2008-10-26` Lyn
  (Guastavino 83 eller 82). Regelen over gjelder også her.
- Skrivemåter i arkivets hendelser: «Amund Robertsen Skiri» (`2008-04-05`), «Tiago Martins»
  (`2008-04-27`, avisa Thiago) og både «Diego Pelicles da Silva» og «Diego Silva» om samme
  spiller. Åsane- og Førde-kampen har bare etternavn på motstanderens scorere.

## Andre funn

- Spillerbørsen har innbytteren «Jan Arild Austnes» i to kamper (`2002-09-15` og `2002-10-06`).
  Arkivet kjenner bare Joakim Austnes. I Åsane-kampen er navnet ført slik avisa trykte det.
  Det bør avklares om det er samme spiller.
- Banene som ikke finnes i arkivet, er listet av kommandoen. Flere av dem er trolig andre
  navn på baner arkivet har, for eksempel «Alfheim stadion», «Molde Stadion» og «Lerkendal
  Idrettspark». De kan få alias. Baner som virkelig mangler, opprettes for hånd. Fra 2003
  kom «Nordøy stadion», «Stryn stadion», «Åråsen stadion», «Tromsø stadion», «Stavanger
  stadion» og «Odd stadion» til. Fra 2004 kom «Vallhall», «Pors stadion», «Gruva stadion»,
  «Raufoss stadion», «Storstadion» (Sandefjord), «Kristiansand stadion», «Idrettsparken»,
  «Tromsdalen kunstgress» og «Hønefoss stadion» til, og fra 2007 «Sykkylven kunstgras» og
  «Volda Stadion». 2008 ga ingen nye. «Åråsen stadion» var tvetydig så lenge arkivet hadde
  banen under flere ID-er. Etter sammenslåingen fikk `2008-06-08-lillestrom-aalesunds-fk`
  bane fra avisa.
- 2008: boksen gir som regel bare motstanderens lag, også i seriekampene. AaFKs lag er lest av
  spillerbørsen, på samme side eller noen sider foran. Innbyttere i tilleggstid («91. min.»,
  «92. min.») står uten minutt, og «Inn 45. min.» er ført som 46.
- 2004: avisa staver flere av motstandernes spillere ulikt fra utgave til utgave, for
  eksempel «Mikael Öhrman» og «Michael Øhrman» (Raufoss), «Engdal» og «Engedal» (Start) og
  «Geir Ludvig» og «Geir Ludvik» Fevang (Sandefjord). Der arkivet ikke kjenner spilleren, er
  navnet ført slik det sto i hver utgave. Det bør avklares før spillerne får egne sider.
- `2004-10-20-aalesunds-fk-start`: boksen har Paulo dos Santos både med gult kort og med
  rødt kort i 54. minutt. Den sier ikke om det røde kom etter to gule.
- `2004-10-31-moss-aalesunds-fk`: målrekka gir straffen til «Anders Michelsen», men Moss
  har bare Christian Michelsen i laguttaket. Lesingen fører Christian Michelsen, som arkivet.
- `2003-05-25-sogndal-aalesunds-fk`: Tom Henning Øvrebø ble byttet ut med Roe Vidar Lien
  fra 75. minutt. Kampfila har plass til én dommer, så byttet står bare i lesingens `note`.
- `2007-08-26-lillestrom-aalesunds-fk` (7–0): spillerbørsen har bare ni av AaFKs startere, så
  AaFKs lag er ikke ført. Bare Lillestrøms lag står i kampfila.
- Navn i boksene som ser feiltrykte ut, men som ikke kunne kontrolleres, står slik avisa
  trykte dem: «Cirian Martyn» (Fredrikstad, `2007-04-22`) og «Olof Hvidèn Watson» (Odd,
  `2007-04-29`). Skrivemåter som veksler i avisa, er samlet i lesingens `names`.
- Kampene fra 2001 og 2002 der et mål mangler minutt (`2001-04-22` Sandefjord og
  `2001-05-09` Spjelkavik), har fortsatt ingen hendelser. Minuttet må finnes i en annen kilde.

## Gjenstår

1. Sunnmørsposten 2005, 2006 og 2009, sesong for sesong, med samme løype, og Tromsø–AaFK
   24. august 2008. Oppdraget
   for en agent som leser en sesong parallelt med andre, står i
   [`NB_FAKSIMILE_AGENTOPPDRAG.md`](NB_FAKSIMILE_AGENTOPPDRAG.md). Søket i NB gir utgave, side
   og koordinater for faktaboksen. Hver kamp koster én målrettet titt.
2. Sunnmørsposten før 2000. Køen i `data/discovery/newspaper-enrichment-status.yaml` viser
   hvilke kamper som mangler referat.
3. Motstandernes lokalaviser for kamper der Sunnmørsposten ikke har referat, eller der
   kildene er uenige. Det gjelder blant annet de to kampene fra 2002 som ikke er funnet.
4. Medlemsbladet for Aalesunds fotballklubb 1950–1979, som er lagt ut hos NB. Det er
   særlig verdifullt for laguttak og spilleropplysninger. Se
   [`KILDEKART_OG_INNHENTINGSSTRATEGI.md`](KILDEKART_OG_INNHENTINGSSTRATEGI.md).
5. NFFs årbøker der den innloggede tilgangen åpner årganger som ikke var lesbare før.

Alt leses for hånd i NBs viser, én kamp eller utgave om gangen, etter at formålet er bekreftet
for utgaven. Bare fakta føres. Ingen avistekst, OCR eller bilder lagres.
