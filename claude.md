# Claude / Agent System Prompt for AaFK-arkivet

This file provides context for LLM agents (like Claude, Cursor, Cline, etc.) operating in this repository.

## Core Philosophy
- **Git is the source of truth.** The `data/` directory containing YAML files is the single source of truth for the entire database.
- **The database is a build-time derivative.** The SQLite database is built from the YAML files via `pnpm db:build`. **Never** edit the database directly. It is read-only.

## Workflow & Governance
When tasked with modifying data or code, you MUST adhere to the following workflow to prevent drift:

1. **Make changes to YAML (`data/`) or Code (`packages/`, `apps/`)**.
2. **Rebuild the database**: Always run `pnpm db:build` (or `AAFK_DATA_DIR=fixtures/data pnpm db:build` when running tests).
3. **Validate Data**: Run `pnpm validate` to check the integrity of the data against the schema.
4. **Test & Lint**: Run `pnpm typecheck`, `pnpm lint`, and `pnpm test`. Do not submit PRs if tests fail.
5. **Write a line for «Nytt i arkivet»**: If the PR changes archive content (`data/seasons`, `data/standings`, `data/people`, `data/clubs`, `data/venues`, `data/sources`, `data/observations`, `data/competitions` or `data/organization`), add one new file in `apps/web/content/nytt/` named `ÅÅÅÅ-MM-DD-<tema>.yaml` with one short Norwegian sentence describing what was added or corrected. When the line is about one page in the archive (one season, one match, one person), add `link:` with its path. Follow the style in `apps/web/content/nytt/README.md` exactly (what is new first, then the verb, then the source; digits for counts; no internal words). After opening the PR, add `pr: <its number>` to every entry in the file and push again: CI fails a PR whose new file lacks this PR's number, and a content PR without a new file.
6. **Update Documentation**:
   - If you change the data model (`packages/schema`), you MUST update `packages/db/src/schema.sql`, `packages/db/src/build.ts`, and `packages/query/src/dataset.ts`. If `dataset.ts` is not updated, a test will intentionally fail because the LLM prompt must perfectly match the SQL views.
   - If you make structural or data model changes, you MUST update `docs/ARKITEKTUR.md` and/or `docs/DATAMODELL.md` to perfectly match the new reality.
   - If you import new data (e.g. adding matches, seasons, or sources), you MUST manually update the statistics and facts in:
     - `README.md` (e.g., "Arkivet i tall" section: number of matches, seasons, etc.). Run
       `pnpm data:readme-stats -- --write` to correct the numbers, and commit `README.md` with the data.
     - `packages/db/README.md` (database stats)
     - `apps/web/app/kilder/page.tsx` (the «Datakilder, metode og rettigheter» section, if data sources or legal permission statuses change; the rights table itself is generated from `data/sources/`)

## Language Guidelines
- All comments, commit messages, and user-facing text MUST be in **Norwegian**.
- Commit messages must use the imperative tense in Norwegian (e.g., "Legg til kamp"). Do not use conventional commit prefixes (e.g., no `feat:` or `fix:`).
- Explain *why* in comments, not *what*.

## Data Ingestion & Rights
- When pulling data from sources, run ingest scripts in dry-run mode first. 
- You must check `data/sources/*.yaml` for legal permission before writing data using the `--write` flag. 
- Do not build automated crawlers; ingest scripts are explicitly designed to do one season or match at a time.

## Verification Checklist
Before completing a task, check:
- [ ] Did I run `pnpm validate`?
- [ ] If I changed archive content, did I add a line in `apps/web/content/nytt/`?
- [ ] Are all test commands passing?
- [ ] If I changed the database schema, did I update all 4 places (schema, db views, build script, dataset.ts)?
- [ ] Is my commit message in Norwegian imperative?
- [ ] Are docs synced with my changes?
