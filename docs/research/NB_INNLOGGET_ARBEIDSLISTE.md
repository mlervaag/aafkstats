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

Lesingene ligger i `data/discovery/facsimile-readings/`. Alle er kjørt inn med
`ingest:nb-facsimile-ledger`, og en ny kjøring endrer ingenting.

## Avvik som bør rettes for hånd

Kommandoen fyller bare tomme felt og fører ikke hendelser inn i kamper som har hendelser fra
før. Det som står under, er derfor ikke rettet. Hvert punkt må vurderes mot de andre kildene
for kampen før noe endres. At Sunnmørsposten sier noe annet, betyr ikke at avisa har rett.

Tydelige feil i arkivet, trolig fra OCR eller avkortede navn:

- `2002-08-28-aalesunds-fk-tromso` (NM): begge AaFK-målene falt i ekstraomgangene (98 og
  108). Arkivet har `extraTime` 0–0. Det skal være 2–0.
- `2002-04-21-raufoss-il-aalesunds-fk`: målscoreren «Trond Fredrik Lundvigsen» er Trond
  Fredriksen. «Christian Johnsen» står som Kristian Johnsen i laguttaket. Arkivet har 714
  tilskuere, avisa 718. Raufoss' siste mål kom på overtid (90+3), ikke i 90.
- `2002-07-14-aalesunds-fk-raufoss-il`: Aarøys andre mål kom på overtid (90+3), ikke i 45.
  Arkivet har dommer «Bjørn Gunnar Sælen», avisa «Bjørn Helge Sælen».
- `2001-07-29-aalesunds-fk-sandefjord`: «Frednk Thorsen» er Fredrik Thorsen.
- `2002-06-26-aalesunds-fk-sogndal`: «Tor H. Aarøy» og «Nils O. Sandø» bør skrives fullt ut.
- `2001-08-01-l-f-honefoss-aalesunds-fk`: arkivet har Jon Kenneth Svendsen som scorer i
  9. minutt, avisa Garret Kusch i 10.
- Avkortede dommernavn, der navnet er kuttet ved et punktum: «Erik R»
  (`2001-08-12-mandalskameratene-aalesunds-fk`, avisa: Erik Sannerholt), «Hans Chr»
  (`2002-09-24-skeid-aalesunds-fk`, Hans Christian Stormoen), «Jon E»
  (`2002-10-27-aalesunds-fk-sandefjord`, Jon E. Skjervold). Det samme mønsteret finnes i
  `2004-06-27-kongsvinger-aalesunds-fk` («Jon E») og `2006-07-16-kongsvinger-aalesunds-fk`
  («Petter K»). Kilden som kutter, bør finnes og rettes.

Skrivemåter der arkivet og avisa er uenige:

- `2001-05-16-hodd-aalesunds-fk`: Harald Aasland «Ruse» eller «Riise».
- `2001-08-12-mandalskameratene-aalesunds-fk`: «Tor Henning Hamre» eller «Tom Henning Hamre».
- `2001-08-27-valerenga-aalesunds-fk`: Knut «Hovel» eller «Haavel» Heiaas.
- `2002-05-12-tromsdalen-aalesunds-fk`: dommer «Johnny Dittefsen» eller «Jonny Ditlefsen».
- `2002-06-19-fk-haugesund-aalesunds-fk`: dommer «Thor» eller «Tor» Haaversen.

Tilskuere: `2001-06-10-aalesunds-fk-kjelsas` har 800 i arkivet, 703 hos avisa.
`2001-07-15-byasen-aalesunds-fk` har 130 i arkivet, 120 hos avisa.

Målminutter som skiller med ett minutt: `2001-08-12` Mandalskameratene (flere mål),
`2001-09-23` Kjelsås, `2002-05-20` Tollnes, `2002-06-16` Strømsgodset, `2002-07-07` Oslo Øst,
`2002-09-08` HamKam, `2002-09-15` Åsane (54 eller 56), `2002-09-24` Skeid og
`2002-08-28` Tromsø (97 eller 98). Slike forskjeller er vanlige mellom kilder. De bør bare
rettes når en tredje kilde avgjør.

Overtidsmål som arkivet har som 45 eller 90 uten tilleggstid:
`2002-06-19-fk-haugesund-aalesunds-fk` (45+2) og `2002-10-06-aalesunds-fk-fk-haugesund` (90+2).

## Andre funn

- Spillerbørsen har innbytteren «Jan Arild Austnes» i to kamper (`2002-09-15` og `2002-10-06`).
  Arkivet kjenner bare Joakim Austnes. I Åsane-kampen er navnet ført slik avisa trykte det.
  Det bør avklares om det er samme spiller.
- Banene som ikke finnes i arkivet, er listet av kommandoen. Flere av dem er trolig andre
  navn på baner arkivet har, for eksempel «Alfheim stadion», «Molde Stadion» og «Lerkendal
  Idrettspark». De kan få alias. Baner som virkelig mangler, opprettes for hånd.
- Kampene fra 2001 og 2002 der et mål mangler minutt (`2001-04-22` Sandefjord og
  `2001-05-09` Spjelkavik), har fortsatt ingen hendelser. Minuttet må finnes i en annen kilde.

## Gjenstår

1. Sunnmørsposten 2003–2009, sesong for sesong, med samme løype. Søket i NB gir utgave, side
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
