# Historier fra arkivet

Én fil per historie, `<slug>.yaml`, vist på `/historier/<slug>`. En historie er en sammensatt
fortelling der kampdata, spillerhistorikk og kildene peker på noe mer enn hver opplysning for seg.

Sidene er skjult inntil videre: de kan åpnes med lenke, men står ikke i menyen, i sitemapet eller
i søkemotorene (`robots: noindex`). Lenk ikke til dem fra andre sider før det er bestemt.

## Reglene

1. **Fakta og tolkning holdes adskilt.** Avsnitt av typen `text` er fakta. En tolkning står i en
   `question`-blokk, formulert som et spørsmål, og vises adskilt fra resten.
2. **Hver påstand lenker dit den kan kontrolleres.** Kamper, personer og sesonger lenkes med
   `[tekst](/kamp/…)`, `[tekst](/personer/…)`, `[tekst](/sesong/…)`. Det en bok forteller, står med
   boka nevnt i teksten og med observasjonen i `observations`, så boka og siden vises under avsnittet.
   Fortellinger fra bøkene skal først inn som observasjoner i `data/observations/`.
3. **Tall i teksten har en kontroll.** Hvert resultat, kamptall, tilskuertall og hver tabellplass
   som står i løpende tekst, får en linje i `checks` med påstanden ordrett i `claim`. Testen
   (`apps/web/test/stories.test.ts`) bygger hele arkivet og feiler om en påstand ikke holder.
   Tabeller, spillerkort og søyler regnes ut av arkivet og trenger ingen kontroll.
4. **Det arkivet ikke vet, sies.** Hull i dataene og steder der kilder og data spriker, står i
   `limits`. Bruk ikke en påstand som går lenger enn det som kan belegges.
5. **Tekststilen er arkivets.** Overskriften sier hva historien handler om, uten slagord. Ingen
   «Visste du?», ingen superlativer som ikke er kontrollert.
6. **Delingsbildet har ett nøkkeltall.** `card: { value, label }` står på bildet for historien.
   Tallet må stå ordrett i ingressen eller et avsnitt (testen sjekker det), så det er dekket av
   kontrollene der.

Historiene vises også på sidene de handler om: kamper og personer som teksten lenker til eller
som står i en kamptabell eller et spillerkort, og sesongen i `date` (`lib/story-mentions.ts`).

## Blokkene

| Type | Hva den viser |
|---|---|
| `heading` | Mellomtittel. |
| `text` | Et faktaavsnitt med lenker, og kildene under. |
| `question` | En tolkning: spørsmålet og eventuelt et kort svar på hva som kan og ikke kan sies. |
| `matches` | Kamper i rekkefølge med samlet resultat. `attendance: true` tar med tilskuere. |
| `compare` | To eller flere rekker kamper side om side (S–U–T, mål, per kamp). |
| `player` | Kamper, mål og sesonger, regnet som på spillersiden. |
| `attendance` | Tilskuere: `seasons: { from, to }` gir snitt per sesong, `season` gir hver hjemmekamp. |
| `flow` | Søyler per sesong for et tall fra kampforløpet (`leadsNotWon`, `concededLate`), bare sesongene der hvert seriemål har minutt. |
| `goalMinutes` | Mål for og mot per kvarter i seriekampene en sesong. |
| `xg` | Mål og xG, skudd og ballbesittelse i sesongene der hver seriekamp har xG. |

## Kontrollene

`match` (resultat, tilskuere), `matches` (S-U-T og mål for en rekke kamper), `event` (mål, rødt
kort i et gitt minutt), `scorer` (antall mål i en rekke kamper), `appearance` (start, innbytter,
benk eller ikke med), `player` (kamper, mål, sesonger som på spillersiden), `standing` (plass og
poeng), `seasonAttendance` (snitt per sesong), `averageAttendance` (snitt for en rekke kamper) og
`noLossAfter` (ingen tap etter en dato i en sesong), `seasonGoals` (seriemål for én spiller i én
sesong), `scoredTogether` (seriekamper der flere spillere scoret), `bestSeasonGoals` (ingen annen
spiller har flere seriemål i én sesong i et tidsrom) `seasonLeagueGoals` (lagets seriemål, og
plassen blant alle sesongene), `tierSeasons` (hvilke sesonger laget spilte på et nivå i et tidsrom)
og `homeAttendanceRank` (plassen et tilskuertall har blant hjemmekampene med kjent tall i et
tidsrom, med `from` og `before`). `seasonLeagueGoals` kan få `tier` for å rangere bare sesongene på
ett nivå, og `leagueScoringRate` kontrollerer seriemål, seriekamper, straffemål og plassen på mål per
kamp blant alle spillersesonger på et nivå med minst `minGoals` mål. `leagueMinutes` kontrollerer
anslåtte seriminutter (startoppstilling, bytter og røde kort, 90 minutter per kamp, uten tilleggstid),
minutter per mål med og uten straffer, og eventuelt siste seriekamp. Teksten skal si at minuttene er
regnet ut, ikke ført.

Kampforløpet: `seasonFlow` (kamper ledet uten å vinne, poeng tapt fra ledelse, baklengsmål og poeng
tapt eller vunnet fra og med 80. minutt, med plass blant de komplette sesongene), `goalPeriod` (mål for
og mot i ett kvarter). Tabell og sesonger: `tableRank` (plass i serietabellen på mål for eller mot),
`seasonRank` (plass blant AaFKs sesonger, eventuelt bare nedrykkssesongene) og `seasonXg` (xG, skudd,
ballbesittelse og plass på xG mot).

En `matches`-blokk kan få `scorers` med opptil tre spillere, som får hver sin målkolonne.
