# Historiske Innhøstings-Guardrails

Dette dokumentet beskriver de automatiserte bevarings- og analyseverktøyene i AaFK-arkivet, innført i **PR #158** og utvidet i **PR #159** og den påfølgende innstrammingen.

Formålet med disse verktøyene er å gjøre de viktigste invariantene fra [`docs/HISTORISK_KILDEINNHOSTING_RUNBOOK.md`](HISTORISK_KILDEINNHOSTING_RUNBOOK.md) **maskinelt kontrollerbare og håndhevet i CI**.

Prinsippet er:
> **Automatiser kontrollen rundt historieskrivingen. Ikke automatiser historieskrivingen.**

---

## 1. Hovedkommandoer

| Kommando | Formål | Kjøres i CI? | Exit-kode ved feil |
|---|---|---|---|
| `pnpm data:historical-preservation` | Semantisk regresjonsvern for `data/people/` **og** strukturelt additivitetsvern for `data/sources/`, `data/source-results/`, `data/seasons/**/matches/`, `data/observations/` og `data/organization/snapshots/` | **Ja** (hard gate på alle PR-er) | `1` (hvis uautoriserte destruktive endringer) |
| `pnpm data:historical-harvest:check` | Cross-layer batch-audit mot `data/harvests/<id>.yaml`: inventar, sidedekning mot ekstraksjonene, funn ↔ arkiv i begge retninger, proveniens og bevaring | **Ja** (hard gate; PR-er som endrer kildedata må ha manifest) | `1` (hvis noen kontroll feiler) |
| `pnpm data:historical-audit` | Scope-basert audit uten manifest: Source Inventory, preflight, extraction coverage og review-validering av et markdown-dokument | Manuelt | `1` (hvis preflight feiler, scope er tomt eller review har mangler) |

### Hva som ikke kan omgås

Fire hull ble lukket etter gjennomgangen av PR #157–#159. De er verdt å kjenne, fordi de alle var måter å få grønt lys uten å ha gjort arbeidet:

1. **Bevaringsvernet dekket bare personer.** Sletting i kildekatalogen, kilderesultatene, kampene, observasjonene og snapshotene passerte grønt. Nå håndheves strukturell additivitet — BASE må være en delmengde av HEAD — for alle fem katalogene.
2. **Unntak kunne selvgodkjennes.** Samme commit kunne både slette historikk og legge inn dispensasjonen som godkjente slettingen. Et unntak gjelder nå bare dersom det fantes i BASE, og filen er dekket av `CODEOWNERS`.
3. **Sidedekning var en ren påstand.** `coverage.expected` utledes nå fra `extraction.pagesExpected` ved hver sjekk, og `reviewMethod.facsimile: unavailable` avvises når kilden har ALTO-skann og dermed tilgjengelig faksimile.
4. **Kontrollen gikk bare én vei.** Auditen sjekket at hvert funn pekte på noe ekte, men ikke at alt ekte kom fra et funn. Nå kreves det at alt som legges til i arkivet og siterer batchens kilder, gjøres rede for av et funn.

---

## 2. Kommando 1: `pnpm data:historical-preservation`

### Hva den sjekker
Kommandoen foretar en **strukturell og semantisk sammenligning** mellom `BASE` (f.eks. target-commit i PR) og `HEAD` (eller lokalt arbeidstre) for alle filer i `data/people/*.yaml`.

Den kontrollerer at følgende elementer **ikke kan forsvinne uten et godkjent unntak**:
1. **Personnavn (`name`):**
   - Eksisterende navn kan ikke endres eller forsvinne i stillhet (`DESTRUCTIVE_CHANGE`).
2. **Roller (`roles`):**
   - Identitet: `role.id`.
   - Gammel `role.id` må fortsatt eksistere.
   - Gammel `category`, `title`, `organizationId`, `body` og `note` kan ikke fjernes eller muteres uten unntak.
   - `sources` på rollen må bevares: `fields` kan ikke krympe, og `note` kan ikke fjernes.
   - Legitim presisering (f.eks. `to: null` → `to: "1960"`) klassifiseres som `SAFE_ENRICHMENT`.
3. **Kildereferanser (`sources`):**
   - Identitet: `sourceId` + `page`.
   - Eksisterende kildepåstander kan ikke fjernes.
   - `fields` på kildereferansen kan ikke krympe (`BASE.fields ⊆ HEAD.fields`).
   - `note` på kildereferansen kan ikke fjernes.
4. **Leverandørkilder (`providers`):**
   - Identitet: `providerId`.
   - Eksisterende `ProviderRef` kan ikke fjernes.
   - `fields` kan ikke krympe, og `url`, `retrievedAt` og `note` kan ikke fjernes.
5. **Konflikter (`conflicts`):**
   - Identitet: `field`.
   - Eksisterende konflikt kan ikke fjernes.
   - Ingen kildeverdier i konflikten kan slettes (`BASE.values ⊆ HEAD.values`), og `payloadHash` / `note` på verdier kan ikke forsvinne.
   - Overgang fra `unresolved` til `resolved` med korrekte beslutningsfelter (`chosen`, `chosenProviderId`, `decidedAt`, `reason`) er `SAFE_ENRICHMENT`.
   - Reversering fra `resolved` til `unresolved` eller fjerning av beslutningsbegrunnelse er `DESTRUCTIVE_CHANGE`.
6. **Navnevarianter (`names`):**
   - Eksisterende navneformer må bestå (`BASE.names ⊆ HEAD.names`).
7. **Trenerperioder (`coachSpells`):**
   - Identitet: `fromSeason`.
   - Alle felter (`fromSeason`, `toSeason`, `fromDate`, `toDate`, `note`) er beskyttet.
   - Presisering fra null/undefined til dokumentert verdi er `SAFE_ENRICHMENT`. Tap av oppgitt verdi er `DESTRUCTIVE_CHANGE`.
8. **Draktnummer (`squadNumbers`):**
   - Eksisterende draktnummer per sesong må bevares.
9. **Skalare metadata:**
   - `wikidata`, `position`, `nationality` og `note` kan ikke fjernes i stillhet.
10. **Personfiler:**
    - En hel personfil kan aldri slettes uten et godkjent unntak.

### Kamper som ikke er spilt

Kampene i `data/seasons/` vernes av det strukturelle additivitetsvernet: det som sto i `BASE`, skal stå i `HEAD`. Én gruppe kamper er likevel ikke historikk ennå. En kamp som står som `scheduled` eller `postponed` i `BASE`, har ikke fått et utfall, og det arkivet har om den er kildens terminliste. Den retter kilden til kampen går. Vernet godtar derfor dette uten unntak, og bare dette:

- **Status:** fra `scheduled` eller `postponed` til en annen åpen status eller til et utfall (`played`, `abandoned`, `awarded`, `cancelled`). En utsatt kamp er ikke avgjort; den kan terminfestes på nytt og spilles.
- **Planen:** `kickoff`, `venueId`, `neutralVenue`, `competition.round` og `referee` kan byttes mot en ny verdi. Slik stanset vernet Lillestrøm–AaFK i PR #275, der FotMob oppga «Aaraasen Stadion» på terminlista og «Åråsen Stadion» da kampen var spilt, og avsparket til Fredrikstad–AaFK i PR #258 og #261.
- **Flytting:** får kampen ny dato, får den ny ID og ny fil. Den gamle fila regnes som flyttet, ikke slettet, når den nye kampen har samme ID hos kilden (`aliases`).

Alt annet stanses som før. Et planfelt som forsvinner er tap. Lagene, konkurransen og sesongen er kampens identitet og kan ikke endres. Og har kampen et utfall i `BASE`, er arenaen, avsparket og dommeren historikk: da krever enhver endring et godkjent unntak.

Dette er grunnen til at rutinen etter kamp (`pnpm etter-kamp`) kan kjøres på et fast skjema uten dispensasjoner. Den skal aldri skrive tilbake en gammel verdi for å få grønn CI.

### CLI-flagg
```sh
# Sammenlign lokalt arbeidstre mot standard base (merge-base mot origin/main)
pnpm data:historical-preservation

# Eksplisitt base og head SHA (brukes i CI)
pnpm data:historical-preservation --base "$BASE_SHA" --head "$GITHUB_SHA"

# Maskinlesbar JSON-output
pnpm data:historical-preservation --json
```

### Resultatklassifisering
- `ADDITION`: Ny person, ny rolle eller nytt element lagt til.
- `SAFE_ENRICHMENT`: Ikke-destruktiv berikelse (f.eks. dokumentert sluttår eller løst konflikt).
- `REVIEW_REQUIRED`: Endring som bør vurderes redaksjonelt (advarsel).
- `DESTRUCTIVE_CHANGE`: Uautorisert fjerning eller destruktiv mutasjon av historikk (**Blokkerer PR/CI med exit 1**).
- `APPROVED_EXCEPTION`: Destruktiv endring som matcher et dokumentert unntak i `data/preservation-exceptions.yaml`.

---

## 3. Unntakshåndtering (`data/preservation-exceptions.yaml`)

Når en historisk korreksjon krever at en feilaktig opplysning eller duplikatrolle fjernes, må dette dokumenteres eksplisitt i `data/preservation-exceptions.yaml`.

### Eksempel
```yaml
exceptions:
  - entity: person
    id: karsten-nedregard
    path: roles/formann-1950
    change: remove
    reason: "Duplikatrolle slått sammen etter eksplisitt kildeavstemming mot primærkilde."
    sources:
      - sourceId: medlemsblad-1950
        page: "12"
        fields:
          - roles
    approvedIn: 158
```

### Regler for unntak
- **Målrettet:** Må angi nøyaktig `entity`, `id`, `path` og `change`.
- **Ingen wildcards:** Brede mønstre som `*`, `roles/*` eller `people/*` **avvises av schemaet**.
- **Obligatorisk begrunnelse:** `reason` må inneholde en reell forklaring (minst 10 tegn).
- **Stale exception reporting:** Unntak som ikke matcher noen faktisk endring i diffen, rapporteres som advarsler i konsolloggen slik at gamle dispensasjoner ikke blir stående.

---

## 4. Kommando 2: `pnpm data:historical-audit`

Utfører en samlet historisk batch-audit med fire hovedområder:
1. **Source Inventory & Orphan Detection:**
   - Identifiserer alle kilder i det definerte årsscopet (`--parent-source`, `--year-from`, `--year-to` eller `--source`).
   - Skiller mellom `discovered`, `inScope` og faktisk dokumentert `reviewStatus` (`reviewed`, `duplicate_or_reprint`, `unavailable`, `out_of_scope`, `unknown`).
   - Kilder med ukjent review-status flagges som `unknownReviewStatus`.
   - **Strict audit som standard:** `historical-audit` krever komplett review (`requireCompleteReview = true`) og feiler dersom kilder har `unknownReviewStatus`. Bruk `--preflight-only` for tidlig innsjekk før review-dokumentet er ferdigstilt.
   - **Orphan-deteksjon:** Oppdager automatisk ekstraksjoner eller source-results som refererer til `sourceId`-er som ikke eksisterer i `data/sources/`, og feiler auditen med feilmelding.
2. **Source preflight & extraction coverage:**
   - Skiller `extractionMode` (`alto`, `search_only`, `ocr_unavailable`, `manual`) fra `reviewStatus` (OCR-tilgjengelighet forveksles ikke med fysisk kildetilgjengelighet).
   - Rapporterer `ALTO complete`, `ALTO incomplete` og `Manual/no-ALTO` separat.
   - Validerer at extractionens egen `providerId` finnes i leverandørkatalogen.
   - For ALTO kreves `pagesProcessed === pagesExpected && pagesFailed.length === 0` for å være `altoComplete`. Ufullstendig ALTO gir feil under batch-audit.
3. **Semantisk harvest-diff:**
   - Sammenligner `BASE` og `HEAD` med robust semantisk claim-identitet (tåler innsetting/renummerering av resultater) og beregner faktiske batchmetrikker (nye personer, berikede personer, kilderesultater, kanoniske kamper, snapshots, observasjoner, konflikter).
4. **Review-dokumentvalidering (`markdown-v1`):**
   - Henter kildestatuser direkte fra **Source Inventory-tabellen** og matcher eksakte `sourceId`-er (f.eks. `medlemsblad-for-aalesunds-fotb-1954-cd1c`). En ren tekstomtale markerer ikke en kilde som `reviewed`.
   - Validerer tabellverdier mot autoritativt runbook-vokabular (`honor_created`, `milestone_created`, `mention_linked`, `observation_created`, `non_senior` m.fl.).
   - Sjekker at review-dokumenter ikke inneholder uferdige mal-placeholders (`<Antall>`, `<År>`, `<sourceId>`, `<YYYY-MM-DD>`, `TODO`, `XXX`, `[TBD]`).
   - Sjekker at visuell sidekontroll (`Sider visuelt kontrollert: X/X`) er 100 % fullført (forveksles ikke med kildeantall) og at Definition of Done-sjekkpunkter er avkrysset.

### CLI-eksempler
```sh
# Endelig batch-audit (krever review-fil og fullført review)
pnpm data:historical-audit \
  --parent-source aafk-medlemsblad \
  --year-from 1953 \
  --year-to 1956 \
  --review-file docs/data/MEDLEMSBLAD_1953_1956_REVIEW.md

# Tidlig preflight-audit underveis i innhøstingen (tillater unknown review status)
pnpm data:historical-audit \
  --parent-source aafk-medlemsblad \
  --year-from 1953 \
  --year-to 1956 \
  --preflight-only

# Maskinlesbar JSON-rapport
pnpm data:historical-audit --parent-source aafk-medlemsblad --year-from 1953 --year-to 1956 --preflight-only --json
```

---

## 5. Hva verktøyene IKKE gjør

Verktøyene er **utelukkende read-only** kontrollmekanismer. De skal **aldri**:
- Automatisk endre eller overskrive YAML-filer.
- Automatisk fatte historiske eller kildekritiske beslutninger.
- Automatisk koble usikre kamper eller personer.
- Fjerne eller ignorere historiske uenigheter.

Kildekritikken og historieskrivingen forblir et redaksjonelt og menneskelig ansvar etter runbooken i [`docs/HISTORISK_KILDEINNHOSTING_RUNBOOK.md`](HISTORISK_KILDEINNHOSTING_RUNBOOK.md).

---

## 7. Preservation Exceptions

`data/preservation-exceptions.yaml` er den eneste veien rundt kravet om streng historisk additivitet.

### To-trinns godkjenning

Et unntak virker **først når det finnes i BASE-commit**. Det betyr at en endring som trenger et unntak må deles i to:

1. En egen PR som legger inn unntaket i `data/preservation-exceptions.yaml`, med begrunnelse og kildehenvisning. Filen er dekket av `CODEOWNERS`, så et menneske må se den.
2. PR-en som utfører selve endringen. Den tar også unntaket ut av fila igjen, se «Et unntak brukes én gang» under.

Legges unntaket og endringen inn samtidig, rapporteres unntaket som **selvgodkjent** og gjelder ikke. Endringen telles da som destruktiv, og kjøringen feller.

PR-en i trinn 1 sletter ingenting og går gjennom. Unntaket står i rapporten under «NYE UNNTAK» som ventende på godkjenning, og i GitHub-sammendraget under «Nye unntak». Fram til desember 2026 feilet kjøringen på enhver PR som la inn et unntak, også når den ikke endret noe annet. Unntaks-PR-ene #370, #376 og #380 ble derfor slått sammen med rød CI, og stegene etter bevaringssjekken (typesjekk, lint, tester og bygg) ble aldri kjørt på dem.

```yaml
exceptions:
  - entity: source_result          # person | source | source_result | match | observation | organization_snapshot
    id: aalesunds-fotballklub-gjennem-1939-ec28
    path: seasons/1915/results/2   # konkret sti; brede wildcards er forbudt
    change: remove                 # remove | mutate | delete_file
    reason: Oppføringen var en dublett av nr. 1, bekreftet mot faksimile side 83.
    sources:
      - sourceId: aalesunds-fotballklub-gjennem-1939-ec28
        page: "83"
    approvedIn: 200                # PR-nummer
```

### Hva som regnes som samme unntak

Identiteten er `entity + id + path + change`. Begrunnelse og kildehenvisninger kan omformuleres uten at dispensasjonen regnes som ny — men endrer du sti eller endringstype, er det et nytt unntak som må godkjennes på nytt.

### Et unntak brukes én gang

Godkjenningen ligger i BASE. Endringen som bruker unntaket, kan derfor ta det ut av fila i samme PR, og skal gjøre det:

```bash
pnpm data:historical-preservation -- --base origin/main --consume
```

Kommandoen kjører kontrollen, og går den gjennom, flytter den unntakene endringen brukte, til `data/preservation-exceptions-archive.yaml`. Vernet leser ikke arkivfila når det avgjør en ny endring. Den finnes fordi begrunnelsene sier hvorfor en verdi ble endret.

Batch-sjekken (`pnpm data:historical-harvest:check`) leser unntakene på samme måte når den får `--base`: bare det som sto i BASE, gjelder. Slik kjører den når en PR endrer en fil i `data/harvests/`, for eksempel når en kamp-id i en batch byttes ut. Fram til desember 2026 leste den bare HEAD. Da godtok den ikke unntak som endringen hadde brukt og flyttet, og den godtok unntak som ble lagt inn i samme endring.

Etter hver push til main kjører CI batch-sjekken for alle batchene uten `--base`. Da sammenlignes hver batch med revisjonen den ble høstet fra (`baseRevision`), og spennet dekker alt som er slått sammen siden. Her gjelder også unntakene i arkivfila og de som venter i unntaksfila, for hvert av dem kom inn i en egen PR og ble godkjent der. Fra #327 til rettelsen i desember 2026 leste sjekken ikke arkivfila, og main ble rød etter hver godkjent endring som en eldre batch berører. PR-sjekkene var grønne hele tiden, så det ble ikke oppdaget før evalueringen 9. desember.

Før desember 2026 ble unntakene stående etter bruk. Da lå det 318 unntak i fila, alle brukt, og hvert av dem ville godkjent en ny endring på samme sti uten at noen hadde sett på den. `data/preservation-exceptions.yaml` skal være tom når ingen endring venter.

### Ubrukte unntak

Et unntak som ikke matcher noen faktisk endring rapporteres som `stale`. Det feller ikke bygget, men bør ryddes bort: et unntak som ligger igjen er en åpen dør ingen lenger holder øye med. Et brukt unntak som fortsatt står i fila, meldes med «MERK».

---

## 8. Lærdommer og permanente regler fra produksjonskjøringer (Golden Example: Medlemsblad 1950)

Første fullskala innhøsting av *AaFK Medlemsblad 1950* etablerte følgende normative guardrails og kontroller:

### 8.1 Sidedekning og katalogduplikater
- Katalogduplikater skal ikke doble kravet til visuell sidegjennomgang når duplikatforholdet er eksplisitt dokumentert og validert.
- `duplicate_or_reprint` ekskluderes kun fra `coverage.expected` dersom:
  1. `duplicateOf` finnes.
  2. `duplicateOf` finnes i batchens `sourceInventory`.
  3. Originalen har `reviewStatus: reviewed`.
  4. Det er oppgitt en eksplisitt `reason`.
- **Regel:** `Source Inventory count != unik visuell sidedekning`.

### 8.2 Semantisk disposisjonsvalidering (Created vs Enriched)
- `person_created`: Feiler ved `status: complete` dersom personen allerede fantes i BASE (bruk `person_enriched`).
- `person_enriched`: Feiler dersom personen ikke fantes i BASE (bruk `person_created`).
- `role_created`: Feiler dersom rollen allerede fantes i BASE på personen (bruk `role_enriched`).
- `role_enriched`: Feiler dersom rollen ikke fantes i BASE på personen (bruk `role_created`).
- `canonical_created`: Feiler dersom kampen fantes i BASE (bruk `canonical_enriched`).
- `canonical_enriched`: Feiler dersom kampen ikke fantes i BASE (bruk `canonical_created`).

### 8.3 Omvendt attribuering for kildekonflikter
- Nye `person.conflicts[]` som refererer til batchens kilder krever et tilhørende finding med `disposition: conflict_registered`.
- Konflikter er førsteklasses innhøstingsdata og skal aldri skjules i notater eller feilaktig overskrives.

### 8.4 Retrospektive kildepåstander og faktumår
- Kilderesultater fra historiske artikler (f.eks. en 1950-artikkel om 1927) skal lagres under sesongen for **faktumåret** (`seasons: [{ year: 1927 }]`), aldri publikasjonsåret.
- Hver kilde beholder sitt eget kilderesultat uavhengig av om kampen allerede er kanonisk eller omtalt i andre kilder (*multi-source provenance*).

### 8.5 Organisasjonsvalg og arbeidsår
- Valgdato $\neq$ automatisk snapshot-år. Årsmøtevalg sent på året for kommende sesong (f.eks. 29. november 1950 for arbeidsåret 1951) skal lagres på arbeidsårets snapshot (`1951-aafk.yaml`) og personroller for 1951.
- Oppgitte komiteer og lister i et snapshot skal være fullstendige iht. kilden innenfor det definerte claimet.

### 8.6 Ingen personperiode-interpolering
- Diskrete dokumenterte år (f.eks. styremedlem 1925, 1927, 1930, 1931) skal aldri interpoleres til en sammenhengende periode (`1925–1931`) uten eksplisitt kildebelegg for kontinuitet.

### 8.7 Turneringsprogresjon og ScorePerspective
- I utslagsturneringer (NM cup) kan ikke et lag ha et utslagsgivende tap i runde $N$ dersom kilden dokumenterer deltagelse i runde $N+1$.
- `scorePerspective: aafk` skal alltid dobbeltsjekkes mot trykt rekkefølge (hjemme/borte vs AaFK-perspektiv).

### 8.8 Firelags-avstemming (Four-Layer Reconciliation)
Før en batch settes til `status: complete`, skal fire lag fortelle nøyaktig samme historie:
$$\text{Faksimile} \longrightarrow \text{Review-logg} \longrightarrow \text{Manifest Findings} \longrightarrow \text{Target Data}$$


### 8.9 Created vs. enriched måles bare mens batchen innføres

Kontrollen i 8.2 sammenligner mot BASE, og det er riktig så lenge batchen er
under arbeid. Etter at den er merget, inneholder BASE batchens egne tillegg:
et ærlig `role_created` ville da begynt å felle seg selv ved neste PR, siden
rollen nå «allerede finnes i BASE». Fordi CI kjører `historical-harvest:check`
på **alle** manifester i `data/harvests/` ved hver PR, ville én merget batch
gjort alle senere PR-er røde.

Kontrollen gjelder derfor bare funn som er nye i diffen. Manifestene lastes fra
BASE, og et funn som allerede sto der med samme `id` er ferdig vurdert. Legges
et nytt funn til i en eksisterende batch, måles det som før.

Konsekvens for rekonstruerte manifester: en batch som dokumenterer arbeid som
alt står i arkivet, skal bruke `person_enriched` og `role_enriched`. Den
oppretter ingenting nå, og skal ikke påstå at den gjør det.

Får en kamp ny ID, for eksempel når en klubb slås sammen med en annen, peker
funnet på et nytt mål og måles på nytt. Den nye ID-en finnes ikke i BASE, så
funnet bytter fra `canonical_enriched` til `canonical_created`, slik PR #298
gjorde da kampen mot Tatran Prešov i 1959 fikk ny dato.

### 8.10 Samme identitet kan forekomme flere ganger i én liste

Det strukturelle additivitetsvernet parer listeelementer på identitet
(`id`, `no`, `year`, `sourceId`, `personId`, `date`). Én identitet kunne bare
peke på ett element, og den siste forekomsten vant. Et organisasjonssnapshot
som fører den samme personen både som kasserer i hovedstyret og som
forretningsfører i medlemsbladet — to legitime verv, én `personId` — fikk
dermed den første basisoppføringen sammenlignet med den siste HEAD-oppføringen,
og en helt uendret fil ble meldt som destruktiv mutasjon.

Indeksen er nå en kø per identitet: n-te forekomst i BASE pares mot n-te
forekomst i HEAD. Forsvinner én av to oppføringer, meldes det fortsatt som
fjerning.
