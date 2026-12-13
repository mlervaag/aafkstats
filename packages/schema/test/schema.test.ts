import { describe, expect, it } from "vitest";
import { match } from "../src/match.js";
import { club, venue } from "../src/entities.js";
import { crossValidate, loadArchive } from "../src/load.js";
import { findConflicts } from "../src/observation.js";
import { source } from "../src/source.js";
import { resolve } from "node:path";
import { contribution } from "../src/contribution.js";
import { person, transferSeason } from "../src/person.js";

const base = {
  id: "2024-04-01-aalesunds-fk-molde-fk",
  date: "2024-04-01",
  status: "played",
  competition: { id: "eliteserien", season: 2024 },
  home: { clubId: "aalesunds-fk", score: 2 },
  away: { clubId: "molde-fk", score: 1 },
};

describe("kampskjema", () => {
  it("godtar en minimal gyldig kamp", () => {
    expect(match.safeParse(base).success).toBe(true);
  });

  it("avviser ukjente felt", () => {
    // .strict() er det som fanger skrivefeil i YAML. Uten den blir «attendence: 500»
    // stille ignorert, og tallet forsvinner uten spor.
    const r = match.safeParse({ ...base, attendence: 500 });
    expect(r.success).toBe(false);
  });

  it("krever at ID-en starter med kampdatoen", () => {
    const r = match.safeParse({ ...base, id: "1999-01-01-aalesunds-fk-molde-fk" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.message).toContain("må starte med kampdatoen");
  });

  it("krever at én av lagene er AaFK", () => {
    const r = match.safeParse({
      ...base,
      home: { clubId: "molde-fk", score: 2 },
      away: { clubId: "sk-brann", score: 1 },
    });
    expect(r.success).toBe(false);
  });

  it("krever resultat på en kamp med status «played»", () => {
    const r = match.safeParse({ ...base, home: { clubId: "aalesunds-fk" } });
    expect(r.success).toBe(false);
  });

  it("godtar manglende resultat på en kamp som ikke er spilt", () => {
    const r = match.safeParse({
      ...base,
      status: "scheduled",
      home: { clubId: "aalesunds-fk" },
      away: { clubId: "molde-fk" },
    });
    expect(r.success).toBe(true);
  });

  it("avviser straffekonkurranse uten uavgjort etter ordinær tid", () => {
    const r = match.safeParse({ ...base, penaltyShootout: { home: 5, away: 4 } });
    expect(r.success).toBe(false);
  });

  it("krever at sparkene i straffekonkurransen går opp i resultatet", () => {
    const drawn = { ...base, home: { clubId: "aalesunds-fk", score: 1 }, away: { clubId: "molde-fk", score: 1 } };
    const kicks = [
      { team: "home", player: "A", outcome: "scored" },
      { team: "away", player: "B", outcome: "saved" },
      { team: "home", player: "C", outcome: "scored" },
      { team: "away", player: "D", outcome: "scored" },
    ];
    expect(match.safeParse({ ...drawn, penaltyShootout: { home: 2, away: 1, kicks } }).success).toBe(true);
    const r = match.safeParse({ ...drawn, penaltyShootout: { home: 2, away: 2, kicks } });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.path).toEqual(["penaltyShootout", "kicks"]);
  });

  it("krever en registrert konflikt når confidence er «disputed»", () => {
    const r = match.safeParse({ ...base, confidence: "disputed" });
    expect(r.success).toBe(false);
  });

  it("avviser flere skudd på mål enn skudd", () => {
    const r = match.safeParse({
      ...base,
      stats: { home: { shots: 4, shotsOnTarget: 5 }, away: { shots: 3, shotsOnTarget: 1 } },
    });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((issue) => issue.message.includes("skudd på mål"))).toBe(true);
  });

  it("avviser et urimelig høyt samlet antall cornere", () => {
    const r = match.safeParse({ ...base, stats: { home: { corners: 18 }, away: { corners: 14 } } });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((issue) => issue.message.includes("cornere"))).toBe(true);
  });

  it("godtar en kamp der bare året er kjent", () => {
    const r = match.safeParse({
      ...base,
      id: "1932-01-01-aalesunds-fk-molde-fk",
      date: "1932-01-01",
      dateConfidence: "year",
      confidence: "probable",
    });
    expect(r.success).toBe(true);
  });

  it("normaliserer en Date fra YAML til datostreng", () => {
    const r = match.safeParse({ ...base, date: new Date("2024-04-01T00:00:00Z") });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.date).toBe("2024-04-01");
  });
});

describe("kamphendelser uten minutt", () => {
  // Referater fra før 1980-tallet gir ofte bare «Mål: Hansen 2, Olsen».
  const goals = [
    { type: "goal", team: "home", player: "Per Hansen" },
    { type: "penalty_goal", team: "away", player: "Ola Olsen" },
    { type: "own_goal", team: "home" },
  ];

  it("godtar mål uten minutt og beholder rekkefølgen", () => {
    const r = match.safeParse({ ...base, events: goals });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.events.map((event) => event.player ?? "selvmål")).toEqual(["Per Hansen", "Ola Olsen", "selvmål"]);
      expect(r.data.events.every((event) => event.minute === undefined)).toBe(true);
    }
  });

  it("godtar at bare noen av målene har minutt", () => {
    const r = match.safeParse({ ...base, events: [{ ...goals[0], minute: 12 }, goals[1], goals[2]] });
    expect(r.success).toBe(true);
  });

  it("avviser kort og bytter uten minutt", () => {
    for (const event of [
      { type: "yellow_card", team: "home", player: "Per Hansen" },
      { type: "substitution", team: "away", player: "Inn", playerOff: "Ut" },
    ]) {
      const r = match.safeParse({ ...base, events: [event] });
      expect(r.success).toBe(false);
      if (!r.success) expect(r.error.issues[0]?.message).toContain("bare mål kan stå uten minutt");
    }
  });

  it("avviser tilleggstid uten minutt", () => {
    const r = match.safeParse({ ...base, events: [{ ...goals[0], stoppage: 2 }] });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.message).toContain("tilleggstid forutsetter et minutt");
  });
});

describe("klubbskjema", () => {
  it("godtar motstandere som er eldre enn AaFK", () => {
    // Brann ble stiftet i 1908, seks år før AaFK — stiftelsesår og sesongår er
    // ikke samme type, selv om begge er årstall.
    expect(club.safeParse({ id: "sk-brann", name: "SK Brann", founded: 1908 }).success).toBe(true);
  });

  it("avviser en ID som ikke er en slug", () => {
    expect(club.safeParse({ id: "SK Brann", name: "SK Brann" }).success).toBe(false);
  });
});

describe("kildeskjema", () => {
  it("krever slug-ID og HTTP(S)-lenker", () => {
    expect(source.safeParse({ id: "AaFK-blad", title: "AaFK-blad", sourceType: "book" }).success).toBe(false);
    expect(source.safeParse({
      id: "aafk-blad",
      title: "AaFK-blad",
      sourceType: "book",
      accessUrl: "file:///hemmelig",
    }).success).toBe(false);
  });
});

describe("fixture-arkivet", () => {
  const root = resolve(import.meta.dirname, "../../../fixtures/data");

  it("laster og validerer uten feil", async () => {
    const archive = await loadArchive(root);
    const issues = [...archive.issues, ...crossValidate(archive)];
    expect(issues).toEqual([]);
    expect(archive.matches.length).toBeGreaterThan(0);
  });

  it("fanger opp brutte referanser", async () => {
    const archive = await loadArchive(root);
    // Fjern en klubb og bekreft at kampene som peker på den gir feil.
    archive.clubs = archive.clubs.filter((c) => c.id !== "molde-fk");
    const issues = crossValidate(archive);
    expect(issues.some((i) => i.message.includes("ukjent klubb «molde-fk»"))).toBe(true);
  });

  it("skiller mellom dataleverandører og historiske kilder", async () => {
    const archive = await loadArchive(root);
    archive.matches[0] = {
      ...archive.matches[0]!,
      sources: [{ sourceId: "finnes-ikke", fields: [] }],
    };
    const issues = crossValidate(archive);
    expect(issues.some((issue) => issue.message.includes("ukjent historisk kilde «finnes-ikke»"))).toBe(true);
    expect(issues.some((issue) => issue.path === "providers")).toBe(false);
  });

  it("krever at en utgivelse peker på en eksisterende serie", async () => {
    const archive = await loadArchive(root);
    const child = archive.sources.find((entry) => entry.id === "medlemsblad-1970-1")!;
    expect(child.parentSourceId).toBe("aafk-medlemsblad");
    archive.sources = archive.sources.filter((entry) => entry.id !== "aafk-medlemsblad");
    const issues = crossValidate(archive);
    expect(issues.some((issue) => issue.message.includes("ukjent kildeserie «aafk-medlemsblad»"))).toBe(true);
  });

  it("leser observasjonene, og finner uenigheten mellom de to kildene", async () => {
    const archive = await loadArchive(root);
    const about = archive.observations.filter(
      (entry) => entry.matchId === "1998-08-16-aalesunds-fk-sk-brann",
    );
    expect(about.map((entry) => entry.providerId).sort()).toEqual(["nasjonalbiblioteket", "rsssf"]);
    // RSSSF har 4210, avisen 4200. Begge er enige om resultatet. Konflikten skal
    // altså gjelde tilskuertallet og ingenting annet.
    expect(findConflicts(about).map((conflict) => conflict.field)).toEqual(["attendance"]);
    // Og råverdien skal fortsatt være avisens egen: «4 200», ikke tallet 4200.
    const avis = about.find((entry) => entry.providerId === "nasjonalbiblioteket")!;
    expect(avis.raw.tilskuere).toBe("4 200");
  });

  it("fanger en observasjon som peker på en kamp som ikke finnes", async () => {
    // Den vanligste måten dette oppstår på er at en kampfil slettes som dublett
    // uten at observasjonen følger med.
    const archive = await loadArchive(root);
    archive.matches = archive.matches.filter((m) => m.id !== "1998-08-16-aalesunds-fk-sk-brann");
    const issues = crossValidate(archive);
    expect(issues.some((i) => i.message.includes("ukjent kamp «1998-08-16-aalesunds-fk-sk-brann»")))
      .toBe(true);
  });

  it("fanger to observasjoner med samme kilde og eksterne ID", async () => {
    const archive = await loadArchive(root);
    archive.observations = [archive.observations[0]!, archive.observations[0]!];
    const issues = crossValidate(archive);
    expect(issues.some((i) => i.message.startsWith("duplikat observasjon"))).toBe(true);
  });
});

describe("personfiler i fixturen", () => {
  const root = resolve(import.meta.dirname, "../../../fixtures/data");

  it("fanger to filer som deler Wikidata-ID", async () => {
    // Q-ID-en er den eneste identiteten her som ikke er en gjetning. Deler to
    // filer den, er de samme person, og det er ingenting å vurdere.
    const archive = await loadArchive(root);
    archive.people = [
      { ...archive.people[0]!, wikidata: "Q1" },
      { ...archive.people[1]!, wikidata: "Q1" },
    ];
    const issues = crossValidate(archive);
    expect(issues.some((i) => i.message.includes("slå filene sammen"))).toBe(true);
  });

  it("fanger en skrivemåte som står på to personer", async () => {
    const archive = await loadArchive(root);
    archive.people = [
      { ...archive.people[0]!, names: ["Delt Navn"] },
      { ...archive.people[1]!, names: ["Delt Navn"] },
    ];
    const issues = crossValidate(archive);
    expect(issues.some((i) => i.message.includes("er også ført på"))).toBe(true);
  });

  it("lar navnebrødre dele navn når sesongene de gjelder for ikke overlapper", async () => {
    // Sigurd Tafjord i 1957 og Sigurd Tafjord i 2016 er to personer. Uten en
    // periode på hver fil kan ikke arkivet si hvilken kamp som er hvems.
    const archive = await loadArchive(root);
    archive.people = [
      { ...archive.people[0]!, names: ["Delt Navn"], matchSeasons: { to: 1962 } },
      { ...archive.people[1]!, names: ["Delt Navn"], matchSeasons: { from: 2016 } },
    ];
    expect(crossValidate(archive).filter((i) => i.message.includes("er også ført på"))).toEqual([]);
  });

  it("fanger navnebrødre med perioder som overlapper, eller der den ene mangler periode", async () => {
    const archive = await loadArchive(root);
    archive.people = [
      { ...archive.people[0]!, names: ["Delt Navn"], matchSeasons: { to: 2000 } },
      { ...archive.people[1]!, names: ["Delt Navn"], matchSeasons: { from: 1990 } },
    ];
    expect(crossValidate(archive).some((i) => i.message.includes("er også ført på"))).toBe(true);

    archive.people = [
      { ...archive.people[0]!, names: ["Delt Navn"], matchSeasons: { to: 1962 } },
      { ...archive.people[1]!, names: ["Delt Navn"], matchSeasons: undefined },
    ];
    expect(crossValidate(archive).some((i) => i.message.includes("er også ført på"))).toBe(true);
  });

  it("krever en personfil for navnebroren når navnet står i en sesong ingen fil dekker", async () => {
    // Uten fila for 1957-spilleren ville kampene hans ikke hørt til noen, og den
    // utledede spillersiden ville fått samme adresse som dagens Sigurd Tafjord.
    const archive = await loadArchive(root);
    const chosen = "1998-05-24-aalesunds-fk-molde-fk";
    archive.matches = archive.matches.map((m) =>
      m.id === chosen ? { ...m, lineups: { ...m.lineups, home: { starters: ["Delt Navn"], subs: [] } } } : m);
    archive.people = [{ ...archive.people[0]!, names: ["Delt Navn"], matchSeasons: { from: 2016 } }];
    const uncovered = (a: typeof archive) =>
      crossValidate(a).filter((i) => i.message.includes("dekker ikke den sesongen"));
    expect(uncovered(archive)).toHaveLength(1);

    archive.people = [
      ...archive.people,
      { ...archive.people[0]!, id: "delt-navn-1998", name: "Delt Navn", names: [], matchSeasons: { to: 1999 } },
    ];
    expect(uncovered(archive)).toEqual([]);
  });
});

describe("matchSeasons", () => {
  const base = { id: "sigurd-tafjord", name: "Sigurd Tafjord" };

  it("tar en åpen periode i hver ende", () => {
    expect(person.safeParse({ ...base, matchSeasons: { from: 2016 } }).success).toBe(true);
    expect(person.safeParse({ ...base, matchSeasons: { to: 1962 } }).success).toBe(true);
    expect(person.safeParse({ ...base, matchSeasons: { from: 1957, to: 1962 } }).success).toBe(true);
  });

  it("avviser en tom periode og en som slutter før den begynner", () => {
    expect(person.safeParse({ ...base, matchSeasons: {} }).success).toBe(false);
    expect(person.safeParse({ ...base, matchSeasons: { from: 1962, to: 1957 } }).success).toBe(false);
  });
});

describe("stadionskjema", () => {
  it("bevarer hjemmebaneperiode, dekke og publikumsrekord med kilde", () => {
    const result = venue.safeParse({
      id: "aksla-stadion",
      name: "Aksla Stadion",
      surface: "grass",
      homePeriods: [{ clubId: "aalesunds-fk", from: 1948, to: 1976, sources: [{ sourceId: "aafk-hjemmebaner" }] }],
      attendanceRecords: [{ attendance: 12000, opponent: "Gjøvik-Lyn", year: 1962, sources: [{ sourceId: "aafk-hjemmebaner" }] }],
    });
    expect(result.success).toBe(true);
  });

  it("avviser en hjemmebaneperiode som går baklengs", () => {
    expect(venue.safeParse({
      id: "feil-bane",
      name: "Feil bane",
      homePeriods: [{ clubId: "aalesunds-fk", from: 1977, to: 1948, sources: [{ sourceId: "kilde" }] }],
    }).success).toBe(false);
  });
});

describe("personroller", () => {
  const basePerson = {
    id: "georg-haller",
    name: "Georg Haller",
    roles: [{
      id: "formann-1914",
      category: "board" as const,
      title: "Formann",
      body: "Hovedstyret",
      from: "1914",
      to: "1914",
      sources: [{ sourceId: "jubileumsbok", page: "18", fields: ["title", "from", "to"] }],
    }],
  };

  it("godtar en årsfestet rolle med kilde og side", () => {
    expect(person.safeParse(basePerson).success).toBe(true);
  });

  it("avviser en rolle uten historisk kilde", () => {
    expect(person.safeParse({ ...basePerson, roles: [{ ...basePerson.roles[0], sources: [] }] }).success).toBe(false);
  });

  it("avviser en rolle som slutter før den begynner", () => {
    expect(person.safeParse({ ...basePerson, roles: [{ ...basePerson.roles[0], from: "1920", to: "1919" }] }).success).toBe(false);
  });
});

describe("overganger", () => {
  const basePerson = {
    id: "knut-hjelle",
    name: "Knut Hjelle",
    transfers: [{
      id: "ut-volda-1950",
      direction: "out" as const,
      club: "Volda T. & I.L.",
      clubId: "volda",
      date: "1950",
      sources: [{ sourceId: "medlemsblad-1950", page: "12" }],
    }],
  };
  const only = (transfer: Record<string, unknown>) => ({ ...basePerson, transfers: [transfer] });

  it("godtar en overgang med kilde, og setter kind til transfer", () => {
    const parsed = person.parse(basePerson);
    expect(parsed.transfers[0]?.kind).toBe("transfer");
  });

  it("avviser en overgang uten historisk kilde", () => {
    expect(person.safeParse(only({ ...basePerson.transfers[0], sources: [] })).success).toBe(false);
  });

  it("krever at klubben er kildens egen skrivemåte, ikke bare en ID", () => {
    // clubId alene er lov: ID-en gir navnet. Poenget er at teksten aldri
    // overskrives når den finnes.
    const parsed = person.parse(only({ ...basePerson.transfers[0], club: "Volda T. & I.L." }));
    expect(parsed.transfers[0]?.club).toBe("Volda T. & I.L.");
  });

  it("avviser en retning kilden ikke kan ha ment", () => {
    // «La opp» inn til klubben er ikke en overgang noen kilde har dokumentert.
    expect(person.safeParse(only({
      ...basePerson.transfers[0], direction: "in", kind: "retired", club: null, clubId: undefined,
    })).success).toBe(false);
  });

  it("avviser en klubb på en overgang som ikke har noen motpart", () => {
    expect(person.safeParse(only({ ...basePerson.transfers[0], kind: "retired" })).success).toBe(false);
  });

  it("godtar vintervinduet, men ikke en sesong lenger unna", () => {
    expect(person.safeParse(only({ ...basePerson.transfers[0], date: "2015-12-18", season: 2016 })).success).toBe(true);
    expect(person.safeParse(only({ ...basePerson.transfers[0], date: "2015-12-18", season: 2018 })).success).toBe(false);
  });

  it("fører overgangen på året i datoen når sesongen ikke er oppgitt", () => {
    const parsed = person.parse(only({ ...basePerson.transfers[0], date: "2016-01-14" }));
    expect(transferSeason(parsed.transfers[0]!)).toBe(2016);
  });

  it("avviser to overganger med samme ID", () => {
    expect(person.safeParse({
      ...basePerson,
      transfers: [basePerson.transfers[0], basePerson.transfers[0]],
    }).success).toBe(false);
  });
});

/**
 * Bidrag rendres på kampsiden, og kildelenka går rett inn i en href.
 *
 * `z.string().url()` godtar hvilken som helst ordning, også `javascript:`.
 * Filene er skrevet av mennesker og gjennomgått i en PR, men et skjema som
 * slipper gjennom en kjørbar lenke er en fallgruve som venter på en dårlig dag.
 */
describe("bidrag", () => {
  const base = {
    id: "gh-1",
    scope: "match" as const,
    targetId: "1998-08-16-aalesunds-fk-sk-brann",
    text: "Jeg var der.",
    submittedAt: "2026-08-06",
    verification: "unverified" as const,
    category: "memory" as const,
  };

  it("godtar en http-lenke som kilde", () => {
    expect(contribution.parse({ ...base, sourceUrl: "https://example.test/artikkel" }).sourceUrl)
      .toBe("https://example.test/artikkel");
  });

  it("avviser en lenke som kan kjøre kode", () => {
    expect(() => contribution.parse({ ...base, sourceUrl: "javascript:alert(1)" })).toThrow();
  });

  it("lar kilden være tom", () => {
    expect(contribution.parse(base).sourceUrl).toBeNull();
  });

  it("kan knytte et bidrag til en person", () => {
    const parsed = contribution.parse({ ...base, scope: "person", targetId: "georg-haller" });
    expect(parsed.scope).toBe("person");
    expect(parsed.targetId).toBe("georg-haller");
  });
});
