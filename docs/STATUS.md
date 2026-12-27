# Status

Hva arkivet er nå, og hva som gjenstår. Kort med vilje: en lang statusfil blir ikke
oppdatert, og en status ingen oppdaterer er verre enn ingen.

Tallene her er de eneste håndskrevne i dokumentasjonen, og hvert av dem har dato. Alt annet
regnes ut av databasen ved bygging. Kjør `pnpm validate` for dagens tall.

## Hva som står

| Lag | Tilstand |
|---|---|
| Fakta | Kamper, sesonger, tabeller, hendelser, lagoppstillinger og kampstatistikk. Ryggraden, og den er på plass |
| Kilde | Dataleverandører og historiske publikasjoner som hvert sitt objekt, med sidehenvisning per opplysning, kildekonflikter som bevares, og faktakandidater fra Nasjonalbiblioteket |
| Klubb | Personer, roller og verv, organisasjon, stiftere, heder og hjemmebaner |
| Fortelling | Så vidt i gang. Historiene står på `/historier`, og de første kampene har fått en egen omtale på kampsiden |
| Maskinlesing | Offentlig REST API v1 og stateless MCP står. MCP kan sende avgrensede researchfunn til samme redaksjonelle innboks som nettsiden |

Skillet mellom kanoniske kamper og kildedokumenterte resultater er det som gjør at eldre
år kan vises uten å gjettes fram. Se [Arkitektur](ARKITEKTUR.md) for hvordan de behandles
forskjellig.

## Hva som gjenstår

Rekkefølgen er en vurdering, ikke en forpliktelse.

### 1. Identitet

Navneformer fra kildene skal møte riktig person uten falske sammenslåinger. Mekanismen er
`names[]` på personfila, og `pnpm data:duplicates` foreslår kandidatene.

Det står fortsatt navn fra lagoppstillinger uten personfil i det hele tatt. De fleste
trenger nok ingen: en spiller som bare er et navn i én oppstilling teller allerede med i
statistikken. Noen av dem burde hatt en fil.

Klubbidentitet er samme jobb på klubbsiden, og de fem funnene rapporten står med er alle
vurdert som ekte naboklubber.

### 2. En samlet arbeidskø — første versjon står

Arkivet vet allerede hva som mangler: kampfelt som ikke er fylt, ufullstendige sesonger,
kildedokumenterte resultater uten dato, uavklarte personkonflikter, faktakandidater fra
NB, lagoppstillingskandidater uten kamp og navnevarianter som ikke er løst.

Den offentlige siden [`/bidra`](https://aafkarkivet.no/bidra#mangler) samler nå de delene som
kan forstås og etterprøves uten internverktøy: kampfelt som ikke er fylt,
kildedokumenterte resultater uten sikker kampidentitet, uavklarte personkonflikter og
lagoppstillingskandidater som må kontrolleres mot originalen.

Rå OCR-treff og navnelikhet fra CLI-rapportene er bevisst ikke publisert som oppgaver.
De er forslag til en redaktør, ikke mangler arkivet har slått fast. Neste arbeid her er
å gjøre identitetsjobbene mer konkrete når de er menneskelig bekreftet.

NB-community-køen er også en førsteklasses arkivinput. Åpne kandidater vises som konkrete
avisoppgaver, mens draft-kandidater forblir skjult til en senere data-PR åpner dem.
Community-svar går til GitHub og kan forberedes som en redaksjonell draft-PR; de endrer
aldri canonical data eller discovery-manifestet automatisk.

### 3. Fortellingslaget

Ingen kampreferat ennå. Dette er ikke lenger et problem med datamodellen, men med innhold.
Anbefalingen som står er å velge et lite antall ikoniske kamper og gjøre dem komplette,
framfor å fylle tynt overalt.

### 4. Historisk dekning som vokser sakte

NB-kandidatlaget og de kildedokumenterte resultatene vokser konservativt i bakgrunnen. Det
skal de fortsette å gjøre.

Desember 2026 ble arkivet gjennomgått for bredde, dybde, kvalitet og kilder. Evalueringen
og det som ble gjort etterpå står i
[ARKIVEVALUERING_2026-12.md](research/ARKIVEVALUERING_2026-12.md). Kort:

- 78 av 82 seriesesonger er komplette per 22. desember 2026. Alle fra 1949 og framover har
  hver kamp sluttabellen sier ble spilt. 1920, 1945, 1946 og 1948 mangler rundenummer eller kamper.
- Fra 1982 har nesten alle kamper hendelser, og de fleste har lagoppstilling og tilskuertall.
  Før 1982 har tre av fire kamper hendelser, men nesten ingen har lagoppstilling.
- Nasjonalbibliotekets API gir ikke lenger tekst rundt et søketreff, så den maskinelle
  avisløypa for Sunnmørsposten står stille; se
  [NB_CANONICAL_NEWSPAPER_ENRICHMENT.md](NB_CANONICAL_NEWSPAPER_ENRICHMENT.md). I stedet
  leses avisa i faksimile med innlogget tilgang: 2000–2009 er ført. Åpne riksaviser kan
  fortsatt leses maskinelt.
- 40 uavgjorte kildekonflikter står på kampene per 24. desember 2026. 233 er avgjort, og hver
  avgjørelse sier hvilken kilde som avgjorde og om den er maskinell.
- Norgesserien 1937–1948 er egen konkurranse på nivå 1. Når serien gikk over årsskiftet, står
  både kampene og tabellen på sluttåret: høsten 1948 hører til sesongen 1949.
- Gjennomgangen av arbeidet 7. desember, med det som bør rettes i arbeidsmåten og det som
  er rettet, står i kapittel 15 i evalueringen. Kort: lesefilene sier hvem som leste, og
  bare det et menneske har lest eller kontrollert får `confidence: high`. Et unntak fra
  bevaringsvernet brukes én gang og flyttes så til en arkivfil.

## Hva vi bevisst ikke gjør

Dette er like mye status som lista over. Flere av punktene har vært foreslått og er valgt
bort med hensikt:

- **Ikke senke kravene til hva som er en kamp.** Et resultat uten sikker dato blir et
  kildedokumentert resultat, ikke en kamp med gjettet dato.
- **Ikke la maskinen avgjøre identitet eller konflikt.** Maskinen foreslår, arkivet bevarer
  råformen, mennesket bekrefter. Dette har vi allerede erfart konsekvensen av å bryte, og
  feilene står dokumentert i [NB-runbooken](NB_RESOLVE_RUNBOOK.md).
- **Ikke gjøre AI mer autonom.** Språkmodellen er et tilgangslag, ikke kunnskapsbasen.
- **Ikke bygge CMS, bytte database eller starte redesign.** Plattformen er ikke det som
  mangler.
- **Ikke behandle OCR-tekst som historisk sannhet.** Rå OCR blir ikke arkivinnhold.

## Hvorfor det ser ut som det gjør

Begrunnelsene bak arkitekturvalgene, inkludert Git og YAML framfor en databasetjeneste,
står i [Arkitektur](ARKITEKTUR.md) og i den historiske
[planen fra pilot til arkiv](arkiv/PLAN_FRA_PILOT_TIL_ARKIV.md). Planen er ikke lenger en
plan, men begrunnelsene i den holder.
