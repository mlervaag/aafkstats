# Oppdrag: les Sunnmørsposten i faksimile hos NB

Dette er oppdraget for en agent som leser én sesong eller flere av Sunnmørsposten i NBs
viser, parallelt med andre agenter. Metoden er den samme som for 2000–2004. Reglene står i
[`../NB_CANONICAL_NEWSPAPER_ENRICHMENT.md`](../NB_CANONICAL_NEWSPAPER_ENRICHMENT.md), og
status og avvik står i [`NB_INNLOGGET_ARBEIDSLISTE.md`](NB_INNLOGGET_ARBEIDSLISTE.md).
Begge leses før første kamp.

## Fullmakt og grenser

- Arkivet har innlogget forsknings- og dokumentasjonstilgang hos NB. Innloggingen er
  brukerens egen, via ID-porten. Skriv aldri inn passord, og logg aldri ut. Spør brukeren hvis
  viseren ber om innlogging.
- Brukeren har gitt fullmakt til å krysse av for forsknings- og dokumentasjonsformål og
  klikke OK for hver utgave som åpnes i dette arbeidet.
- Bildeutsnitt hentes først etter at formålet er bekreftet for utgaven i viseren, og
  «Visningsprogram» er synlig. Image resolveren brukes aldri til å gå forbi bekreftelsen.
- Bare fakta føres. Ingen avistekst, OCR, skjermbilder eller bilder lagres, og ingen sider
  sendes til tredjeparter, heller ikke språkmodeller hos OpenAI eller andre.
- Ingen automatisk høsting av lukket materiale. Les én utgave og én kamp om gangen.
- Karakterene i spillerbørsen er en vurdering og føres aldri.

## Samtidighet

- Arbeid i en egen git-worktree med egen gren, for eksempel
  `git worktree add ../aafkstats-smp-<år> -b claude/smp-<år>-faksimile origin/main`. Gjør
  ingen git-operasjoner i hovedmappa. Den kan en annen agent bruke.
- Rør bare dine egne sesongers kampfiler og lesefiler, altså
  `data/discovery/facsimile-readings/sunnmorsposten-<år>.yaml`.
- Disse filene deles og gir konflikter. Løs dem slik:
  - `data/discovery/newspaper-enrichment-reviews.yaml`: begges oppføringer beholdes.
  - `data/discovery/newspaper-enrichment-status.yaml`: lages på nytt etter rebase.
  - `apps/web/test/newspaper-articles.test.ts`: tallene regnes ut på nytt etter rebase.
  - De to dokumentene over: bare din rad og dine punkter.
  - `data/preservation-exceptions.yaml`: fila er tom når ingen endring venter. Nye unntak
    legges under `exceptions:`, og PR-en som bruker dem, flytter dem til arkivfila (se under).
- I nettleseren bruker du egne faner. Lukk eller naviger ikke andres faner.

## Finn utgave og faktaboks

Kampene for 2000–2009 står i `docs/data/reports/sunnmorsposten-2000-2009-leseliste.csv`.
Eldre kamper står i køen i `data/discovery/newspaper-enrichment-status.yaml`. NBs åpne
API gir utgave, side og koordinater, men ingen tekst. Bruk en `User-Agent`, og hold minst ett
sekund mellom kallene.

1. **Utgaven:** søk etter Sunnmørsposten fra dagen etter kampen til tre dager etter, med
   motstanderen som søkeord:
   `https://api.nb.no/catalog/v1/items?q=<motstander>&filter=mediatype:aviser&filter=title:sunnm%C3%B8rsposten&filter=date:[ÅÅÅÅMMDD TO ÅÅÅÅMMDD]`.
2. **Treffene i utgaven:**
   `https://api.nb.no/catalog/v1/contentsearch/<item>/search?q=Dommer`, og det samme
   for `Tilskuere` og `Sum`. Hvert treff gir side og `xywh`. Faktaboksen står der «Dommer»
   og «Tilskuere» står tett i samme spalte. På referatsiden markerer «Sum» bunnen av
   spillerbørsen, som står i venstre spalte eller ytterst til høyre. Et treff kan høre til
   en annen kamp, og boksen kan stå på en annen side enn referatet. Søk da på
   motstanderen, og les alltid kamptittelen i boksen før noe føres.
3. **URN:** hentes fra `https://api.nb.no/catalog/v1/items/<item>`, i feltet
   `metadata.identifiers.urn`. Gjett aldri utgavenummeret.

## Les kampen

1. Åpne `https://www.nb.no/items/<item>?page=<side-1>`. Vent til siden er lastet, og finn
   «Jeg bekrefter med dette at min bruk er til forsknings- og dokumentasjonsformål». Kryss
   av, klikk OK, og kontroller at «Visningsprogram» vises.
2. Les i en annen fane:
   `https://www.nb.no/services/image/resolver/<URN>-1_<side, tre sifre>_null/<x>,<y>,<b>,<h>/<utbredde>,/0/default.jpg`.
   - **Faktaboksen:** x = Dommer.x − 90, y = Dommer.y − 550, b = 1400, h = 2000,
     utbredde 650.
   - **Spillerbørsen:** x = Sum.x − 60, b = 1250, utbredde 500. Bruk to utsnitt, y = 1000
     med h = 3200 og y = 4000 med h = 3500.
   - Bekreftelsen gjelder hele utgaven, så alle sider i den kan leses etterpå.
3. Før lesingen i lesefila. Bruk `sunnmorsposten-2003.yaml` som mal, og kontrakten
   `nb-facsimile-readings@1` i `packages/schema/src/historical/facsimile-readings.ts`.
   Føres: utgave, URN, side, resultat og pause slik avisa trykte dem, bane, tilskuere,
   dommer med klubb, mål, kort og laguttak med formasjon og innbyttere. `note` kan være
   høyst 300 tegn. Sett `reader: assistant` øverst i fila når en assistent har lest, og
   `reader: human` bare når et menneske har lest. Gjennomgangen får da `confidence: medium`
   for en assistent og `high` for et menneske, eller når `checkedByHuman: true` er satt
   etter en menneskelig kontroll.
4. Sjekk navnene mot arkivet med grep i `data/seasons` og i tidligere lesefiler. Skriver
   avisa et navn annerledes enn arkivet, føres det i `names`.

Lesemåtene står i `NB_CANONICAL_NEWSPAPER_ENRICHMENT.md`. De viktigste:

- Laguttak føres bare når det er elleve fra start.
- Et innbytte blir en hendelse bare når både minuttet og hvem som gikk ut er kjent.
- «Spilte NN minutter» gir minutt 90 − NN. «Etter pause» gir 46.
- Innbytte på overtid eller i tilleggstid føres uten minutt.
- Mål i tilleggstid føres som `{ minute: 90, stoppage: N, printedMinute: "90+N" }`.
- Mål uten minutt føres med navn og lag, i den rekkefølgen de falt. Kampfila tar dem
  inn i den rekkefølgen. Kort uten minutt blir stående i lesefila.
- En pausestilling som ikke går opp med målrekka, føres ikke. Det forklares i `note`.
- Uklare bytter står i `note`. De gjettes ikke.

Har avisa et nytt format for spillerbørsen eller boksen, beskrives lesemåten i
`NB_CANONICAL_NEWSPAPER_ENRICHMENT.md`.

## Før inn og kontroller

```bash
pnpm ingest:nb-facsimile-ledger -- --ledger data/discovery/facsimile-readings/sunnmorsposten-<år>.yaml
pnpm ingest:nb-facsimile-ledger -- --ledger data/discovery/facsimile-readings/sunnmorsposten-<år>.yaml --write
```

Kjør først uten `--write`, og les AVVIK, SKRIVEMÅTE og UKJENT BANE. Kjør så med `--write`,
og deretter uten igjen. Siste kjøring skal vise `kamperSomEndres: 0`. Sammenlign målene i
lesingene med kampfilene. Kommandoen fører ikke hendelser inn i kamper som har hendelser
fra før.

Deretter kjøres dette, alt fra roten av repoet:

- `pnpm validate`
- `pnpm db:build`
- `pnpm typecheck`
- `pnpm lint`
- `pnpm test`
- `pnpm data:historical-preservation`
- `pnpm data:newspaper-enrichment-status`
- `pnpm data:readme-stats -- --write`

Rett tallene i `apps/web/test/newspaper-articles.test.ts`.

I arbeidslista legges sesongen inn under «Lest», og avvikene føres under «Avvik som står
åpne». Feil i arkivet rettes ikke i samme PR. En retting som fjerner eller endrer data,
trenger først et unntak i `data/preservation-exceptions.yaml`. Unntaket kommer i en egen PR
som eieren godkjenner, og vernet godtar det bare når det allerede ligger på main. PR-en som
bruker unntaket, kjører `pnpm data:historical-preservation -- --base origin/main --consume`
før commit, så unntaket flyttes til `data/preservation-exceptions-archive.yaml` og ikke blir
stående.

Uenighet med det som står i kampfila, føres av `ingest:nb-facsimile-ledger` som konflikt på
kampen: tilskuertall, dommer, og målrekker der avisene er uenige om hvem som scoret, om det
var straffe eller selvmål, eller hvor mange mål som er ført. Rene minuttavvik meldes som
`MINUTT` og føres ikke.

## Lever

- Før PR: `git fetch` og rebase på `origin/main`. Lag avisstatusen på nytt, tørrkjør
  lesefila (0 endringer), rett testtallene og kjør sjekkene igjen.
- Commit-meldinger skrives på norsk i imperativ, uten prefiks, og slutter med
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- PR-teksten skrives på norsk og slutter med
  `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- Spør brukeren før merge.
