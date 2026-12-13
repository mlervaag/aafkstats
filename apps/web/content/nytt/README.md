# Nytt i arkivet

Linjene bak [aafkarkivet.no/nytt](https://aafkarkivet.no/nytt): én kort linje for hver
endring i det arkivet inneholder, nyeste først.

## Når skal det skrives en linje?

Når en PR endrer kamper, sesonger, tabeller, personer, klubber, baner, kilder,
historiske observasjoner, konkurranser eller organisasjon i `data/`. CI stopper en slik
PR hvis den ikke legger til en ny fil her. Endringer som bare rører kode,
dokumentasjon eller interne arbeidsfiler (innhøsting, unntak, lesefiler) får ingen linje.

## Fila

Én ny fil per PR, slik at parallelle PR-er aldri skriver i samme fil. Navnet er datoen
og et kort tema: `2026-12-10-sunnmorsposten-1996.yaml`.

```yaml
- date: 2026-12-10
  pr: 431
  text: Laguttak og kampfakta for 24 kamper i 1996 lest i Sunnmørsposten.
```

- `date` er dagen linja skrives, på formen `ÅÅÅÅ-MM-DD`.
- `pr` er nummeret på PR-en, og det er påkrevd. Siden lenker til PR-en og bruker
  nummeret til å ordne linjene innenfor en dag. Skriv fila, opprett PR-en, legg inn
  nummeret og push på nytt. CI stopper PR-en til hver linje i fila har nummeret på
  akkurat den PR-en.
- `thanks` er valgfri: navnet eller aliaset til den som meldte inn opplysningen gjennom
  skjemaet på nettstedet, slik hen skrev det. Siden viser «Takk til …» etter linja. Bruk
  feltet bare når innsenderen oppga et navn; «Anonym» får ingen takk med navn.
- `link` er valgfri, men skal være med når linja handler om én side i arkivet: en
  sesong (`/sesong/1958`), en kamp (`/kamp/1971-05-01-molde-fk-aalesunds-fk`), en person,
  `/organisasjon`, `/spillere` og så videre. Hele linja blir da en lenke dit. Folk kommer
  til /nytt fra delte innlegg og vil se det som er lagt inn. Gjelder linja flere sesonger
  eller kamper uten ett naturlig sted, sløyfes feltet. Testen sjekker at adressen finnes.
- Fila er en liste. Gjør PR-en to ting som ikke lar seg si i én setning, kan den ha to
  linjer, men det er unntaket.

Testen i `apps/web/test/nytt.test.ts` sjekker formatet og stilreglene under.

## Stilen

Linja skal kunne leses av en supporter som aldri har sett koden.

1. **Én setning, høyst 180 tegn, med punktum til slutt.**
2. **Det som er nytt først, så hva som skjedde, så kilden.** «Laguttak og kampfakta for
   24 kamper i 1996 lest i Sunnmørsposten.» «AaFK–Molde 2–1 lagt inn, og tabellen
   oppdatert.»
3. **Faste verb i perfektum partisipp:** *lagt inn* (nytt), *oppdatert* (det samme med
   nyere tall), *rettet* (noe var feil), *lest i* (opplysninger hentet fra en avis eller
   bok), *koblet til*, *slått sammen*, *flyttet*, *avgjort* (en uenighet mellom kilder).
   Ingen «vi».
4. **Tall med sifre** når de teller det som er endret: «3 kamper», «24 personer».
   Tusenskille med mellomrom: «1 332».
5. **Tankestrek i resultater og årsspenn:** «AaFK–Brann 2–1», «1952–1976».
6. **Kilden med navn:** Sunnmørsposten, Tidens Krav, FotMob, RSSSF, NFFs årbøker,
   medlemsbladet. «Lest i» for aviser og bøker, «fra» for databaser og nettsteder.
7. **Ingen interne ord.** Ikke manifest, pilot, batch, kanonisere, recall, fixture eller
   «innlogget tilgang», og ikke PR-nummer i teksten. Testen stopper de vanligste.
