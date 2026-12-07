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
| 2005 | Sunnmørsposten | 30 av 30 | |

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
  (90+1).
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
- `2005-04-16-aalesunds-fk-odds-ballklubb`: kampfila har bare to mål for 2–1. Boksen gir
  vinnermålet til Eirik Hoseth i 90. minutt.
- `2005-08-03-aalesunds-fk-hamarkameratene`: Lasse Olsens utligning i 78. minutt står som
  vanlig mål i arkivet. Boksen sier straffe.
- `2005-05-02-aalesunds-fk-sk-brann`: dommer Roy Helge Olsen hos Wikipedia, Kjell Alseth hos
  avisa. Uenigheten står som konflikt i kampfila.
- Overtidsmål som står uten tilleggstid: `2005-04-10-rosenborg-bk-aalesunds-fk` (92 i
  arkivet, 90+2 hos avisa), `2005-06-19-aalesunds-fk-start` (90+2),
  `2005-09-13-aalesunds-fk-molde-fk` (90+3) og `2005-10-29-viking-aalesunds-fk` (90+1).

Skrivemåter der arkivet og avisa er uenige:

- `2001-05-16-hodd-aalesunds-fk`: Harald Aasland «Ruse» eller «Riise».
- `2001-08-12-mandalskameratene-aalesunds-fk`: «Tor Henning Hamre» eller «Tom Henning Hamre».
- `2001-08-27-valerenga-aalesunds-fk`: Knut «Hovel» eller «Haavel» Heiaas.
- `2002-05-12-tromsdalen-aalesunds-fk`: dommer «Johnny Dittefsen» eller «Jonny Ditlefsen».
- `2002-06-19-fk-haugesund-aalesunds-fk`: dommer «Thor» eller «Tor» Haaversen.
- `2005-05-05-valerenga-aalesunds-fk`: dommer «Johnny» eller «Jonny» Ditlefsen.
- `2005-05-18-levanger-aalesunds-fk`: dommer «Kjetil Hansen» eller «Kjetil Thorsø Hansen».

Arkivet skriver noen 2005-spillere ulikt fra kamp til kamp: «Paolo dos Santos»
(`2005-05-29`) mot «Paulo dos Santos» ellers, «Oliver Occean» (`2005-07-31`) mot «Olivier
Occean», og «Haraldur Freyr Guðmundsson» og «Abdoulaye Mbaye» (`2005-05-11`) mot «Haraldur
Gudmundsson» og «Abdoulaye M'Baye». Lesingen bruker den siste formen i hvert par.

Tilskuere: `2001-06-10-aalesunds-fk-kjelsas` har 800 i arkivet, 703 hos avisa.
`2001-07-15-byasen-aalesunds-fk` har 130 i arkivet, 120 hos avisa.
`2003-10-18-aalesunds-fk-molde-fk` har 11 000 i arkivet, 9 667 hos avisa.

Målminutter som skiller med ett minutt: `2001-08-12` Mandalskameratene (flere mål),
`2001-09-23` Kjelsås, `2002-05-20` Tollnes, `2002-06-16` Strømsgodset, `2002-07-07` Oslo Øst,
`2002-09-08` HamKam, `2002-09-15` Åsane (54 eller 56), `2002-09-24` Skeid og
`2002-08-28` Tromsø (97 eller 98) og `2003-10-18` Molde (straffe i 77 eller 78). Fra 2005:
`2005-04-10` Rosenborg (57 eller 58), `2005-05-16` Molde (to mål), `2005-06-12` Lillestrøm,
`2005-07-31` Odd, `2005-10-02` Lillestrøm og `2005-10-15` Start. Slike forskjeller er vanlige
mellom kilder. De bør bare rettes når en tredje kilde avgjør.

## Andre funn

- Spillerbørsen har innbytteren «Jan Arild Austnes» i to kamper (`2002-09-15` og `2002-10-06`).
  Arkivet kjenner bare Joakim Austnes. I Åsane-kampen er navnet ført slik avisa trykte det.
  Det bør avklares om det er samme spiller.
- Banene som ikke finnes i arkivet, er listet av kommandoen. Flere av dem er trolig andre
  navn på baner arkivet har, for eksempel «Alfheim stadion», «Molde Stadion» og «Lerkendal
  Idrettspark». De kan få alias. Baner som virkelig mangler, opprettes for hånd. Fra 2003
  kom «Nordøy stadion», «Stryn stadion», «Åråsen stadion», «Tromsø stadion», «Stavanger
  stadion» og «Odd stadion» til. Fra 2005 kom «Hareid stadion», «Moan gressbane» og
  «Kristiansand stadion» til.
- Leselista for 2005 peker på utgaven 26. april for HamKam–AaFK. Referatet står i utgaven
  25. april. For AaFK–HamKam 3. august har lista ingen utgave. Referatet står 4. august.
- `2005-08-07-sk-brann-aalesunds-fk`: faktaboksen ved referatet er en malboks med oppdiktede
  navn, trykt ved en feil. Bare resultatet fra referatet og AaFKs lag fra spillerbørsen er
  ført.
- Laguttak som ikke er ført fordi boksen strider mot seg selv: AaFK i
  `2005-05-16-molde-fk-aalesunds-fk` (spillerbørsen har ti fra start og mangler målscoreren
  M'Baye) og Hødd i `2005-06-15-aalesunds-fk-hodd` («Einar Braut» står to ganger).
- Fire brente straffespark i 2005 står bare i lesingens `note`, fordi boksen ikke gir
  minuttet: `2005-06-26` Lyn, `2005-07-24` Rosenborg, `2005-08-13` Vålerenga og
  `2005-09-18` Bodø/Glimt.
- `2003-05-25-sogndal-aalesunds-fk`: Tom Henning Øvrebø ble byttet ut med Roe Vidar Lien
  fra 75. minutt. Kampfila har plass til én dommer, så byttet står bare i lesingens `note`.
- Kampene fra 2001 og 2002 der et mål mangler minutt (`2001-04-22` Sandefjord og
  `2001-05-09` Spjelkavik), har fortsatt ingen hendelser. Minuttet må finnes i en annen kilde.

## Gjenstår

1. Sunnmørsposten 2004 og 2006–2009, sesong for sesong, med samme løype. Søket i NB gir utgave, side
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
