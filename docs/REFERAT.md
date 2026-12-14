# Avisreferat på kampsidene

Kampsidene kan vise avskrifter av gamle avisreferat, men bare når arkivet har dokumentert
rett til det. Dette dokumentet beskriver hvordan tekstene hentes, skrives av, oppbevares og
vises, og hvorfor de holdes utenfor det åpne datasettet.

## Hvorfor et eget, privat repo

Alt i `data/` er offentlig. Det blir til nedlastinger, REST-API (`/api/v1`), MCP og
spørrefunksjonen, og [DATA_LICENSE.md](../DATA_LICENSE.md) lover at datasettet aldri
inneholder kopiert referattekst. En tillatelse til å vise en tekst på nettstedet er ikke en
tillatelse til å dele den videre som data.

Avskriftene ligger derfor i det private repoet `mlervaag/aafkstats-referat`. Dette repoet har
bare reglene for formatet og koden som viser tekstene, aldri teksten selv.

## Rettighetsgrunnlag

Hver avskrift peker til en fil i `tillatelser/` i det private repoet. Fila sier hva
grunnlaget er, hvordan teksten skal krediteres, og om tillatelsen fortsatt gjelder
(`status: gyldig` eller `trukket`). Brev og e-post legges ved som PDF.

| Grunnlag | Gjelder | Kreditering |
| --- | --- | --- |
| `nb-ccbyncnd` | Søndmørsposten og Sunnmørsposten 1914–1935, som Nasjonalbiblioteket viser for alle under CC BY-NC-ND 4.0 | «Gjengitt etter Nasjonalbiblioteket, CC BY-NC-ND 4.0» |
| Tillatelse fra utgiveren | Senere årganger, som NB bare viser i Norge eller i biblioteket | Etter avtalen |

CC BY-NC-ND tillater ordrett gjengivelse uten endringer og uten kommersiell bruk. Avskriftene
beholder derfor avisas stavemåte og rettes ikke. Kampsiden krediterer og lenker til siden hos
NB. Hvis nettstedet en gang får kommersielle innslag, må dette grunnlaget vurderes på nytt.

For årganger fra 1936 og senere trengs tillatelse fra Sunnmørsposten. Usignerte referat er
etter åndsverkloven § 12 vernet i 70 år fra utgivelsen, men det bør avklares med avisa før noe
publiseres på det grunnlaget alene.

## Fra avisside til kampside

1. **Finn siden.** Kamper som alt har `externalReports` til en avisside hos NB er
   arbeidslista. `nbUrl` i avskriften skal være nøyaktig samme lenke, så kampsiden ser at
   siden er skrevet av.
2. **Skriv av.** Start gjerne fra NBs OCR-tekst (ALTO), men les hver linje mot bildet av
   siden. Tall og navn er det OCR oftest tar feil av. Reglene står i det private repoets
   README: avisas stavemåte, orddeling ved linjeslutt fjernes, `[uleselig]` og
   `[usikkert: …]` der bildet ikke strekker til.
3. **`status: lest_mot_faksimile`.** Avskriveren har lest teksten mot faksimilen.
   Uenighet med arkivets kampdata noteres i `notes`, ikke i teksten.
4. **Uttrekk av fakta.** Opplysninger som kampdataene har felt for, føres inn i kampfila i
   dette repoet med NB-siden som kilde (`providers`): pausestilling, målscorere og minutter,
   lagoppstillinger, dommer, tilskuertall, avspark og statistikk. Fakta er ikke vernet slik
   teksten er, så de hører hjemme i det åpne datasettet. Er avisa uenig med en annen kilde,
   blir det en kildekonflikt. En konflikt som alt finnes, endres bare med et unntak i
   historikkvernet. Avskriften får et `extraction`-felt med dato, hvilke kampfelt som er ført
   inn (`fields`, tom når teksten ikke ga noe nytt), og vær og bane med faste ord
   (`conditions`). Vær og bane blir stående i avskriften til arkivet har et eget værlag, og
   vises på kampsiden under teksten. En avskrift kan ikke publiseres uten `extraction`.
5. **Kontroll.** En annen person leser avskriften mot faksimilen og setter
   `status: publisert` og `check: { by, date }` i en pull request. Ingen kontrollerer sin egen
   avskrift.
6. **Neste utrulling.** Teksten vises på kampsiden.

CI i det private repoet kjører samme regler som bygget med
`REFERAT_DIR=… pnpm exec tsx scripts/referat.mts --check`. Kontrollen ser etter gyldig format,
at filnavnet stemmer med id-en, at tillatelsen finnes, at hver kamp finnes i arkivet og at
ingen har kontrollert sin egen avskrift. Den krever også `extraction` på publiserte avskrifter.

## Bygget

`pnpm --filter @aafkstats/web build` kjører `scripts/referat.mts` etter arkivfila og før
`next build`:

- Med `REFERAT_DIR` leses en lokal kopi av det private repoet.
- Med `REFERAT_REPO_TOKEN` lastes repoet ned fra GitHub. Tokenet skal være et finkornet token
  med bare lesetilgang til innholdet i `aafkstats-referat`.
- Uten noen av dem skrives en tom liste, og bygget går som før. Forks og lokale bygg trenger
  altså ingen tilgang.

Skriptet skriver `apps/web/.data/referat.json`, som ikke er sjekket inn. Bare tekster med
`status: publisert`, en annen kontrollør enn avskriver og en gyldig tillatelse kommer med.
`display: henvisning` gir ingen tekst. Skriptet logger bare antall, aldri tekst.

## Visningen

`lib/referat.ts` leser fila, og bare `app/kamp/[id]/page.tsx` bruker den. En test passer på
at ingen annen kode importerer modulen eller leser fila. Teksten kommer dermed ikke i
arkivfila, nedlastingene, REST-API-et, MCP, delingsbildene eller søket.

`components/MatchReferat.tsx` setter hvert referat som et utklipp: avisas navn mellom doble
linjer med ukedag, dato og side, avisas overskrift midtstilt med undertitlene under, teksten i
én spalte og signaturen. Avisas navn er tekst i arkivets egen skrift. Arkivet bruker ikke
avisenes logoer, fordi de er varemerker. Under teksten kommer vær og bane slik referatet
beskriver dem, og så en linje om når teksten ble kontrollert, krediteringen og en lenke til
siden hos NB. Lange tekster viser de tre første avsnittene og legger resten bak «Les resten av
teksten». Avissiden som er skrevet av, forsvinner fra lista over avisomtaler, så den ikke står
to ganger.

## Trekke en tekst

- Én tekst: sett `status: trukket` i avskriften.
- Alle tekster under en tillatelse: sett `status: trukket` i fila under `tillatelser/`.

Teksten forsvinner ved neste utrulling. Fila blir liggende som spor.
