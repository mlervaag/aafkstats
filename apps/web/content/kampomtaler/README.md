# Kampomtaler

Kampen fortalt med arkivets egne ord. Én fil per kamp, `<kampens ID>.yaml`, vist på kampsiden
foran hendelseslista og listet på `/historier`.

En omtale er ikke et avisreferat. Avskrevne avisreferat er avisas tekst og følger
[docs/REFERAT.md](../../../../docs/REFERAT.md).

## Reglene

1. **Skriv ut fra dataene, aldri ut fra en avistekst.** Grunnlaget er det arkivet har: mål, kort,
   bytter, oppstillinger, tilskuere, tabell, tidligere møter. Ingen setning, vending eller
   vurdering hentes fra et referat, heller ikke omskrevet.
2. **Det en bok forteller, går gjennom en observasjon.** Den må ligge i `data/observations/`, boka
   nevnes i teksten eller under den, og påstanden får en kontroll av typen `observation`.
3. **Hvert tall og hver superlativ har en kontroll.** `claim` er ordene slik de står i teksten.
   Testen stopper på tall (også skrevet med bokstaver), «første», «eneste», «største» og lignende
   som ingen kontroll dekker.
4. **Det arkivet ikke vet, står ikke der.** Mangler noe leseren ville ventet å finne, sier `gap`
   det i én setning.
5. **To til fire korte avsnitt.** Hva som sto på spill, hvordan kampen gikk, og hva den førte til.
   Kampsiden viser alle hendelsene rett under, så omtalen tar bare med dem som betyr noe.
6. **Nøktern stil.** Tittelen sier hva kampen handler om. Ingen gjetning om stemning, spill eller
   hva noen tenkte.

## Fila

```yaml
match: 2011-07-28-aalesunds-fk-elfsborg
title: Tre mål på atten minutter mot Elfsborg
paragraphs:
  - >-
    [Solomon Okoronkwo](/personer/solomon-okoronkwo) scoret etter fem minutter, …
gap: Arkivet mangler …            # valgfri
sources:
  - { name: FotMob, url: "https://…" }                      # må stå på kampen
  - { name: Opp fra myra, sourceId: opp-fra-myra-…, pages: 61–68 }   # må stå i kilderegisteret
checks:
  - { kind: moment, claim: scoret etter fem minutter, minute: 5, event: goal, personId: solomon-okoronkwo, score: 1-0 }
```

Kamper, personer og sesonger lenkes med `[tekst](/kamp/…)`, `[tekst](/personer/…)` og
`[tekst](/sesong/…)`. En spiller skrives slik navnet står på personsiden.

## Kontrollene

Resultater står alltid med AaFKs mål først.

| Type | Hva den prøver |
|---|---|
| `moment` | En hendelse i kampen: minutt, type, lag, spiller (`personId` for AaFK, `player` for motstanderen), målgivende (`assist`), hvem som gikk ut (`off`) og stillingen etter målet (`score`). Med `match` gjelder den en annen kamp teksten nevner. `minute: null` er et mål uten minutt i arkivet. |
| `facts` | Pause, stilling etter ordinær tid, sluttresultat, straffer, tilskuere, stadion, stadium, runde, skudd på mål og ballbesittelse. |
| `kick`, `kicksNotScored` | Ett spark i straffesparkkonkurransen, og hvor mange som ikke gikk inn. |
| `table`, `tableAfterRound` | En rad i sluttabellen, og AaFKs plass etter en runde. Er kampen ikke i serien, sier `competition` hvilken tabell. |
| `pointsBeforeLastRound` | Poengene til begge lagene før siste serierunde, regnet ut av sluttabellen. |
| `largestWinSoFar`, `largestWinOfType` | Ingen tidligere seier i samme type turnering var like stor, og ingen annen seier i det hele tatt. |
| `firstAtStage`, `nextAtStage` | Kampen er AaFKs første på dette stadiet, for eksempel en finale, og hvilken kamp som er den neste. Med `match` gjelder `firstAtStage` en annen kamp. |
| `stageMatches` | Alle AaFKs kamper på dette stadiet til og med den siste i `matchIds`. |
| `winsAtStage` | AaFKs seier nummer `count` på dette stadiet, også seire på straffer. Med `match` gjelder den en annen kamp. |
| `firstOfType`, `typeSeasons` | Kampen er AaFKs første i denne typen turnering, for eksempel i Europa, og hvilke sesonger laget har vært med. |
| `firstWinInCompetition` | AaFKs første seier i en turnering, etter `winless` kamper uten. |
| `firstAtVenue`, `lastAtVenue` | Kampen er den første på et stadion, og en annen kamp er den siste på et annet. |
| `mostGoalsAtTier` | Ingen annen seriekamp på nivået har så mange AaFK-mål. |
| `attendanceRecordUntil` | Ingen tidligere kamp hadde like mange tilskuere, og `until` er den første med flere. Med `venue` gjelder det ett stadion. |
| `onlyResult` | Ingen annen kamp i arkivet har endt med dette resultatet. |
| `daysSince` | Dager fra en annen kamp til denne, negativt når den kom etterpå. |
| `startedBoth` | Alle som startet både i denne og en annen kamp. Krever to hele oppstillinger. |
| `disagreement` | En kilde sier noe annet enn arkivet, og uenigheten er ført på kampen. |
| `firstLeg`, `afterExtraTime` | Kampen er den første av to, og en annen kamp gikk til ekstraomganger. |
| `observation` | Observasjonen finnes, har ordene i `contains`, og kilden står under teksten. |

Kontrollene fra historiene kan også brukes, blant dem `match`, `matches`, `scorer`, `appearance`,
`seasonGoals`, `tierSeasons` og `homeAttendanceRank`. Se [`../historier/README.md`](../historier/README.md).
