import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runFullPreservationAudit } from "../src/historical/full-preservation.js";
import {
  formatPreservationConsole,
  formatPreservationStepSummary,
} from "../src/cli/historical-preservation.js";

// Et unntak kommer i en egen PR som eieren godkjenner, og gjelder fra endringen etter.
// Fram til desember 2026 feilet bevaringssjekken på selve unntaks-PR-en, fordi unntaket
// ikke sto i BASE ennå. Den PR-en sletter ingenting, så den skal gå gjennom. Kommer
// unntaket og slettingen i samme PR, skal sjekken fortsatt stoppe den.
describe("Bevaringssjekken og PR-er som legger inn unntak", () => {
  const unntak =
    "exceptions:\n" +
    "  - entity: source\n" +
    "    id: kilde-a\n" +
    "    path: title\n" +
    "    change: mutate\n" +
    "    reason: Tittelen var feil skrevet av i registeret.\n";
  const kilde = (title: string) => `id: kilde-a\ntitle: ${title}\n`;

  let dir: string;
  let main: string;
  let unntaksPr: string;
  let blandetPr: string;
  let endringsPr: string;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "aafk-bevaring-unntak-"));
    const tomConfig = join(dir, "tom.gitconfig");
    writeFileSync(tomConfig, "");
    const git = (...args: string[]) =>
      execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", ...args], {
        cwd: dir,
        env: { ...process.env, GIT_CONFIG_GLOBAL: tomConfig, GIT_CONFIG_NOSYSTEM: "1" },
        encoding: "utf8",
      }).trim();
    const write = (file: string, text: string) => writeFileSync(join(dir, "data", file), text);
    const commit = (message: string) => {
      git("add", "data");
      git("commit", "-q", "-m", message);
      return git("rev-parse", "HEAD");
    };

    git("init", "-q");
    mkdirSync(join(dir, "data", "sources"), { recursive: true });
    write("sources/kilde-a.yaml", kilde("Aftenpostne"));
    write("preservation-exceptions.yaml", "exceptions: []\n");
    main = commit("main");

    // PR 1: bare unntaket.
    write("preservation-exceptions.yaml", unntak);
    unntaksPr = commit("unntak");

    // PR 2: endringen, etter at unntaket er slått sammen.
    write("sources/kilde-a.yaml", kilde("Aftenposten"));
    endringsPr = commit("endring");

    // Snarveien: unntak og endring i samme commit rett på main.
    git("checkout", "-q", main);
    write("preservation-exceptions.yaml", unntak);
    write("sources/kilde-a.yaml", kilde("Aftenposten"));
    blandetPr = commit("unntak og endring");
  });

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("godtar en PR som bare legger inn unntak, og viser dem som ventende", async () => {
    const result = await runFullPreservationAudit(main, unntaksPr, unntaksPr, dir);
    expect(result.passed).toBe(true);
    expect(result.summary.destructiveChanges).toBe(0);
    expect(result.summary.selfApprovedExceptions.map((ex) => ex.id)).toEqual(["kilde-a"]);
    expect(formatPreservationConsole(result)).toContain("NYE UNNTAK");
    expect(formatPreservationStepSummary(result)).toContain("Nye unntak (venter på godkjenning)");
  });

  it("stopper en PR som legger inn unntaket og bruker det i samme endring", async () => {
    const result = await runFullPreservationAudit(main, blandetPr, blandetPr, dir);
    expect(result.passed).toBe(false);
    expect(result.summary.destructiveChanges).toBe(1);
    expect(result.summary.approvedExceptions).toBe(0);
    expect(formatPreservationConsole(result)).toContain("SELF-APPROVED EXCEPTIONS");
    expect(formatPreservationStepSummary(result)).toContain("gjelder ikke");
  });

  it("godtar endringen når unntaket står på main", async () => {
    const result = await runFullPreservationAudit(unntaksPr, endringsPr, endringsPr, dir);
    expect(result.passed).toBe(true);
    expect(result.summary.approvedExceptions).toBe(1);
    expect(result.summary.selfApprovedExceptions).toHaveLength(0);
  });
});
