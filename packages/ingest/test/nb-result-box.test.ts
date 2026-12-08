import { describe, expect, it } from "vitest";
import { aafkSide, canonicalNames, knownNameFor, parseResultBoxes } from "../src/adapters/nb-result-box.js";

// Tre bokser slik sideteksten kommer ut av ALTO-leseren for Dagsavisen
// 19. april 2004: tankestreken mellom lagene har havnet etter pausen, og én
// stilling har fått et mellomrom. Bare faktalinjene er med.
const page = [
  "(0-0) 1.018 tilskuere. Mål: 0-1 Jarle Wee (90). Gult kort: Eivind Kampen og Helge André Jøndal, Raufoss. Jarle Steinsland og Reidar Dommersnes, Vard.",
  "¦ Skeid Aalesund 4-1 (3-0) - 1.299 tilskuere. Mål: 1-0 Daniel Braaten (6), 2- 0 Stian Theting (37), 3-0 Yngvar Ånensen (43), 3-1 Tor Hogne Aarøy (44), 4-1 Daniel Braaten (80). Gult kort: Espen Grina, Skeid. Eirik Hoseth, Aalesund",
  "¦ Strømsgodset Kongsvinger 1-1 (1-0) - 3.020 tilskuere. Mål: 1-0 Svein Tore Brandshaug (str.35), 1-1 Foday Scattred (84). Gult kort: Jaakko Nyberg, Kongsvinger.",
  "¦ Tromsdalen Sandefjord 1-2 (1-1) - 650 tilskuere.",
].join(" ");

describe("parseResultBoxes", () => {
  const boxes = parseResultBoxes(page);
  const aalesund = boxes.find((box) => box.teams.includes("Aalesund"))!;

  it("leser resultat, pause og tilskuertall", () => {
    expect(aalesund).toMatchObject({
      teams: "Skeid Aalesund",
      homeScore: 4, awayScore: 1, homeHalfTime: 3, awayHalfTime: 0,
      attendance: 1299,
    });
    expect(aalesund.issues).toEqual([]);
  });

  it("sier fra når avisas egen pause ikke stemmer med målrekka", () => {
    // Boksen har 3–0 til pause og Aarøys mål i det 44. minutt. Det er avisa
    // som er uenig med seg selv, og da skal pausen ikke føres.
    expect(aalesund.remarks).toEqual(["pausen står som 3-0, målene før pause gir 3-1"]);
  });

  it("gir hvert mål til laget stillingen sier fikk det, også når OCR-en har delt stillingen", () => {
    expect(aalesund.goals).toEqual([
      { minute: 6, type: "goal", team: "home", player: "Daniel Braaten" },
      { minute: 37, type: "goal", team: "home", player: "Stian Theting" },
      { minute: 43, type: "goal", team: "home", player: "Yngvar Ånensen" },
      { minute: 44, type: "goal", team: "away", player: "Tor Hogne Aarøy" },
      { minute: 80, type: "goal", team: "home", player: "Daniel Braaten" },
    ]);
  });

  it("leser straffe", () => {
    const godset = boxes.find((box) => box.teams.includes("Strømsgodset"))!;
    expect(godset.goals[0]).toEqual({ minute: 35, type: "penalty_goal", team: "home", player: "Svein Tore Brandshaug" });
    expect(godset.attendance).toBe(3020);
  });

  it("lar ikke én boks lese inn i den neste", () => {
    const godset = boxes.find((box) => box.teams.includes("Strømsgodset"))!;
    expect(godset.goals).toHaveLength(2);
  });

  it("forkaster en boks der målrekka ikke gir resultatet", () => {
    const [box] = parseResultBoxes("¦ Aalesund Hødd 3-1 (1-0) - 2.100 tilskuere. Mål: 1-0 A Bcd (12), 2-0 E Fgh (60). Gult kort: Ingen.");
    expect(box!.issues.join(" ")).toContain("målrekka ender på 2-0");
  });

  it("forkaster en boks med mål uten målrekke", () => {
    const tromsdalen = boxes.find((box) => box.teams.includes("Tromsdalen"))!;
    expect(tromsdalen.issues).toEqual(["boksen har mål, men ingen målrekke"]);
  });

  it("sier fra når pausen ikke stemmer med målene før pause", () => {
    const [box] = parseResultBoxes("¦ Aalesund Hødd 2-0 (2-0) - 2.100 tilskuere. Mål: 1-0 A Bcd (12), 2-0 E Fgh (60).");
    expect(box!.issues).toEqual([]);
    expect(box!.remarks.join(" ")).toContain("pausen står som 2-0");
  });

  it("leser formen med bane og «tilsk.», og dommer uten klubben hans", () => {
    const [box] = parseResultBoxes("¦ Aalesund Mandalskameratene 5-2 (3-0) - Kråmyra: 5.176 tilsk. Mål: 1-0 Thor Hogne Aarøy (23), 2-0 Joakim Rune Austnes (29), 30 Morten Moldskred (32), 3-1 Tor Olve Fagnastøl (47), 3-2 André Herfindal (55), 4-2 Morten Moldskred (60), 5-2 Erlend Holm (66). Gult kort: Håvard Karlsen, MK. Dommer: Kjetil Sælen, Arna-Bjørnar.");
    expect(box).toMatchObject({ venue: "Kråmyra", attendance: 5176, referee: "Kjetil Sælen" });
    // «30» er «3-0» der OCR-en mistet streken. Målrekka går opp, så den godtas.
    expect(box!.issues).toEqual([]);
    expect(box!.goals.map((goal) => `${goal.minute} ${goal.team}`)).toEqual([
      "23 home", "29 home", "32 home", "47 away", "55 away", "60 home", "66 home",
    ]);
  });

  it("tar med forbokstaver og forkortelser i dommerens navn", () => {
    // Sunnmørsposten skrev «Hans Christian Stormoen» og «Jon E. Skjervold» om de samme kampene.
    const box = (referee: string) => parseResultBoxes(`¦ Aalesund Hødd 1-0 (0-0) - 2.100 tilskuere. Mål: 1-0 A Bcd (12). Dommer: ${referee}`)[0]!.referee;
    expect(box("Hans Chr. Stormoen, Årstad.")).toBe("Hans Chr. Stormoen");
    expect(box("Jon E. Skjervold, Fet.")).toBe("Jon E. Skjervold");
    expect(box("H.C. Hansen, Lyn.")).toBe("H.C. Hansen");
    // Punktum etter et helt etternavn avslutter fortsatt navnet.
    expect(box("Kjell Alseth. Gult kort: Peter Kovacs, Tromsø.")).toBe("Kjell Alseth");
    expect(box("Jon Lie. Gult kort: Peter Kovacs, Tromsø.")).toBe("Jon Lie");
  });

  it("tåler at OCR-en leser tall som bokstaver, og «Mål:» som «Måt»", () => {
    // Dagsavisen 2. juli 2001 og 18. april 2006.
    const [first] = parseResultBoxes("¦ ¦ Aalesund - Start 1-1 (OG) Kråmyra stadion 764 tilskuere Mål: lO Hans Jørgen Andersen (55), 1-1 Andreas Ottosson (90). Dommer: Stig Rune Krokdal, Rosenborg. Gult kort: Nils Ottar Sandø, Aalesund.");
    expect(first).toMatchObject({
      teams: "Aalesund Start", homeScore: 1, awayScore: 1, homeHalfTime: 0, awayHalfTime: 0,
      venue: "Kråmyra stadion", attendance: 764, referee: "Stig Rune Krokdal",
    });
    expect(first!.issues).toEqual([]);
    expect(first!.goals.map((goal) => `${goal.minute} ${goal.team} ${goal.player}`)).toEqual([
      "55 home Hans Jørgen Andersen", "90 away Andreas Ottosson",
    ]);

    const [second] = parseResultBoxes("P Aalesund Haugesund 2-1 (0-1) - Color Line stadion: 10.200 tilsk. Måt 0-1 Jørn Rikard Hansen (42), 1-1 Joakim Austnes (82), 2-1 Tor Hogne Aarøy (86). Dommen Morten Høgberg, Manglerud Star. Gult kort: Sten Ove Eike, Haugesund.");
    expect(second).toMatchObject({ teams: "Aalesund Haugesund", venue: "Color Line stadion", attendance: 10200, referee: "Morten Høgberg" });
    expect(second!.issues).toEqual([]);
    expect(second!.goals).toHaveLength(3);
  });

  it("lar pausen mangle når parentesen ikke lar seg lese som en pause", () => {
    const [box] = parseResultBoxes("¦ Aalesund Hødd 1-0 (I8) - 2.100 tilskuere. Mål: 1-0 A Bcd (12).");
    expect(box!.homeHalfTime).toBeUndefined();
    expect(box!.issues).toEqual([]);
  });

  it("fører selvmål uten navn når avisa bare skriver «Selvmål»", () => {
    const [box] = parseResultBoxes("¦ Aalesund Løv-Ham 2-0 (1-0) - 3.000 tilskuere. Mål: 1-0 Selvmål (23), 2-0 Dag Roar Ørsal (70).");
    expect(box!.goals[0]).toEqual({ minute: 23, type: "own_goal", team: "home" });
    expect(box!.issues).toEqual([]);
  });

  it("setter fullt navn når etternavnet gjentas i samme boks", () => {
    const [box] = parseResultBoxes("¦ Aalesund Tromsdalen 3-0 (1-0) - 900 tilskuere. Mål: 1-0 Hans Jørgen Andersen (12), 2-0 Andersen (60), 3-0 Aarøy (80).");
    expect(box!.goals.map((goal) => goal.player)).toEqual(["Hans Jørgen Andersen", "Hans Jørgen Andersen", "Aarøy"]);
  });

  it("leser 0–0 uten målrekke", () => {
    const [box] = parseResultBoxes("¦ Hødd Aalesund 0-0 (0-0) - 1.450 tilskuere. Gult kort: Ingen.");
    expect(box).toMatchObject({ homeScore: 0, awayScore: 0, attendance: 1450, goals: [], issues: [] });
  });
});

describe("aafkSide", () => {
  it("leser siden av hvor navnet står", () => {
    expect(aafkSide("Skeid Aalesund")).toBe("away");
    expect(aafkSide("Aalesund Pors Grenland")).toBe("home");
    expect(aafkSide("Strømsgodset Kongsvinger")).toBeUndefined();
    // Bare ett lag i teksten: da vet vi ikke hvilken side det er.
    expect(aafkSide("Aalesund")).toBeUndefined();
  });
});

describe("knownNameFor", () => {
  const known = ["Tor Hogne Aarøy", "Eirik Hoseth", "Lasse Olsen", "Trond Nilsen"];

  it("retter et navn som ligger ett tegn fra et kjent", () => {
    expect(knownNameFor("Tor Hogne Aarey", known)).toBe("Tor Hogne Aarøy");
    expect(knownNameFor("Eirik Hoseth", known)).toBe("Eirik Hoseth");
  });

  it("kjenner igjen samme navn med mellomnavn, og etternavnet alene", () => {
    expect(knownNameFor("Lasse Rune Olsen", known)).toBe("Lasse Olsen");
    expect(knownNameFor("Hoseth", known)).toBe("Eirik Hoseth");
    expect(knownNameFor("dos Santos", ["Paulo dos Santos", "Eirik Hoseth"])).toBe("Paulo dos Santos");
    expect(knownNameFor("Nilsen", [...known, "Per Nilsen"])).toBeUndefined();
    expect(knownNameFor("Joachim Austnes", ["Joakim Austnes", "Eirik Hoseth"])).toBe("Joakim Austnes");
    expect(knownNameFor("Trond Olsen", ["Frode Olsen"])).toBeUndefined();
    // Å og Aa er samme lyd og samme navn.
    expect(knownNameFor("Tor Hogne Årøy", ["Tor Hogne Aarøy"])).toBe("Tor Hogne Aarøy");
  });

  it("lar et ukjent navn stå", () => {
    expect(knownNameFor("Paul Tang", known)).toBeUndefined();
    expect(knownNameFor("Lasse Nilsen", known)).toBeUndefined();
  });
});

describe("canonicalNames", () => {
  it("lar et navn avisa har trykt likt tre ganger slå én avvikende forekomst i arkivet", () => {
    const names = canonicalNames(
      ["Paulo dos Santos", "Paulo dos Santos", "Paulo dos Santos", "Paulo Dos Santos"],
      ["Paolo dos Santos"],
    );
    expect(names.get("Paulo dos Santos")).toBe("Paulo dos Santos");
    expect(names.get("Paulo Dos Santos")).toBe("Paulo dos Santos");
  });

  it("bruker arkivets navn når lesningen peker på nøyaktig ett", () => {
    const names = canonicalNames(["Thor Hogne Aarøy", "Amund Skin"], ["Tor Hogne Aarøy", "Amund Skiri"]);
    expect(names.get("Thor Hogne Aarøy")).toBe("Tor Hogne Aarøy");
    expect(names.get("Amund Skin")).toBe("Amund Skiri");
  });

  it("samler OCR-varianter av et ukjent navn om den som ligger nærmest de andre", () => {
    const names = canonicalNames(["Erling Ytteriand", "Erling Ytterland", "Erling Ytt erland", "Erling Vtterland"], []);
    expect(new Set(names.values())).toEqual(new Set(["Erling Ytterland"]));
  });

  it("holder to ukjente spillere fra hverandre", () => {
    const names = canonicalNames(["Kabba Samura", "Kristian Simonsen"], []);
    expect(names.get("Kabba Samura")).toBe("Kabba Samura");
    expect(names.get("Kristian Simonsen")).toBe("Kristian Simonsen");
  });
});
