# Lisens og kildevilkår for data

Arkivets egne tekster, redaksjonelle sammendrag, dokumentasjon og grafikk er lisensiert
under [Creative Commons Navngivelse 4.0](https://creativecommons.org/licenses/by/4.0/deed.no).
Koden er lisensiert separat under MIT.

## Fakta fra tredjepartskilder

Kampdatoer, resultater, målscorere og tilskuertall er faktiske opplysninger. Kildene
kan likevel ha avtalevilkår, databasevern eller andre begrensninger som gjelder for
innhenting og systematisk gjenbruk. AaFK-arkivet gir derfor ingen videre lisens til
tredjepartsmateriale utover rettighetene prosjektet selv har.

Hver kamp har kildehenvisning per felt. `data/sources/` beskriver kjent lisens og
forbehold for hver kilde. Brukere som eksporterer eller bygger videre på datasettet må
selv kontrollere disse vilkårene.

FotMob-dataene fra 2011–2025 er et teknisk testgrunnlag fra et udokumentert endepunkt.
FotMobs vilkår tillater ikke automatiske tjenester eller systematisk bruk. Datasettet
skal derfor ikke omtales som en rettighetsavklart, fritt viderelisensiert FotMob-dump.

## Opphavsrettsbeskyttet tekst

Kampreferat fra Sunnmørsposten, aafk.no, NTB eller andre kopieres aldri inn i arkivet.
Datasettet i `data/` og alt som bygges av det, som nedlastinger, REST-API, MCP og
spørrefunksjonen, inneholder aldri kopiert referattekst.

Det eneste unntaket er avskrifter av avisreferat som arkivet har dokumentert rett til å
vise, for eksempel en tillatelse fra utgiveren eller en åpen lisens hos
Nasjonalbiblioteket. Slike avskrifter ligger i et eget, privat repo og vises bare på
kampsiden, med kreditering og lenke til faksimilen. De følger vilkårene i tillatelsen, ikke
lisensen over, og de inngår ikke i datasettet. Se [docs/REFERAT.md](docs/REFERAT.md).

- `report.body` og `report.summary` skal være skrevet for dette arkivet.
- Originalen lenkes fra `externalReports`, med utgiver og dato.
- Korte, tydelig markerte sitat kan brukes når sitatretten gjelder. Feltet har en teknisk
  grense på 300 tegn, men grensen er ikke i seg selv en juridisk tillatelse.
- Wikipedia brukes til faktasjekk, ikke som kilde for formuleringer.

Bruker du arkivets egne tekster, krediter «AaFK-arkivet» med lenke til prosjektet.
