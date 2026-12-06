import { describe, expect, it, vi } from "vitest";
import { readNewspaperBlocks, selectReportWindow, type NewspaperBlock } from "../src/adapters/nb-newspaper-blocks.js";
import {
  ARTICLE_QUESTIONS,
  askableBlocks,
  blockKey,
  blockQuestions,
  compareWithLabel,
  decideReport,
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

  it("stiller fire spørsmål om referatet og tre per navn, ett forhold i hvert", () => {
    const names: NameCandidate[] = [{ name: "Skarbøvik", mentions: 3 }, { name: "Nygård", mentions: 5 }];
    const questions = reportQuestions(match, names);
    expect(Object.keys(questions)).toHaveLength(4 + 3 * names.length);
    expect(questions[scoredKey(0)]!.instructions).toBe("Sier `referat` at Skarbøvik scoret mål for Aalesund i denne kampen?");
    expect(questions[playedKey(1)]!.criteria!.false).toContain("Selbak");
    expect(questions[personKey(1)]!.instructions).toContain("Nygård");
    for (const question of Object.values(questions)) expect(question.type).toBe("noul");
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
      [ARTICLE_QUESTIONS.harLagoppstilling]: 0.1, [ARTICLE_QUESTIONS.navnErSkadet]: 0.1,
      [personKey(0)]: 0.9, [scoredKey(0)]: 0.9, [playedKey(0)]: 0.9,
      [personKey(1)]: 0.9, [scoredKey(1)]: 0.9, [playedKey(1)]: 0.9,
      [personKey(2)]: 0.9, [scoredKey(2)]: 0.9, [playedKey(2)]: 0.9,
    }));
    const decision = decideReport({ ...match, aafkGoals: 4 }, names, nouls, () => []);
    const comparison = compareWithLabel({ matchId: match.matchId, aafkScorers: ["Hollevik|Jørgen", "Johannessen"] }, decision);
    expect(comparison.missed).toEqual(["Johannessen"]);
    expect(comparison.extra).toEqual(["Gåseide"]);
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
