import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";
import { describe, expect, it } from "vitest";
import { handleRoutinePull, isRoutinePull, reasonsToHold } from "../src/flett-rutinen.js";
import type { PullFile, RoutinePull } from "../src/flett-rutinen.js";

const root = resolve(import.meta.dirname, "../../..");

const pull: RoutinePull = {
  number: 900,
  draft: false,
  author: "eier",
  baseRef: "main",
  headRef: "claude/etter-kamp-2027-04-04",
  headRepo: "eier/arkiv",
  headSha: "abc123",
};

const green = [
  { name: "test", conclusion: "success" },
  { name: "innhold", conclusion: "success" },
];

/** Filene i PR-ene rutinen la ut etter seriekampene høsten 2026. */
const afterMatch: PullFile[] = [
  { status: "added", filename: "apps/web/content/nytt/2027-04-04-aafk-moss.yaml" },
  { status: "modified", filename: "data/observations/fotmob/5205074.yaml" },
  { status: "modified", filename: "data/seasons/2027/matches/2027-04-04-aalesunds-fk-moss.yaml" },
  { status: "modified", filename: "data/standings/forstedivisjon/2027.yaml" },
  { status: "modified", filename: "README.md" },
];

const person = (patch: string | undefined, status = "added"): PullFile => ({
  status,
  filename: "data/people/ny-spiller.yaml",
  ...(patch === undefined ? {} : { patch }),
});

describe("hvilke PR-er flettingen gjelder", () => {
  it("kjenner igjen rutinens egne", () => {
    expect(isRoutinePull(pull, "eier/arkiv")).toBe(true);
  });

  // Repoet er åpent: hvem som helst kan lage en gren med samme navn i sin egen kopi.
  it.each([
    ["en kopi av repoet", { headRepo: "fremmed/arkiv" }],
    ["en slettet kopi", { headRepo: null }],
    ["en annen forfatter", { author: "fremmed" }],
    ["en annen gren", { headRef: "claude/etter-kampen-routine-issue-xu22zv" }],
    ["en annen målgren", { baseRef: "utkast" }],
  ])("lar PR-er fra %s være", (_, change) => {
    expect(isRoutinePull({ ...pull, ...change }, "eier/arkiv")).toBe(false);
  });
});

describe("hva som trenger et menneske", () => {
  it("fletter en vanlig kamp med tabell og nyhetslinje", () => {
    expect(reasonsToHold(pull, afterMatch, green)).toEqual([]);
  });

  it("venter når en kontroll ikke er grønn", () => {
    expect(reasonsToHold(pull, afterMatch, [green[0]!])).toEqual(["Kontrollen «innhold» er ikke grønn."]);
    expect(reasonsToHold(pull, afterMatch, [green[0]!, { name: "innhold", conclusion: "failure" }]))
      .toEqual(["Kontrollen «innhold» er ikke grønn."]);
  });

  it("venter når PR-en er et utkast", () => {
    expect(reasonsToHold({ ...pull, draft: true }, afterMatch, green)).toEqual(["PR-en er et utkast."]);
  });

  it("venter når rutinen har rørt noe annet enn kampene", () => {
    const files = [
      ...afterMatch,
      { status: "modified", filename: "packages/ingest/src/reconcile.ts" },
      { status: "added", filename: "data/clubs/ny-klubb.yaml" },
      { status: "added", filename: "data/venues/ny-bane.yaml" },
    ];
    expect(reasonsToHold(pull, files, green)).toEqual([
      "Endrer filer rutinen vanligvis ikke rører: `packages/ingest/src/reconcile.ts`.",
      "Legger til eller endrer en klubb: `data/clubs/ny-klubb.yaml`.",
      "Legger til eller endrer et stadion: `data/venues/ny-bane.yaml`.",
    ]);
  });

  it("fletter en kamp som er flyttet til en annen dato", () => {
    const from = "data/seasons/2027/matches/2027-05-02-aalesunds-fk-moss.yaml";
    const to = "data/seasons/2027/matches/2027-05-03-aalesunds-fk-moss.yaml";
    expect(reasonsToHold(pull, [{ status: "renamed", filename: to, previousFilename: from }], green)).toEqual([]);
    expect(reasonsToHold(pull, [
      { status: "removed", filename: from },
      { status: "added", filename: to },
    ], green)).toEqual([]);
  });

  it("venter når noe forsvinner", () => {
    const removed = "data/seasons/2027/matches/2027-05-02-aalesunds-fk-moss.yaml";
    const other = "data/seasons/2027/matches/2027-05-03-aalesunds-fk-lyn.yaml";
    expect(reasonsToHold(pull, [
      { status: "removed", filename: removed },
      { status: "added", filename: other },
    ], green)).toEqual([`Fjerner \`${removed}\`.`]);
    expect(reasonsToHold(pull, [{ status: "renamed", filename: other, previousFilename: removed }], green))
      .toEqual([`Fjerner \`${removed}\`.`]);
  });

  it("fletter en overgang der navnet er det samme i begge kilder", () => {
    const patch = [
      "@@ -0,0 +1,6 @@", "+id: ny-spiller", "+name: Ny Spiller", "+names: []",
      "+transfers:", "+  - id: inn-moss-2027", "+    club: Moss",
    ].join("\n");
    expect(reasonsToHold(pull, [person(patch)], green)).toEqual([]);
  });

  // Rutinen legger skrivemåten fra kamptroppen i `names` når den antar at to navn
  // er samme mann. Det er en antakelse om en levende person, og den skal ses på.
  it("venter når rutinen antar at to navn er samme person", () => {
    const reason = "Antar at to skrivemåter er samme person: `data/people/ny-spiller.yaml`.";
    const added = ["@@ -0,0 +1,4 @@", "+id: ny-spiller", "+name: Ny Spiller", "+names:", "+  - Ny Mellomnavn Spiller"];
    expect(reasonsToHold(pull, [person(added.join("\n"))], green)).toEqual([reason]);

    const extended = ["@@ -1,5 +1,6 @@", " name: Ny Spiller", " names:", "   - N. Spiller", "+  - Ny Mellomnavn Spiller", " transfers: []"];
    expect(reasonsToHold(pull, [person(extended.join("\n"), "modified")], green)).toEqual([reason]);
  });

  // GitHub utelater diffen når en fil er for stor. Da vet vi ikke hva som er endret.
  it("venter når diffen til en personfil mangler", () => {
    expect(reasonsToHold(pull, [person(undefined)], green))
      .toEqual(["Diffen til `data/people/ny-spiller.yaml` kunne ikke leses."]);
  });
});

/** Et GitHub som svarer slik API-et gjør, og husker hva det ble bedt om å skrive. */
function fakeGitHub(files: PullFile[], comments: Array<{ id: number; body: string }> = []) {
  const writes: Array<{ method: string; path: string; body: unknown }> = [];
  const request = async (method: string, path: string, body?: unknown): Promise<unknown> => {
    if (method !== "GET") {
      writes.push({ method, path, body });
      return { merged: true };
    }
    if (path === "/repos/eier/arkiv/pulls/900") {
      return {
        number: 900, draft: false, user: { login: "eier" }, base: { ref: "main" },
        head: { ref: pull.headRef, sha: "abc123", repo: { full_name: "eier/arkiv" } },
      };
    }
    if (path.startsWith("/repos/eier/arkiv/pulls/900/files")) {
      if (!path.endsWith("page=1")) return [];
      return files.map((file) => ({ ...file, previous_filename: file.previousFilename }));
    }
    if (path.startsWith("/repos/eier/arkiv/commits/abc123/check-runs")) return { check_runs: green };
    if (path.startsWith("/repos/eier/arkiv/issues/900/comments")) return path.endsWith("page=1") ? comments : [];
    throw new Error(`uventet kall: ${method} ${path}`);
  };
  return { request, writes };
}

describe("flettingen", () => {
  const options = { repo: "eier/arkiv", number: 900, dryRun: false };

  it("fletter akkurat den versjonen som ble kontrollert", async () => {
    const { request, writes } = fakeGitHub(afterMatch);
    expect(await handleRoutinePull(request, options)).toEqual({ outcome: "merged", reasons: [] });
    expect(writes).toEqual([{
      method: "PUT",
      path: "/repos/eier/arkiv/pulls/900/merge",
      body: { merge_method: "squash", sha: "abc123" },
    }]);
  });

  it("sier fra på PR-en når den blir stående", async () => {
    const { request, writes } = fakeGitHub([{ status: "added", filename: "data/clubs/ny-klubb.yaml" }]);
    expect((await handleRoutinePull(request, options)).outcome).toBe("held");
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ method: "POST", path: "/repos/eier/arkiv/issues/900/comments" });
    expect((writes[0]!.body as { body: string }).body).toContain("data/clubs/ny-klubb.yaml");
  });

  it("retter kommentaren sin framfor å skrive en ny", async () => {
    const files = [{ status: "added", filename: "data/clubs/ny-klubb.yaml" }];
    const first = fakeGitHub(files);
    await handleRoutinePull(first.request, options);
    const { body } = first.writes[0]!.body as { body: string };

    const same = fakeGitHub(files, [{ id: 7, body }]);
    await handleRoutinePull(same.request, options);
    expect(same.writes).toEqual([]);

    const changed = fakeGitHub([{ status: "added", filename: "data/venues/ny-bane.yaml" }], [{ id: 7, body }]);
    await handleRoutinePull(changed.request, options);
    expect(changed.writes).toMatchObject([{ method: "PATCH", path: "/repos/eier/arkiv/issues/comments/7" }]);
  });

  it("skriver ingenting i en prøvekjøring", async () => {
    const { request, writes } = fakeGitHub(afterMatch);
    expect(await handleRoutinePull(request, { ...options, dryRun: true })).toEqual({ outcome: "would-merge", reasons: [] });
    expect(writes).toEqual([]);
  });
});

describe("jobben i GitHub Actions", () => {
  const text = readFileSync(resolve(root, ".github/workflows/flett-etter-kamp.yml"), "utf8");

  // Heter CI noe annet, slutter jobben å starte uten at noe blir rødt.
  it("lytter på kontrollene ved navnet de har", () => {
    const ci = parse(readFileSync(resolve(root, ".github/workflows/ci.yml"), "utf8")) as { name: string; jobs: object };
    const job = parse(text) as { on: { workflow_run: { workflows: string[] } } };
    expect(job.on.workflow_run.workflows).toEqual([ci.name]);
    expect(Object.keys(ci.jobs)).toEqual(["test", "innhold"]);
  });

  // Jobben kan skrive til main. Da skal den ikke kjøre kode fra npm.
  it("kjører uten å installere pakker", () => {
    expect(text).not.toMatch(/^\s*- run: .*(pnpm|npm|npx)/m);
    const source = readFileSync(resolve(root, "packages/ingest/src/flett-rutinen.ts"), "utf8");
    const imports = [...source.matchAll(/from "([^"]+)"/g)].map((match) => match[1]!);
    expect(imports.filter((name) => !name.startsWith("node:"))).toEqual([]);
  });
});
