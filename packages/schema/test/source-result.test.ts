import { describe, expect, it } from "vitest";
import { match } from "../src/match.js";
import { findPossibleCanonicalMatchLinks, findPossibleDuplicateSourceResults, flattenSourceResults, flattenWithdrawnSourceResults, sourceResultCollection } from "../src/source-result.js";

describe("kildedokumenterte resultater", () => {
  it("bevarer AaFK-perspektiv og lager stabile ID-er", () => {
    const collection = sourceResultCollection.parse({
      sourceId: "jubileumsbok",
      scorePerspective: "aafk",
      seasons: [{ year: 1915, page: 83, results: [
        { claimId: "srcclaim-1915001a1a1a00000000000000000000", no: 1, opponent: "Rollon", score: [2, 2] },
        { claimId: "srcclaim-1915002b2b2b00000000000000000000", no: 2, opponent: null, score: null, status: "walkover", competitionId: "nm", round: 1 },
      ] }],
    });
    expect(flattenSourceResults(collection)).toMatchObject([
      { id: "1915-001", claimId: "srcclaim-1915001a1a1a00000000000000000000", aafkGoals: 2, opponentGoals: 2, page: 83 },
      { id: "1915-002", claimId: "srcclaim-1915002b2b2b00000000000000000000", status: "walkover", competitionId: "nm", round: 1 },
    ]);
  });

  it("avviser hull i nummereringen og spilte kamper uten score", () => {
    const parsed = sourceResultCollection.safeParse({
      sourceId: "jubileumsbok", scorePerspective: "aafk",
      seasons: [{ year: 1915, page: 83, results: [{ claimId: "srcclaim-1915002b2b2b00000000000000000000", no: 2, opponent: "Rollon", score: null }] }],
    });
    expect(parsed.success).toBe(false);
  });

  describe("rettede påstander", () => {
    const row = (score: [number, number], previousScore: [number, number]) => ({
      sourceId: "medlemsblad", scorePerspective: "aafk",
      seasons: [{ year: 1959, page: 60, results: [{
        claimId: `srcclaim-${"1".padStart(32, "0")}`, no: 1, opponent: "Rollon", score,
        corrections: [{ correctedAt: "2026-12-07", previousScore, reason: "Raden var ført med feil resultat." }],
      }] }],
    });

    it("bevarer det raden sa før rettingen", () => {
      // Medlemsbladet 1959: Rollon var ført 1–0, lista har 2–2.
      const [result] = flattenSourceResults(sourceResultCollection.parse(row([2, 2], [1, 0])));
      expect(result).toMatchObject({ aafkGoals: 2, opponentGoals: 2 });
      expect(result!.corrections).toEqual([{ correctedAt: "2026-12-07", aafkGoals: 1, opponentGoals: 0, reason: "Raden var ført med feil resultat." }]);
    });

    it("avviser en retting som ikke endret resultatet", () => {
      const parsed = sourceResultCollection.safeParse(row([2, 2], [2, 2]));
      expect(parsed.success).toBe(false);
      expect(JSON.stringify(parsed.error?.issues)).toContain("samme resultat som påstanden har nå");
    });
  });

  describe("trukne påstander", () => {
    const claim = (no: number) => `srcclaim-${String(no).padStart(32, "0")}`;
    const result = (no: number) => ({ claimId: claim(no), no, opponent: "Hødd", score: [1, 0] });
    const gone = (no: number) => ({ claimId: claim(no), no, opponent: "Træff", score: [1, 0], page: 69, withdrawnAt: "2026-12-07", reason: "Står ikke i bladet." });
    const collection = (results: unknown[], withdrawn?: unknown[]) => ({
      sourceId: "medlemsblad", scorePerspective: "aafk",
      seasons: [{ year: 1960, page: 60, results, ...(withdrawn ? { withdrawn } : {}) }],
    });

    it("lar resultatene hoppe over numre som er trukket, og teller dem ikke som resultater", () => {
      // Medlemsbladet 1960: nr. 2 og 3 sto ikke i bladet. Nr. 4 er ført inn etterpå.
      const parsed = sourceResultCollection.parse(collection([result(1), result(4)], [gone(2), gone(3)]));
      expect(flattenSourceResults(parsed).map((entry) => entry.id)).toEqual(["1960-001", "1960-004"]);
      expect(flattenWithdrawnSourceResults(parsed)).toMatchObject([
        { id: "1960-002", claimId: claim(2), opponent: "Træff", aafkGoals: 1, opponentGoals: 0, page: 69 },
        { id: "1960-003", claimId: claim(3) },
      ]);
    });

    it("avviser at et trukket nummer brukes igjen", () => {
      const parsed = sourceResultCollection.safeParse(collection([result(1), { ...result(2), claimId: claim(9) }, result(3)], [gone(2)]));
      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues.map((issue) => issue.message)).toContain("nummer 2 er trukket og kan ikke brukes igjen");
    });

    it("avviser et trukket nummer utenfor rekka, trukket to ganger eller med en ID som er i bruk", () => {
      expect(sourceResultCollection.safeParse(collection([result(1)], [gone(5)])).success).toBe(false);
      expect(sourceResultCollection.safeParse(collection([result(1), result(3)], [gone(2), { ...gone(2), claimId: claim(8) }])).success).toBe(false);
      expect(sourceResultCollection.safeParse(collection([result(1), result(3)], [{ ...gone(2), claimId: claim(1) }])).success).toBe(false);
    });

    it("tar imot en trukket påstand sist i rekka", () => {
      expect(sourceResultCollection.safeParse(collection([result(1)], [gone(2)])).success).toBe(true);
    });
  });

  it("aksepterer og flater ut valgfri resultGroupId", () => {
    const collection = sourceResultCollection.parse({
      sourceId: "nff-arbok-1920",
      scorePerspective: "aafk",
      seasons: [
        {
          year: 1920,
          page: 79,
          results: [
            {
              claimId: "srcclaim-1920001c1c1c00000000000000000000",
              no: 1,
              opponent: "Rollon",
              score: [4, 1],
              competitionId: "nm",
              resultGroupId: "nm-1920-rollon-kvalifisering",
            },
          ],
        },
      ],
    });
    const flattened = flattenSourceResults(collection);
    expect(flattened[0]?.resultGroupId).toBe("nm-1920-rollon-kvalifisering");
  });

  it("rapporterer mulige duplikater på sesong, motstanderklubb og score", () => {
    const sourceA = sourceResultCollection.parse({
      sourceId: "kilde-a",
      scorePerspective: "aafk",
      seasons: [
        {
          year: 1918,
          page: 100,
          results: [
            { claimId: "srcclaim-1918001a1a1a00000000000000000000", no: 1, opponent: "Kristiansund", opponentClubId: "kfk", score: [4, 3], competitionId: "nm", round: 1 },
          ],
        },
      ],
    });
    const sourceB = sourceResultCollection.parse({
      sourceId: "kilde-b",
      scorePerspective: "aafk",
      seasons: [
        {
          year: 1918,
          page: 83,
          results: [
            { claimId: "srcclaim-1918001b1b1b00000000000000000000", no: 1, opponent: "K. F. K.", opponentClubId: "kfk", score: [4, 3], competitionId: "nm" },
          ],
        },
      ],
    });

    const duplicates = findPossibleDuplicateSourceResults([sourceA, sourceB]);
    expect(duplicates).toHaveLength(1);
    expect(duplicates[0]?.season).toBe(1918);
    expect(duplicates[0]?.opponentClubId).toBe("kfk");
    expect(duplicates[0]?.scoreText).toBe("4–3");

    // Ignorerer når de allerede har samme resultGroupId
    const sourceBWithGroup = sourceResultCollection.parse({
      sourceId: "kilde-b",
      scorePerspective: "aafk",
      seasons: [
        {
          year: 1918,
          page: 83,
          results: [
            {
              claimId: "srcclaim-1918001b1b1b00000000000000000000",
              no: 1,
              opponent: "K. F. K.",
              opponentClubId: "kfk",
              score: [4, 3],
              competitionId: "nm",
              resultGroupId: "1918-kfk-nm",
            },
          ],
        },
      ],
    });
    const sourceAWithGroup = sourceResultCollection.parse({
      sourceId: "kilde-a",
      scorePerspective: "aafk",
      seasons: [
        {
          year: 1918,
          page: 100,
          results: [
            {
              claimId: "srcclaim-1918001a1a1a00000000000000000000",
              no: 1,
              opponent: "Kristiansund",
              opponentClubId: "kfk",
              score: [4, 3],
              competitionId: "nm",
              round: 1,
              resultGroupId: "1918-kfk-nm",
            },
          ],
        },
      ],
    });
    expect(findPossibleDuplicateSourceResults([sourceAWithGroup, sourceBWithGroup])).toHaveLength(0);
  });

  it("finner duplikatkandidater på tvers av ulike skrivemåter når opponentClubId er lik", () => {
    const sourceA = sourceResultCollection.parse({
      sourceId: "kilde-a",
      scorePerspective: "aafk",
      seasons: [
        {
          year: 1919,
          page: 83,
          results: [
            { claimId: "srcclaim-1919001a1a1a00000000000000000000", no: 1, opponent: "Brått", opponentClubId: "braatt", score: [4, 1] },
          ],
        },
      ],
    });
    const sourceB = sourceResultCollection.parse({
      sourceId: "kilde-b",
      scorePerspective: "aafk",
      seasons: [
        {
          year: 1919,
          page: 100,
          results: [
            { claimId: "srcclaim-1919001b1b1b00000000000000000000", no: 1, opponent: "Braatt", opponentClubId: "braatt", score: [4, 1] },
          ],
        },
      ],
    });

    const duplicates = findPossibleDuplicateSourceResults([sourceA, sourceB]);
    expect(duplicates).toHaveLength(1);
    expect(duplicates[0]?.first.opponent).toBe("Brått");
    expect(duplicates[0]?.second.opponent).toBe("Braatt");
    expect(duplicates[0]?.opponentClubId).toBe("braatt");
  });

  it("finner mulige koblinger til kanoniske kamper", () => {
    const source = sourceResultCollection.parse({
      sourceId: "kilde-a",
      scorePerspective: "aafk",
      seasons: [
        {
          year: 1917,
          page: 83,
          results: [
            { claimId: "srcclaim-1917001a1a1a00000000000000000000", no: 1, opponent: "Brann", opponentClubId: "sk-brann", score: [0, 14], competitionId: "nm", matchId: null },
            { claimId: "srcclaim-1917002b2b2b00000000000000000000", no: 2, opponent: "Rollon", opponentClubId: "rollon", score: [1, 0], matchId: "1917-08-12-aalesunds-fk-rollon" },
          ],
        },
      ],
    });

    const matches = [
      {
        id: "1917-08-26-aalesunds-fk-sk-brann",
        file: "1917-08-26-aalesunds-fk-sk-brann.yaml",
        date: "1917-08-26",
        status: "played",
        competition: {
          id: "nm",
          season: 1917,
          round: 2,
        },
        home: { clubId: "aalesunds-fk", score: 0 },
        away: { clubId: "sk-brann", score: 14 },
      },
    ].map(({ file, ...input }) => ({ ...match.parse(input), file }));

    const links = findPossibleCanonicalMatchLinks([source], matches);
    expect(links).toHaveLength(1);
    expect(links[0]?.candidateMatch.id).toBe("1917-08-26-aalesunds-fk-sk-brann");
    expect(links[0]?.sourceResult.id).toBe("1917-001");
  });

  it("bruker sluttresultatet fra AaFKs side og holder walkover adskilt", () => {
    const source = sourceResultCollection.parse({
      sourceId: "kilde-b",
      scorePerspective: "aafk",
      seasons: [{
        year: 1930,
        page: 85,
        results: [
          { claimId: "srcclaim-19300000000000000000000000000001", no: 1, opponent: "KFK", opponentClubId: "kfk", score: [2, 1], extraTime: true },
          { claimId: "srcclaim-19300000000000000000000000000002", no: 2, opponent: "KFK", opponentClubId: "kfk", score: null, status: "walkover" },
        ],
      }],
    });
    const matches = [
      { id: "1930-07-27-kfk-aalesunds-fk", date: "1930-07-27", status: "played", extraTime: { home: 0, away: 1 } },
      { id: "1930-08-10-kfk-aalesunds-fk", date: "1930-08-10", status: "awarded" },
    ].map((input) => ({
      ...match.parse({
        ...input,
        competition: { id: "nm", season: 1930 },
        home: { clubId: "kfk", score: 1 },
        away: { clubId: "aalesunds-fk", score: 1 },
      }),
      file: `${input.id}.yaml`,
    }));

    const links = findPossibleCanonicalMatchLinks([source], matches);
    expect(links.map(({ sourceResult, candidateMatch }) => [sourceResult.id, candidateMatch.id, candidateMatch.scoreText])).toEqual([
      ["1930-001", "1930-07-27-kfk-aalesunds-fk", "2–1"],
      ["1930-002", "1930-08-10-kfk-aalesunds-fk", "walkover"],
    ]);
  });

  describe("strukturerte kampdatoer i source-results", () => {
    it("aksepterer gyldig ISO-dato og avviser ugyldig dato", () => {
      const valid = sourceResultCollection.safeParse({
        sourceId: "sfk-1958",
        scorePerspective: "aafk",
        seasons: [
          {
            year: 1958,
            page: 6,
            results: [
              { claimId: "srcclaim-1958001a1a1a00000000000000000000", no: 1, date: "1958-04-15", opponent: "Aksla", score: [2, 0], matchId: null },
            ],
          },
        ],
      });
      expect(valid.success).toBe(true);

      const invalidDate = sourceResultCollection.safeParse({
        sourceId: "sfk-1958",
        scorePerspective: "aafk",
        seasons: [
          {
            year: 1958,
            page: 6,
            results: [
              { claimId: "srcclaim-1958001a1a1a00000000000000000000", no: 1, date: "15. april 1958", opponent: "Aksla", score: [2, 0] },
            ],
          },
        ],
      });
      expect(invalidDate.success).toBe(false);
    });

    it("flater ut dato korrekt og utelater date når den mangler", () => {
      const collection = sourceResultCollection.parse({
        sourceId: "sfk-1958",
        scorePerspective: "aafk",
        seasons: [
          {
            year: 1958,
            page: 6,
            results: [
              { claimId: "srcclaim-1958001a1a1a00000000000000000000", no: 1, date: "1958-04-15", opponent: "Aksla", score: [2, 0] },
              { claimId: "srcclaim-1958002b2b2b00000000000000000000", no: 2, opponent: "Rollon", score: [2, 0] },
            ],
          },
        ],
      });
      const flattened = flattenSourceResults(collection);
      expect(flattened[0]?.date).toBe("1958-04-15");
      expect(flattened[1]?.date).toBeUndefined();
    });

    it("skiller duplikater på dato: ulike datoer avvises som kandidater", () => {
      const sourceA = sourceResultCollection.parse({
        sourceId: "kilde-a",
        scorePerspective: "aafk",
        seasons: [
          {
            year: 1958,
            page: 6,
            results: [
              { claimId: "srcclaim-1958001a1a1a00000000000000000000", no: 1, date: "1958-04-15", opponent: "Aksla", opponentClubId: "aksla-il", score: [2, 0] },
            ],
          },
        ],
      });
      const sourceBDiffDate = sourceResultCollection.parse({
        sourceId: "kilde-b",
        scorePerspective: "aafk",
        seasons: [
          {
            year: 1958,
            page: 10,
            results: [
              { claimId: "srcclaim-1958001b1b1b00000000000000000000", no: 1, date: "1958-04-20", opponent: "Aksla", opponentClubId: "aksla-il", score: [2, 0] },
            ],
          },
        ],
      });
      const sourceBSameDate = sourceResultCollection.parse({
        sourceId: "kilde-c",
        scorePerspective: "aafk",
        seasons: [
          {
            year: 1958,
            page: 20,
            results: [
              { claimId: "srcclaim-1958001c1c1c00000000000000000000", no: 1, date: "1958-04-15", opponent: "Aksla", opponentClubId: "aksla-il", score: [2, 0] },
            ],
          },
        ],
      });
      const sourceBNoDate = sourceResultCollection.parse({
        sourceId: "kilde-d",
        scorePerspective: "aafk",
        seasons: [
          {
            year: 1958,
            page: 30,
            results: [
              { claimId: "srcclaim-1958001d1d1d00000000000000000000", no: 1, opponent: "Aksla", opponentClubId: "aksla-il", score: [2, 0] },
            ],
          },
        ],
      });

      // Ulike datoer -> ikke kandidater
      expect(findPossibleDuplicateSourceResults([sourceA, sourceBDiffDate])).toHaveLength(0);
      // Samme dato -> kandidater
      expect(findPossibleDuplicateSourceResults([sourceA, sourceBSameDate])).toHaveLength(1);
      // Én med dato og én uten -> fortsatt kandidater
      expect(findPossibleDuplicateSourceResults([sourceA, sourceBNoDate])).toHaveLength(1);
    });

    it("krever samme dato ved kandidatmatching mot kanonisk kamp når dato er oppgitt", () => {
      const sourceWithDate = sourceResultCollection.parse({
        sourceId: "sfk-1958",
        scorePerspective: "aafk",
        seasons: [
          {
            year: 1958,
            page: 6,
            results: [
              { claimId: "srcclaim-1958001a1a1a00000000000000000000", no: 1, date: "1958-04-15", opponent: "Rollon", opponentClubId: "rollon", score: [2, 0], matchId: null },
            ],
          },
        ],
      });

      const matches = [
        {
          id: "1958-04-17-aalesunds-fk-rollon",
          file: "1958-04-17-aalesunds-fk-rollon.yaml",
          date: "1958-04-17",
          status: "played",
          competition: { id: "treningskamp", season: 1958 },
          home: { clubId: "aalesunds-fk", score: 2 },
          away: { clubId: "rollon", score: 0 },
        },
        {
          id: "1958-04-15-aalesunds-fk-rollon",
          file: "1958-04-15-aalesunds-fk-rollon.yaml",
          date: "1958-04-15",
          status: "played",
          competition: { id: "treningskamp", season: 1958 },
          home: { clubId: "aalesunds-fk", score: 2 },
          away: { clubId: "rollon", score: 0 },
        },
      ].map(({ file, ...input }) => ({ ...match.parse(input), file }));

      const links = findPossibleCanonicalMatchLinks([sourceWithDate], matches);
      // Matcher kun kampen på 1958-04-15, ikke 1958-04-17
      expect(links).toHaveLength(1);
      expect(links[0]?.candidateMatch.id).toBe("1958-04-15-aalesunds-fk-rollon");
    });
  });
});
