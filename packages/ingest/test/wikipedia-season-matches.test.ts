import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  expandFromSquad,
  parseSeasonMatches,
  parseSquadNames,
} from "../src/adapters/wikipedia-season-matches.js";

const wikitext = readFileSync(resolve(import.meta.dirname, "fixtures/wikipedia-it-season-excerpt.wiki"), "utf8");
const matches = parseSeasonMatches(wikitext);

describe("parseSeasonMatches", () => {
  it("leser hver kampmal i artikkelen", () => {
    expect(matches).toHaveLength(3);
    expect(matches.flatMap((match) => match.issues)).toEqual([]);
  });

  it("leser dato, lag, resultat, bane, tilskuertall og dommer", () => {
    expect(matches[0]).toMatchObject({
      date: "2005-04-10",
      home: "Rosenborg", away: "Aalesund",
      homeScore: 2, awayScore: 2,
      venue: "Lerkendal Stadion",
      attendance: 17061,
      referee: "Per Ivar Staberg",
    });
  });

  it("tar det fulle navnet fra lenkemålet, ikke etternavnet som vises", () => {
    expect(matches[0]!.goals).toEqual([
      { minute: 33, type: "goal", team: "away", player: "Eirik Hoseth" },
      { minute: 58, type: "goal", team: "home", player: "Roar Strand" },
      { minute: 60, type: "penalty_goal", team: "away", player: "Rune Berger" },
      { minute: 90, type: "goal", team: "home", player: "Thorstein Helstad" },
    ]);
  });

  it("leser italiensk dato med ordenstegn og to mål i samme mal", () => {
    const cup = matches[2]!;
    expect(cup.date).toBe("2019-05-01");
    expect(cup.goals.filter((goal) => goal.player === "Agdestein").map((goal) => goal.minute)).toEqual([27, 53]);
    // Uten lenke er etternavnet alt kilden sier, og det sies fra om.
    expect(cup.shortNames).toContain("Agdestein");
  });

  it("fører selvmål på laget som fikk målet", () => {
    const text = `{{Incontro di club
|Giornomese = 5 luglio
|Anno = 2009
|Squadra 1 = Odd Grenland
|Squadra 2 = Aalesund
|Punteggio 1 = 1
|Punteggio 2 = 0
|Marcatori 1 = [[Anders Lindegaard|Lindegaard]] {{Goal|80|aut.}}
|Marcatori 2 =
}}`;
    expect(parseSeasonMatches(text)[0]!.goals).toEqual([
      { minute: 80, type: "own_goal", team: "home", player: "Anders Lindegaard" },
    ]);
  });

  it("stryker parentesen Wikipedia bruker for å skille artikler", () => {
    const text = `{{Incontro di club
|Giornomese = 5 luglio
|Anno = 2009
|Squadra 1 = Aalesund
|Squadra 2 = Odd Grenland
|Punteggio 1 = 0
|Punteggio 2 = 1
|Arbitro = [[Tore Hansen (arbitro)|Hansen]]
|Marcatori 1 =
|Marcatori 2 = {{Goal|45}} [[Péter Kovács (calciatore)|Kovács]]
}}`;
    const [match] = parseSeasonMatches(text);
    expect(match!.referee).toBe("Tore Hansen");
    expect(match!.goals[0]!.player).toBe("Péter Kovács");
  });

  it("melder fra når målene ikke gir resultatet", () => {
    const text = `{{Incontro di club
|Giornomese = 1º maggio
|Anno = 2011
|Squadra 1 = Stranda
|Squadra 2 = Aalesund
|Punteggio 1 = 0
|Punteggio 2 = 2
|Marcatori 1 = Aarøy {{Goal|10}}<br />Phillips {{Goal|20}}
|Marcatori 2 =
}}`;
    expect(parseSeasonMatches(text)[0]!.issues.join(" ")).toContain("målene gir 2-0");
  });

  it("hopper over en mal uten resultat", () => {
    expect(parseSeasonMatches("{{Incontro di club\n|Giornomese = 5 luglio\n|Anno = 2009\n|Squadra 1 = A\n|Squadra 2 = Aalesund\n|Punteggio 1 =\n|Punteggio 2 =\n}}")).toEqual([]);
  });
});

describe("stallen som fasit for etternavn", () => {
  const squad = parseSquadNames(wikitext);

  it("leser fulle navn fra stallmalen, med og uten lenke", () => {
    expect(squad.length).toBeGreaterThan(4);
    expect(squad.every((name) => !name.includes("[") && !name.includes("<"))).toBe(true);
  });

  it("setter fullt navn når nøyaktig én i stallen passer", () => {
    expect(expandFromSquad("Olsen", ["Lasse Olsen", "Trond Fredriksen"])).toBe("Lasse Olsen");
    expect(expandFromSquad("Olsen", ["Lasse Olsen", "Frode Olsen"])).toBeUndefined();
    expect(expandFromSquad("Olsen", ["Per Olsenius"])).toBeUndefined();
  });
});
