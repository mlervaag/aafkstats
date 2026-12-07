# Stikkprøve av fasiten for Tidens Krav

Fasiten som [Jev-piloten](../JEV_REFERAT_PILOT.md) måles mot, er lest fra
faksimile av maskiner. 35 av 65 sider har bare bildemodellens lesing
bak seg. Denne lista er de 35 sidene, til kontroll av et menneske.

## Slik gjør du det

1. Åpne siden fra lenken og finn omtalen av Aalesunds kamp.
2. Se om resultatet og målscorerne for Aalesund stemmer med raden under.
   Resultatet står med Aalesunds mål først.
3. Stemmer raden, sett `checked: true` på kampen i
   `packages/ingest/test/fixtures/jev-match-report-labels-tidens-krav.yaml`.
4. Stemmer den ikke, rett `aafkScorers`, `result` eller `report` i samme fil,
   skriv hva som var feil i `note`, og sett `checked: true`.
5. Kjør `pnpm research:jev-match-report-pilot -- --newspaper "Tidens krav"`.
   Kjøringen bruker lagrede svar og regner måltallene på nytt.

Ti sider er nok til å si om bildemodellen kan stoles på. På de fjorten sidene
assistenten har kontrollert, manglet den én målscorer og hadde ellers rett.

Selvmål føres ikke som målscorer. En form med `~` foran i fasitfila er
OCR-tekstens feillesing av navnet og skal stå.

## Sidene

| Kamp | Side | Resultat | Målscorere for Aalesund |
|---|---|---|---|
| `1947-05-11-aalesunds-fk-kfk` | [1947-05-12 s. 3](https://www.nb.no/items/9bab8bf9c95f6110d1a9a587460334f8?page=2) | 3–3 | ingen navngitt |
| `1947-06-07-kfk-aalesunds-fk` | [1947-06-09 s. 5](https://www.nb.no/items/2df6e99c8cfb6d9b339cba66d92724a6?page=4) | 0–3 | ingen navngitt |
| `1947-09-07-clausenengen-aalesunds-fk` | [1947-09-08 s. 2](https://www.nb.no/items/4aacdf687ad1fb46195d46fc92519d13?page=1) | 1–2 | ingen navngitt |
| `1947-09-21-kfk-aalesunds-fk` | [1947-09-23 s. 4](https://www.nb.no/items/e0f8f27f643d9f4bf563b8261e3f7397?page=3) | – | ikke et referat |
| `1947-10-05-aalesunds-fk-clausenengen` | [1947-10-06 s. 4](https://www.nb.no/items/c296aeae2893100a0b51ca67b9ac6ce3?page=3) | 5–1 | ingen navngitt |
| `1948-05-06-nordlandet-aalesunds-fk` | [1948-05-07 s. 2](https://www.nb.no/items/7c73d92829730866006bb86b8a833525?page=1) | 6–1 | ingen navngitt |
| `1948-05-30-aalesunds-fk-kfk` | [1948-05-31 s. 2](https://www.nb.no/items/024e4ef5adcf18347f4924babc35b594?page=1) | 1–2 | ingen navngitt |
| `1948-08-22-kfk-aalesunds-fk` | [1948-08-23 s. 2](https://www.nb.no/items/3a4ca8c7db231bc9a334fd712c0b975b?page=1) | – | ikke et referat |
| `1952-05-04-clausenengen-aalesunds-fk` | [1952-05-05 s. 2](https://www.nb.no/items/0e92b5943e063e8a6352c487cc7cc071?page=1) | 1–0 | Nedregård |
| `1953-09-06-aalesunds-fk-kfk` | [1953-09-07 s. 2](https://www.nb.no/items/662a2f1e3241823a8c67dc4df814b424?page=1) | 1–3 | Thorbjørn Aarø |
| `1955-10-09-aalesunds-fk-kfk` | [1955-10-10 s. 2](https://www.nb.no/items/7179bfdf2ef92f2a757ebcac246e4591?page=1) | 2–3 | Finsnes |
| `1956-05-13-braatt-aalesunds-fk` | [1956-05-14 s. 2](https://www.nb.no/items/9a3826a6abdd40c174fcab4d71e844e1?page=1) | 1–1 | ingen navngitt |
| `1956-05-20-aalesunds-fk-clausenengen` | [1956-05-22 s. 2](https://www.nb.no/items/febb3397deff59b86f0e0c362d72edc7?page=1) | 2–2 | ingen navngitt |
| `1958-05-11-aalesunds-fk-braatt` | [1958-05-12 s. 2](https://www.nb.no/items/c44cd048822e9ac6a230702e2e64e546?page=1) | 1–1 | ingen navngitt |
| `1959-05-07-dahle-aalesunds-fk` | [1959-05-08 s. 2](https://www.nb.no/items/ffde4aa435b0fe9008dcba467b384b25?page=1) | 1–0 | ingen navngitt |
| `1959-05-10-aalesunds-fk-clausenengen` | [1959-05-11 s. 2](https://www.nb.no/items/bf8b1a3b1e0d4576f404db3a162df4c4?page=1) | 2–2 | Tore Fladmark, Kristoffersen |
| `1962-05-13-aalesunds-fk-clausenengen` | [1962-05-14 s. 5](https://www.nb.no/items/76c57c550bccba7e4a9aeb58d9bf0e43?page=4) | 7–0 | Arne Finnsnes, Kjell Iversen, Steinar Nedregård |
| `1962-05-31-braatt-aalesunds-fk` | [1962-06-01 s. 4](https://www.nb.no/items/20575148c617524154d4ff70acb8fefa?page=3) | 3–0 | Kjell Iversen, With, Rutgerson |
| `1962-06-03-aalesunds-fk-kfk` | [1962-06-04 s. 1](https://www.nb.no/items/0c638c56a56d9bd26b8a39af61af00ea?page=0) | 3–0 | Kjell Iversen, Kjell Lutentun |
| `1962-09-23-aalesunds-fk-braatt` | [1962-09-24 s. 5](https://www.nb.no/items/13e55d10e3fc7dd71067d3ef76156918?page=4) | 5–1 | Svein Rødland, Johansen, Arnfinn Gjerde |
| `1964-05-24-kfk-aalesunds-fk` | [1964-05-25 s. 6](https://www.nb.no/items/a5d97e996f4b85b7b32eead5f575a16f?page=5) | 1–2 | Oddmund Pedersen |
| `1972-05-14-clausenengen-aalesunds-fk` | [1972-05-15 s. 6](https://www.nb.no/items/c45365888956c9f1d2b8d24ce893ce04?page=5) | 0–0 | ingen navngitt |
| `1973-06-03-aalesunds-fk-clausenengen` | [1973-06-06 s. 4](https://www.nb.no/items/08ccbdc70c89931fc9a797be24605b51?page=3) | 0–0 | ingen navngitt |
| `1974-04-28-aalesunds-fk-clausenengen` | [1974-04-29 s. 7](https://www.nb.no/items/db8f43001392c59771681d11d7f07ad9?page=6) | 0–0 | ingen navngitt |
| `1975-06-15-sunndal-aalesunds-fk` | [1975-06-16 s. 6](https://www.nb.no/items/86a4fe73e71ef0a41016f183932b5552?page=5) | 3–1 | Kallen Johannessen, Bjarte Steinsbu |
| `1979-03-17-aalesunds-fk-kfk` | [1979-03-19 s. 7](https://www.nb.no/items/d2204fd6e802f795416e67cdeb70694b?page=6) | 0–1 | ingen navngitt |
| `1982-05-31-kfk-aalesunds-fk` | [1982-06-01 s. 7](https://www.nb.no/items/d2d901c7d41ef04ab1c465f57f95d423?page=6) | 2–0 | John H. Aam, Stig Kavli |
| `1982-06-06-aalesunds-fk-sunndal` | [1982-06-07 s. 20](https://www.nb.no/items/31ba2c895c9edddbdd9e546d394a12b4?page=19) | 0–0 | ingen navngitt |
| `1982-09-12-aalesunds-fk-kfk` | [1982-09-13 s. 8](https://www.nb.no/items/63349becf314d4c425e90139b48e79f2?page=7) | 1–2 | Elling Kjerstad |
| `1984-06-14-clausenengen-aalesunds-fk` | [1984-06-15 s. 8](https://www.nb.no/items/92a34c1ed792d3922011f56eeb4947a6?page=7) | 1–1 | Tore Brogstad |
| `1984-06-20-aalesunds-fk-clausenengen` | [1984-06-21 s. 8](https://www.nb.no/items/f1c8a45acc4c18fb85246de91512cc41?page=7) | 5–0 | John Helge Aam, Jens Skarbø, Harald Thorsen |
| `1985-05-05-aalesunds-fk-sunndal` | [1985-05-06 s. 13](https://www.nb.no/items/01e838f96360b73ac81ce1eb105bd615?page=12) | 0–2 | ingen navngitt |
| `1985-08-11-sunndal-aalesunds-fk` | [1985-08-12 s. 13](https://www.nb.no/items/cddedd52dec20611fee8cced1457c074?page=12) | 0–3 | ingen navngitt |
| `1986-09-21-aalesunds-fk-sunndal` | [1986-09-24 s. 16](https://www.nb.no/items/dcb22125bb8dd66fbb5f278765731765?page=15) | – | ikke et referat |
| `1987-08-22-aalesunds-fk-sunndal` | [1987-08-24 s. 13](https://www.nb.no/items/76ce3cf97589f56fc62e24e4748e7a8e?page=12) | 3–0 | Einar A. Roth, Tore Brogstad, Lars J. Bjerknes |
