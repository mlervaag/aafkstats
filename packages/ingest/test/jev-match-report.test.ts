import { describe, expect, it, vi } from "vitest";
import { readNewspaperBlocks, selectReportWindow, type NewspaperBlock } from "../src/adapters/nb-newspaper-blocks.js";
import { compareFacts, factBoxAgainstMatch, readFactBox } from "../src/adapters/nb-newspaper-fact-box.js";
import { buildIssueSearchUrl, findOpponentNewspaper, openIssues, OPPONENT_NEWSPAPERS, rankPages, type OpenIssue } from "../src/adapters/nb-newspaper-issues.js";
import {
  ARTICLE_QUESTIONS,
  askableBlocks,
  blockKey,
  blockQuestions,
  compareWithLabel,
  decideReport,
  fewestPeople,
  isBareHit,
  matchState,
  nameCandidates,
  opponentNameForms,
  personKey,
  playedKey,
  relevantBlocks,
  reportQuestions,
  scoredKey,
  suggestPeople,
  type NameCandidate,
  type RegistryPerson,
  type ReportDecision,
  type ReportMatch,
} from "../src/jev/match-report.js";
import { JevClient } from "../src/jev/newspaper-pilot.js";

const match: ReportMatch = {
  matchId: "1930-08-31-aalesunds-fk-selbak",
  date: "1930-08-31",
  opponent: "Selbak",
  opponentNames: ["Selbak"],
  isHome: true,
  aafkGoals: 6,
  opponentGoals: 3,
};

function block(index: number, text: string): NewspaperBlock {
  return { index, x: 0, y: index * 100, width: 500, height: 80, text };
}

function alto(blocks: string[]): string {
  return `<alto><Layout><Page>${blocks.join("")}</Page></Layout></alto>`;
}

function textBlock(position: string, lines: string[][]): string {
  const rendered = lines.map((words) => `<TextLine>${words.join("<SP/>")}</TextLine>`).join("");
  return `<TextBlock ID="B" ${position}>${rendered}</TextBlock>`;
}

const word = (content: string, extra = "") => `<String CONTENT="${content}" ${extra}/>`;

describe("avisside lest avsnitt for avsnitt", () => {
  it("holder avsnittene fra hverandre og setter delte ord sammen", () => {
    const blocks = readNewspaperBlocks(alto([
      textBlock('HPOS="100" VPOS="200" WIDTH="540" HEIGHT="60"', [
        [word("Kampen"), word("mot"), word("Sel-", 'SUBS_TYPE="HypPart1" SUBS_CONTENT="Selbak"')],
        [word("bak", 'SUBS_TYPE="HypPart2" SUBS_CONTENT="Selbak"'), word("endte"), word("6—3.")],
      ]),
      textBlock('HPOS="700" VPOS="200" WIDTH="540" HEIGHT="60"', [[word("Veiret"), word("var"), word("godt.")]]),
    ]));

    expect(blocks.map((entry) => entry.text)).toEqual(["Kampen mot Selbak endte 6—3.", "Veiret var godt."]);
    expect(blocks[1]).toMatchObject({ index: 1, x: 700, y: 200 });
  });

  it("reparerer orddeling som OCR-en har lest som stjerne", () => {
    const blocks = readNewspaperBlocks(alto([
      textBlock('HPOS="1" VPOS="1" WIDTH="1" HEIGHT="1"', [[word("seiret"), word("over"), word("Rol*")], [word("lon"), word("med"), word("5—1.")]]),
    ]));
    expect(blocks[0]!.text).toBe("seiret over Rollon med 5—1.");
  });

  it("velger notisen der begge lag er nevnt framfor to treff på motstanderens B-lag", () => {
    const blocks = [
      block(0, "Aalesunds fk. seiret over Rollon med 5—1."),
      ...Array.from({ length: 12 }, (_unused, index) => block(index + 1, "Skibsefterretninger og veirmelding.")),
      block(13, "Pokalkamp i B-klassen: Rollon B seiret, og Rollon B fortsætter."),
    ];
    const window = selectReportWindow(blocks, { opponentNames: ["Rollon"] });
    expect(window.anchors).toEqual([0]);
    expect(window.blocks.map((entry) => entry.index)).toContain(0);
    expect(window.blocks.map((entry) => entry.index)).not.toContain(13);
  });

  it("kjenner igjen motstanderen i sammensetninger, men ikke korte navn som forstavelse", () => {
    const blocks = [block(0, "Selbakspillerne protesterte."), block(1, "Ørnen fløi over byen."), block(2, "Ørn vant kampen.")];
    expect(selectReportWindow(blocks, { opponentNames: ["Selbak"], before: 0, after: 0 }).anchors).toEqual([0]);
    expect(selectReportWindow(blocks, { opponentNames: ["Ørn"], before: 0, after: 0 }).anchors).toEqual([2]);
  });
});

describe("det modellen blir spurt om", () => {
  it("gir kortformen av klubbnavnet, som er den avisa bruker", () => {
    expect(opponentNameForms(["SK Brann", "Sportsklubben Brann", undefined])).toEqual(["SK Brann", "Brann", "Sportsklubben Brann"]);
  });

  it("skiller et strippet søketreff fra et utdrag med tekst", () => {
    expect(isBareHit("...  Hødd  ...")).toBe(true);
    expect(isBareHit("... tapte for Hødd etter en jevn kamp på Kråmyra ...")).toBe(false);
  });

  it("sier ikke fra om resultatet på en måte som røper fasiten for navnene", () => {
    const state = matchState(match, { newspaper: "Sunnmørsposten", issued: "1930-09-01", page: "7" });
    expect(state.kamp).toEqual({ hjemmelag: "Aalesund", bortelag: "Selbak", spilt: "1930-08-31", sluttresultat: "Aalesund 6, Selbak 3" });
    expect(JSON.stringify(state)).not.toMatch(/Skarbøvik|Langva/);
  });

  it("spør om hvert avsnitt i sitt eget spørsmål", () => {
    const blocks = [block(4, "Ålesund åpner omgangen."), block(9, "Reketrålen er neppe noen fare.")];
    const questions = blockQuestions(match, blocks);
    expect(Object.keys(questions)).toEqual(["avsnitt_4", "avsnitt_9"]);
    expect(questions.avsnitt_4!.instructions).toContain("Ålesund åpner omgangen.");
    expect(questions.avsnitt_4!.instructions).not.toContain("Reketrålen");
  });

  it("hopper over overskrifter og tallrekker", () => {
    const blocks = [
      block(0, "Fotball."),
      block(1, "Kr. 1000 på lodd nr. 150 163 645 650 1839 2531 2890 3373 3990 4364 4606 5411 5600 8073 8365 8768 9248"),
      block(2, "Ålesund starter meget godt og dominerer det første kvarter av kampen."),
    ];
    expect(askableBlocks(blocks).map((entry) => entry.index)).toEqual([2]);
  });

  it("stiller fem spørsmål om referatet og tre per navn, ett forhold i hvert", () => {
    const names: NameCandidate[] = [{ name: "Skarbøvik", mentions: 3 }, { name: "Nygård", mentions: 5 }];
    const questions = reportQuestions(match, names);
    expect(Object.keys(questions)).toHaveLength(5 + 3 * names.length);
    expect(questions[scoredKey(0)]!.instructions).toBe("Sier `referat` at Skarbøvik scoret mål for Aalesund i denne kampen?");
    expect(questions[playedKey(1)]!.criteria!.false).toContain("Selbak");
    expect(questions[personKey(1)]!.instructions).toContain("Nygård");
    for (const question of Object.values(questions)) expect(question.type).toBe("noul");
  });

  it("spør om resultatet som mål per lag, ikke som en stilling med rekkefølge", () => {
    const question = reportQuestions(match, [])[ARTICLE_QUESTIONS.annetResultat]!;
    expect(question.instructions).toBe("Sier `referat` at kampen endte med et annet resultat enn at Aalesund scoret 6 mål og Selbak scoret 3 mål?");
    expect(question.criteria!.false).toContain("sier ikke hva kampen endte med");
  });
});

describe("navn som kandidater", () => {
  const text = "Ålesund kommer straks op. Så legger Langva en centring over, og Skarbøvik netter. Litt senere redder Nygård etter skudd av Skarbøvik. "
    + "Etter Melsæthers utspark tar Melsæther ballen. Selbak svarer. Spillet er stadig vekslende, men Han skyter over.";

  it("tar med ord med stor forbokstav midt i en setning", () => {
    const names = nameCandidates(text, ["Aalesund", "Selbak"]);
    expect(names.map((entry) => entry.name)).toEqual(expect.arrayContaining(["Langva", "Skarbøvik", "Nygård", "Melsæther"]));
    expect(names.find((entry) => entry.name === "Skarbøvik")!.mentions).toBe(2);
  });

  it("holder klubbene, setningsstart og småord utenfor", () => {
    const names = nameCandidates(text, ["Aalesund", "Selbak"]).map((entry) => entry.name);
    expect(names).not.toEqual(expect.arrayContaining(["Ålesund", "Selbak", "Spillet", "Litt", "Han"]));
  });

  it("slår genitiven sammen med grunnformen når begge står i teksten", () => {
    const names = nameCandidates(text, ["Aalesund", "Selbak"]);
    expect(names.filter((entry) => /Melsæther/.test(entry.name))).toEqual([{ name: "Melsæther", mentions: 2 }]);
  });

  it("leser fornavn og etternavn som ett navn, og etternavnet alene som samme mann", () => {
    const report = "Aalesund tok ledelsen da Rune Sunde scoret etter et kvarter. Senere var Sunde nær ved å øke, og 80. min.: Stig Kavli 0-2 Spillerbytte: ingen.";
    expect(nameCandidates(report, ["Aalesund", "KFK"])).toEqual([{ name: "Rune Sunde", mentions: 2 }, { name: "Stig Kavli", mentions: 1 }]);
  });

  it("tar med initialen i navnet og korte etternavn", () => {
    const report = "Det ble mål ved John H. Aam, og like etter var Aam frampå igjen.";
    expect(nameCandidates(report, ["Aalesund"])).toEqual([{ name: "John H. Aam", mentions: 2 }]);
  });

  it("tar med navnet etter en plassbetegnelse eller en forbokstav", () => {
    // Punktumet etter «ch.» og «H.» er ikke en setningsslutt. Uten dette ble
    // målscoreren aldri spurt om.
    const report = "Det er 20 sekunder igjen da ch. Hågensen setter ballen i mål. Fire minutter senere økte de ved ih. Rutgerson. Scoringen kom ved i. v. Iversen. Laget: O. Ringdal, H. Ødegård.";
    expect(nameCandidates(report, ["Aalesund"]).map((entry) => entry.name)).toEqual(["Hågensen", "Rutgerson", "Iversen", "Ringdal", "Ødegård"]);
  });

  it("leser fortsatt ikke et ord først i en setning som et navn", () => {
    expect(nameCandidates("Kampen gikk i mål. Deretter ble det stille. Publikum gikk hjem.", ["Aalesund"])).toEqual([]);
  });

  it("lar etternavnet stå alene når to brødre deler det", () => {
    const report = "Først scoret Steinar Nedregård, så la Karsten Nedregård på, og til slutt ble det mål ved Nedregård.";
    expect(nameCandidates(report, ["Aalesund"]).map((entry) => entry.name).sort()).toEqual(["Karsten Nedregård", "Nedregård", "Steinar Nedregård"]);
  });

  it("holder forkortelser og sammensetninger med klubbnavn utenfor", () => {
    const report = "Det var den tidligere Lyn-spilleren som avgjorde for AFK, mens KFK og Glimt-forsvaret så på at Kavli scoret.";
    expect(nameCandidates(report, ["Aalesund"]).map((entry) => entry.name)).toEqual(["Kavli"]);
  });

  it("tar ikke bynavnet med i mannens navn når OCR-en har mistet ringen over Å-en", () => {
    // Fredriksstad Blad 10. juli 1989: «Rune Sunde Alesunds» ble én kandidat.
    const report = "Kampens eneste mål kom ved Rune Sunde. Alesunds forsvar holdt unna resten av kampen, og Sunde Alesunds beste mann.";
    expect(nameCandidates(report, ["Aalesund"]).map((entry) => entry.name)).toEqual(["Rune Sunde"]);
  });

  it("teller navn som kan være samme mann som én", () => {
    expect(fewestPeople(["Bobo Aam", "John H. Aam", "Stig Kavli"])).toBe(2);
    expect(fewestPeople(["Hollevik", "Jørgen", "Langva"])).toBe(3);
    expect(fewestPeople(["Jørgen Hollevik", "Hollevik", "Jørgen"])).toBe(1);
    expect(fewestPeople([])).toBe(0);
  });

  const registry: RegistryPerson[] = [
    { id: "olav-skarbovik", name: "Olav Skarbøvik", names: [], playerFrom: 1929, playerTo: 1938 },
    { id: "reidar-skarbovik", name: "Reidar Skarbøvik", names: [], playerFrom: 1933, playerTo: 1950 },
    { id: "karl-ingebrigtsen", name: "Karl Ingebrigtsen", names: ["Klakken"], playerFrom: 1928 },
    { id: "irma-ingebrigtsen", name: "Irma Ingebrigtsen", names: [] },
  ];

  it("foreslår begge brødrene og velger ingen av dem", () => {
    expect(suggestPeople("Skarbøvik", 1933, registry)).toEqual([
      { personId: "olav-skarbovik", name: "Olav Skarbøvik", reason: "aktiv_spiller_i_perioden" },
      { personId: "reidar-skarbovik", name: "Reidar Skarbøvik", reason: "aktiv_spiller_i_perioden" },
    ]);
    expect(suggestPeople("Skarbøvik", 1930, registry).map((entry) => entry.reason)).toEqual(["aktiv_spiller_i_perioden", "navnelikhet"]);
  });

  it("finner personen bak et kallenavn og skiller aktiv spiller fra navnebror", () => {
    expect(suggestPeople("Klakken", 1933, registry)).toEqual([
      { personId: "karl-ingebrigtsen", name: "Karl Ingebrigtsen", reason: "aktiv_spiller_i_perioden" },
    ]);
    expect(suggestPeople("Ingebrigtsen", 1933, registry).map((entry) => `${entry.personId}:${entry.reason}`)).toEqual([
      "karl-ingebrigtsen:aktiv_spiller_i_perioden",
      "irma-ingebrigtsen:navnelikhet",
    ]);
  });
});

describe("navn med fornavn mot personregisteret", () => {
  const registry: RegistryPerson[] = [
    { id: "olav-skarbovik", name: "Olav Skarbøvik", names: [], playerFrom: 1929, playerTo: 1938 },
    { id: "reidar-skarbovik", name: "Reidar Skarbøvik", names: [], playerFrom: 1933, playerTo: 1952 },
    { id: "john-harald-aam", name: "John Harald Aam", names: [], playerFrom: 1980, playerTo: 1984 },
  ];

  it("foreslår bare broren avisa navngir når fornavnet står på trykk", () => {
    expect(suggestPeople("Reidar Skarbøvik", 1951, registry).map((entry) => entry.personId)).toEqual(["reidar-skarbovik"]);
  });

  it("finner personen selv om avisa bruker initial for mellomnavnet", () => {
    expect(suggestPeople("John H. Aam", 1982, registry).map((entry) => entry.personId)).toEqual(["john-harald-aam"]);
  });

  it("foreslår ingen når fornavnet ikke stemmer", () => {
    expect(suggestPeople("Bobo Aam", 1982, registry)).toEqual([]);
  });
});

describe("faktaboksen lest av kode", () => {
  const away = { isHome: false, aafkGoals: 2, opponentGoals: 0 };

  it("leser navnet foran stillingen, med minutt, pause, tilskuere og dommer", () => {
    const box = readFactBox("Kampfakta: KFK-Aalesund 0-2 (0-1 ) 800 tilskuere 15. min.: John H. Aam 0-1 80. min.: Stig Kavli 0-2 Spillerbytte: Bjørn Hatlø 60 min. for Tore Kristoffersen. Dommer: Leif Henriksen, Hamar, god.")!;
    expect(box).toMatchObject({ fullTime: [0, 2], halfTime: [0, 1], attendance: 800, referee: "Leif Henriksen", complete: true });
    expect(box.goals).toEqual([
      { score: [0, 1], side: "second", scorer: "John H. Aam", minute: 15 },
      { score: [0, 2], side: "second", scorer: "Stig Kavli", minute: 80 },
    ]);
  });

  it("leser navnet etter stillingen, med minuttet i parentes", () => {
    const box = readFactBox("Aalesund-CFK 0-4 (0-2) Kråmyra stadion 300 tilskuere Mål: 0-1 Øyvind Leonhardsen (18), 0-2 Leonhardsen (35), 0-3 Ola Lyngvær (68), 0-4 Leonhardsen (84). Dommer: Carl Petter Carlsen, Herd.")!;
    expect(box.goals.map((goal) => `${goal.scorer} ${goal.minute}`)).toEqual(["Øyvind Leonhardsen 18", "Leonhardsen 35", "Ola Lyngvær 68", "Leonhardsen 84"]);
    expect(box).toMatchObject({ attendance: 300, referee: "Carl Petter Carlsen", complete: true });
  });

  it("tar ikke ledeteksten etter siste mål med i navnet", () => {
    const box = readFactBox("Moss FK - Aalesund FK 2-0(1-0) Melløs Stadion 2060 tilskuere Scoringer: 14. min : 1-0 Ole Johnny Henriksen 68. min: 2-0 Einar Aas Banens beste: Ole Johnny Henriksen")!;
    expect(box.goals.map((goal) => goal.scorer)).toEqual(["Ole Johnny Henriksen", "Einar Aas"]);
    expect(box.attendance).toBe(2060);
  });

  it("sier at målrekka har hull når en stilling mangler", () => {
    const box = readFactBox("KFK-Aalesund 1-2 (0-1) 500 tilskuere 0-1 Rune Sunde (12), 1-2 Stig Kavli (80).")!;
    expect(box.complete).toBe(false);
    expect(box.goals).toHaveLength(1);
  });

  it("leser minuttet når det står mellom stillingen og navnet", () => {
    const box = readFactBox("SURNADAL - AALESUND 1-1 (0-0) Syltøran: 500 betalende tilskuere. Scoringer: 1-0 (48) Kai Birger Myrold, 1-1 (75) Steinar Sæter (straffe). Dommer: Frode Kvam, Strindheim.")!;
    expect(box.complete).toBe(true);
    expect(box.goals).toEqual([
      { score: [1, 0], side: "first", scorer: "Kai Birger Myrold", minute: 48 },
      { score: [1, 1], side: "second", scorer: "Steinar Sæter", minute: 75 },
    ]);
  });

  it("leser ikke to tilfeldige tallpar som resultat og pause", () => {
    expect(readFactBox("Laget vant 2-1 (3-0 i forrige kamp) og er nå på topp.")).toBeUndefined();
    expect(readFactBox("Et referat uten tall i det hele tatt.")).toBeUndefined();
  });

  it("finner Aalesunds mål av tallene, ikke av rekkefølgen lagene står i", () => {
    const box = readFactBox("KFK-Aalesund 0-2 (0-1) 800 tilskuere 15. min.: John H. Aam 0-1 80. min.: Stig Kavli 0-2 Dommer: Leif Henriksen.")!;
    const facts = factBoxAgainstMatch(box, away);
    expect(facts).toMatchObject({ agreesWithArchive: true, complete: true, aafkScorers: ["John H. Aam", "Stig Kavli"], opponentGoals: [], halfTime: { aafk: 1, opponent: 0 } });
    // Samme boks der avisa har satt bortelaget først.
    expect(factBoxAgainstMatch(readFactBox("Aalesund-KFK 2-0 (1-0) 15. min.: John H. Aam 1-0 80. min.: Stig Kavli 2-0")!, away).aafkScorers).toEqual(["John H. Aam", "Stig Kavli"]);
  });

  it("fordeler ingen mål når boksen og arkivet er uenige om resultatet", () => {
    const box = readFactBox("CFK-Aalesund 2-4 (1-1) 0-1 Nedregård (15), 1-1 Wiik (20)")!;
    expect(factBoxAgainstMatch(box, { isHome: false, aafkGoals: 1, opponentGoals: 0 })).toMatchObject({ agreesWithArchive: false, complete: false, aafkScorers: [] });
  });

  it("skiller det som er nytt fra det som bekrefter og det som avviker", () => {
    const facts = factBoxAgainstMatch(readFactBox("KFK-Aalesund 0-2 (0-1) 800 tilskuere 15. min.: John H. Aam 0-1 80. min.: Stig Kavli 0-2 Dommer: Leif Henriksen.")!, away);
    expect(compareFacts(facts, { halfTime: { aafk: 1, opponent: 0 }, attendance: 750, referee: "Henriksen" })).toEqual([
      { field: "halfTime", outcome: "confirms", printed: "1–0", archive: "1–0" },
      { field: "attendance", outcome: "differs", printed: "800", archive: "750" },
      { field: "referee", outcome: "confirms", printed: "Leif Henriksen", archive: "Henriksen" },
    ]);
    expect(compareFacts(facts, {}).map((row) => row.outcome)).toEqual(["new", "new", "new"]);
  });
});

describe("motstanderens avis", () => {
  const issue = (issued: string): OpenIssue => ({ id: `id-${issued}`, urn: `urn-${issued}`, issued });

  it("leter i fire dager etter kampen, ikke på kampdagen", () => {
    const url = new URL(buildIssueSearchUrl("Tidens krav", "1982-05-31"));
    expect(url.searchParams.getAll("filter")).toEqual(["mediatype:aviser", "api_title:Tidens krav", "date:[19820601 TO 19820604]"]);
  });

  it("tar bare med utgaver alle kan lese, eldste først", () => {
    const item = (issued: string, viewability: string) => ({ id: issued, accessInfo: { viewability }, metadata: { identifiers: { urn: `urn-${issued}` }, originInfo: { issued } } });
    expect(openIssues([item("19820602", "ALL"), item("19820601", "NONE"), item("19820531", "ALL")]).map((entry) => entry.issued)).toEqual(["1982-05-31", "1982-06-02"]);
  });

  it("leser referatet dagen etter før oppfølgingen med flere treff dagen etter der", () => {
    const hits = (entry: OpenIssue, pageNumber: string, count: number) => Array.from({ length: count }, () => ({ issue: entry, pageNumber }));
    const ranked = rankPages([...hits(issue("1982-06-02"), "6", 11), ...hits(issue("1982-06-01"), "7", 9), ...hits(issue("1982-06-01"), "1", 2), ...hits(issue("1982-06-01"), "8", 4)]);
    expect(ranked.map((page) => `${page.issue.issued} s. ${page.page}`)).toEqual(["1982-06-01 s. 7", "1982-06-01 s. 8", "1982-06-02 s. 6", "1982-06-01 s. 1"]);
  });

  it("kjenner avisa igjen uansett store og små bokstaver, og har en kontrollert kamp for hver", () => {
    expect(findOpponentNewspaper("TIDENS KRAV")?.town).toBe("Kristiansund");
    expect(findOpponentNewspaper("Sunnmørsposten")).toBeUndefined();
    for (const newspaper of OPPONENT_NEWSPAPERS) expect(newspaper.verifiedOn).toMatch(/^\d{4}-\d{2}-\d{2}-/);
  });
});

describe("avsnittene som går videre", () => {
  const blocks = [block(10, "a"), block(11, "b"), block(12, "c"), block(30, "d"), block(31, "e")];

  it("tar med et uavklart avsnitt ved siden av et sikkert, og dropper et uavklart som står alene", () => {
    const nouls = new Map([
      [blockKey(blocks[0]!), 0.95],
      [blockKey(blocks[1]!), 0.5],
      [blockKey(blocks[2]!), 0.1],
      [blockKey(blocks[3]!), 0.5],
      [blockKey(blocks[4]!), 0.2],
    ]);
    expect(relevantBlocks(blocks, nouls).map((entry) => entry.index)).toEqual([10, 11]);
  });
});

describe("beslutningen i kode", () => {
  const names: NameCandidate[] = [
    { name: "Skarbøvik", mentions: 3 },
    { name: "Langva", mentions: 2 },
    { name: "Nygård", mentions: 5 },
    { name: "Rollon", mentions: 1 },
  ];

  function answers(overrides: Record<string, number> = {}): Map<string, number> {
    return new Map(Object.entries({
      [ARTICLE_QUESTIONS.erReferat]: 0.98,
      [ARTICLE_QUESTIONS.navngirMaalscorer]: 0.95,
      [ARTICLE_QUESTIONS.harLagoppstilling]: 0.05,
      [ARTICLE_QUESTIONS.navnErSkadet]: 0.2,
      [ARTICLE_QUESTIONS.annetResultat]: 0.04,
      [personKey(0)]: 0.97, [scoredKey(0)]: 0.96, [playedKey(0)]: 0.9,
      [personKey(1)]: 0.97, [scoredKey(1)]: 0.95, [playedKey(1)]: 0.91,
      [personKey(2)]: 0.97, [scoredKey(2)]: 0.03, [playedKey(2)]: 0.04,
      [personKey(3)]: 0.05, [scoredKey(3)]: 0.6, [playedKey(3)]: 0.5,
      ...overrides,
    }));
  }
  const noSuggestions = () => [];

  it("gir kandidater når referatet er sikkert og tallene går opp", () => {
    const decision = decideReport(match, names, answers(), noSuggestions);
    expect(decision.status).toBe("candidates");
    expect(decision.goalscorers.map((entry) => entry.name)).toEqual(["Skarbøvik", "Langva"]);
    // To navngitte målscorere og seks mål er ikke en feil: én kan ha scoret flere.
    expect(decision.flags).toEqual(["fewer_scorers_than_goals"]);
  });

  it("leser aldri et ord som ikke er et menneske, selv om scoringssvaret er uavklart", () => {
    const decision = decideReport(match, names, answers(), noSuggestions);
    expect([...decision.goalscorers, ...decision.unsettled, ...decision.players].map((entry) => entry.name)).not.toContain("Rollon");
  });

  it("leser ingen navn når teksten ikke er et referat", () => {
    const decision = decideReport(match, names, answers({ [ARTICLE_QUESTIONS.erReferat]: 0.1 }), noSuggestions);
    expect(decision).toMatchObject({ status: "not_a_report", goalscorers: [], unsettled: [] });
  });

  it("sender et uavklart navn til kontroll i stedet for å gjette", () => {
    const decision = decideReport(match, names, answers({ [scoredKey(1)]: 0.45 }), noSuggestions);
    expect(decision.status).toBe("needs_review");
    expect(decision.flags).toContain("unsettled_scorer");
    expect(decision.unsettled.map((entry) => entry.name)).toEqual(["Langva"]);
  });

  it("stopper når flere scoret enn laget hadde mål", () => {
    const decision = decideReport({ ...match, aafkGoals: 1 }, names, answers(), noSuggestions);
    expect(decision.status).toBe("needs_review");
    expect(decision.flags).toContain("more_scorers_than_goals");
  });

  it("stopper når avisa navngir en målscorer i en kamp arkivet fører uten Aalesund-mål", () => {
    const decision = decideReport({ ...match, aafkGoals: 0 }, names, answers(), noSuggestions);
    expect(decision.status).toBe("needs_review");
    expect(decision.flags).toContain("scorer_in_scoreless_match");
  });

  it("sier fra når referatet finnes, men ikke navngir noen", () => {
    const decision = decideReport(match, names, answers({ [scoredKey(0)]: 0.05, [scoredKey(1)]: 0.04 }), noSuggestions);
    expect(decision.status).toBe("no_scorers_named");
    expect(decision.players.map((entry) => entry.name)).toEqual(["Skarbøvik", "Langva"]);
  });

  it("stopper når avisa sier et annet resultat enn arkivet", () => {
    const decision = decideReport(match, names, answers({ [ARTICLE_QUESTIONS.annetResultat]: 0.94 }), noSuggestions);
    expect(decision.status).toBe("needs_review");
    expect(decision.flags).toContain("result_conflict");
  });

  it("sier fra om et uavklart resultat uten å stoppe kandidatene", () => {
    const decision = decideReport(match, names, answers({ [ARTICLE_QUESTIONS.annetResultat]: 0.5 }), noSuggestions);
    expect(decision.status).toBe("candidates");
    expect(decision.flags).toContain("unsettled_result");
  });

  it("teller to navn på samme mann som én målscorer", () => {
    const doubled: NameCandidate[] = [{ name: "Bobo Aam", mentions: 2 }, { name: "John H. Aam", mentions: 1 }];
    const nouls = answers({ [scoredKey(1)]: 0.96 });
    expect(decideReport({ ...match, aafkGoals: 1 }, doubled, nouls, noSuggestions).flags).not.toContain("more_scorers_than_goals");
  });

  it("merker kampen som bekreftet når faktaboksen og modellen gir samme målscorere", () => {
    const facts = { complete: true, agreesWithArchive: true, aafkScorers: ["Olav Skarbøvik", "Langva"] };
    const decision = decideReport(match, names, answers(), noSuggestions, facts);
    expect(decision.status).toBe("candidates");
    expect(decision.flags).toContain("factbox_confirms");
  });

  it("stopper når faktaboksen har en målscorer modellen ikke fant", () => {
    const facts = { complete: true, agreesWithArchive: true, aafkScorers: ["Skarbøvik", "Langva", "Hanne"] };
    const decision = decideReport(match, names, answers(), noSuggestions, facts);
    expect(decision.status).toBe("needs_review");
    expect(decision.flags).toContain("factbox_disagrees");
  });

  it("bruker ikke en faktaboks med hull som fasit", () => {
    const facts = { complete: false, agreesWithArchive: true, aafkScorers: ["Hanne"] };
    expect(decideReport(match, names, answers(), noSuggestions, facts).flags).toEqual(["fewer_scorers_than_goals"]);
  });

  it("stopper når faktaboksen har et annet resultat enn arkivet", () => {
    const facts = { complete: false, agreesWithArchive: false, aafkScorers: [] };
    expect(decideReport(match, names, answers(), noSuggestions, facts).flags).toContain("result_conflict");
  });

  it("feiler høyt når et svar mangler, i stedet for å lese det som nei", () => {
    const incomplete = answers();
    incomplete.delete(scoredKey(0));
    expect(() => decideReport(match, names, incomplete, noSuggestions)).toThrow(/scoret_0/);
  });
});

describe("sammenligning med fasit", () => {
  it("regner to former for samme spiller som ett funn, og en fremmed som for mye", () => {
    const names: NameCandidate[] = [{ name: "Hollevik", mentions: 4 }, { name: "Jørgen", mentions: 3 }, { name: "Gåseide", mentions: 1 }];
    const nouls = new Map(Object.entries({
      [ARTICLE_QUESTIONS.erReferat]: 0.98, [ARTICLE_QUESTIONS.navngirMaalscorer]: 0.9,
      [ARTICLE_QUESTIONS.harLagoppstilling]: 0.1, [ARTICLE_QUESTIONS.navnErSkadet]: 0.1, [ARTICLE_QUESTIONS.annetResultat]: 0.1,
      [personKey(0)]: 0.9, [scoredKey(0)]: 0.9, [playedKey(0)]: 0.9,
      [personKey(1)]: 0.9, [scoredKey(1)]: 0.9, [playedKey(1)]: 0.9,
      [personKey(2)]: 0.9, [scoredKey(2)]: 0.9, [playedKey(2)]: 0.9,
    }));
    const decision = decideReport({ ...match, aafkGoals: 4 }, names, nouls, () => []);
    const comparison = compareWithLabel({ matchId: match.matchId, aafkScorers: ["Hollevik|Jørgen", "Johannessen"] }, decision);
    expect(comparison.missed).toEqual(["Johannessen"]);
    expect(comparison.extra).toEqual(["Gåseide"]);
  });

  // Fasiten fra faksimile har fulle navn og resultatet på trykk. Avgjørelsen
  // bygges for hånd her: det er sammenligningen som prøves, ikke beslutningen.
  const decided = (scorers: string[], overrides: Partial<ReportDecision> = {}): ReportDecision => ({
    status: "candidates",
    flags: [],
    article: { isReport: 0.98, namesScorer: 0.9, hasLineup: 0.1, namesDamaged: 0.1, otherResult: 0.1 },
    goalscorers: scorers.map((name) => ({ name, mentions: 1, person: 0.9, scored: 0.9, played: 0.9, suggestions: [] })),
    unsettled: [],
    players: [],
    dismissed: [],
    ...overrides,
  });

  it("godtar etternavnet alene for et fullt navn, men ikke fornavnet", () => {
    const label = { matchId: match.matchId, aafkScorers: ["Kjell Iversen", "Kjell Lutentun"] };
    const comparison = compareWithLabel(label, decided(["Iversen", "Kjell"]));
    expect(comparison.missed).toEqual(["Kjell Lutentun"]);
    expect(comparison.extra).toEqual(["Kjell"]);
  });

  it("regner OCR-ens feillesing som rett mann, og sier at stavemåten er feil", () => {
    const label = { matchId: match.matchId, aafkScorers: ["Nedregård|~Neergård", "Terje Refsnes|~Terje Refenes"] };
    const comparison = compareWithLabel(label, decided(["Neergård", "Terje Refsnes"]));
    expect(comparison.missed).toEqual([]);
    expect(comparison.extra).toEqual([]);
    expect(comparison.misspelled).toEqual(["Neergård"]);
  });

  it("måler om siden ble tatt for et referat, bare når fasiten sier noe om det", () => {
    const tips = { matchId: match.matchId, report: false, aafkScorers: [] };
    expect(compareWithLabel(tips, decided([])).report).toEqual({ expected: false, found: true });
    expect(compareWithLabel({ matchId: match.matchId, aafkScorers: [] }, decided([])).report).toBeUndefined();
  });

  it("måler om et annet resultat enn arkivets ble fanget", () => {
    const archive = { aafkGoals: 0, opponentGoals: 2 };
    const label = { matchId: match.matchId, result: [2, 0] as [number, number], aafkScorers: [] };
    expect(compareWithLabel(label, decided([]), archive).resultConflict).toEqual({ expected: true, flagged: false });
    expect(compareWithLabel(label, decided([], { flags: ["result_conflict"] }), archive).resultConflict).toEqual({ expected: true, flagged: true });
    expect(compareWithLabel({ ...label, result: [0, 2] }, decided([]), archive).resultConflict).toEqual({ expected: false, flagged: false });
    // Uten arkivets resultat er det ingenting å måle mot.
    expect(compareWithLabel(label, decided([])).resultConflict).toBeUndefined();
  });

  it("måler også en side piloten ikke fant noe avsnitt på", () => {
    const label = { matchId: match.matchId, report: true, result: [0, 0] as [number, number], aafkScorers: ["Flem"] };
    expect(compareWithLabel(label, undefined, { aafkGoals: 2, opponentGoals: 0 })).toEqual({
      matchId: match.matchId,
      expected: ["Flem"],
      found: [],
      missed: ["Flem"],
      extra: [],
      report: { expected: true, found: false },
      resultConflict: { expected: true, flagged: false },
    });
  });
});

describe("Jev-klienten med egne spørsmål", () => {
  it("sender state og kriterier uendret og returnerer råsvaret", async () => {
    const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const request = JSON.parse(String(init?.body)) as { state: { referat: string }; questions: Record<string, { criteria?: { true: string } }> };
      expect(request.state.referat).toBe("tekst");
      expect(request.questions.erReferat?.criteria?.true).toContain("resultatet");
      return new Response(JSON.stringify({ model: "jev-test", answers: { erReferat: { type: "noul", noul: 0.9 } }, usage: { input_tokens: 10, output_tokens: 1 } }), { status: 200 });
    });
    const client = new JevClient({ apiKey: "test-key", fetchImpl, attempts: 1 });
    const response = await client.ask({ referat: "tekst" }, { erReferat: reportQuestions(match, [])[ARTICLE_QUESTIONS.erReferat]! });
    expect(response.model).toBe("jev-test");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("kaster ved feil i stedet for å levere et svar", async () => {
    const fetchImpl = vi.fn(async () => new Response("nei", { status: 401, statusText: "Unauthorized" }));
    const client = new JevClient({ apiKey: "test-key", fetchImpl, attempts: 1 });
    await expect(client.ask({}, {})).rejects.toThrow(/401/);
  });
});
