import { API_VERSION } from "./public-api";
import { SITE_ORIGIN } from "./site";

const envelope = (schema: Record<string, unknown>) => ({
  type: "object",
  required: ["meta", "data"],
  properties: {
    meta: { type: "object", required: ["apiVersion", "datasetVersion"], properties: { apiVersion: { const: API_VERSION }, datasetVersion: { type: "string" }, count: { type: "integer" }, nextCursor: { type: ["string", "null"] }, ignoredParameters: { type: "array", items: { type: "string" }, description: "Parametere arkivet ikke kjenner og derfor ikke brukte. Feltet er borte når alle ble brukt." } } },
    data: schema,
  },
});

const ok = (schema: Record<string, unknown>) => ({ description: "OK", content: { "application/json": { schema: envelope(schema) } } });
const error = { description: "Ugyldig forespørsel", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } };
const rateLimited = { description: "For mange forespørsler", headers: { "Retry-After": { schema: { type: "integer" } } }, content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } };
const responses = (entries: Record<string, unknown>) => ({ ...entries, "429": rateLimited });
const integer = (name: string, description?: string) => ({ name, in: "query", schema: { type: "integer" }, description });
const text = (name: string, values?: string[]) => ({ name, in: "query", schema: values ? { type: "string", enum: values } : { type: "string" } });

export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "AaFK-arkivet REST API",
    version: API_VERSION,
    description: "Gratis, skrivebeskyttet tilgang til AaFK-arkivets publiserte kunnskap og åpne researchsaker. canonical_match og source_claim er ulike evidensnivåer og skal aldri summeres som ett kampgrunnlag.",
    license: { name: "Se datasettets rettighetsnotat", url: `${SITE_ORIGIN}/data#lisens-og-rettigheter` },
  },
  servers: [{ url: `${SITE_ORIGIN}/api/v1` }],
  paths: {
    "/meta": { get: { summary: "Versjon, rettigheter og dekning", responses: responses({ "200": ok({ type: "object" }) }) } },
    "/results": { get: { summary: "Hele resultathistorien med evidensnivå", description: "Returnerer canonical_match og grupperte source_claim-rader separat. Én resultGroupId gir én source_claim-rad med originale kildepåstander i claims. Ikke summer evidensnivåene.", parameters: [integer("season"), integer("seasonFrom"), integer("seasonTo"), text("opponent"), text("opponentClubId"), text("result", ["S", "U", "T"]), text("ranking", ["largest_win", "largest_defeat", "most_goals_for", "most_goals_total", "newest", "oldest"]), integer("limit", "1–100, standard 20")], responses: responses({ "200": ok({ type: "array", items: { $ref: "#/components/schemas/Result" } }), "400": error }) } },
    "/matches": { get: { summary: "Kanoniske kamper", parameters: [integer("season"), integer("seasonFrom"), integer("seasonTo"), text("opponent"), text("competitionType", ["league", "national_cup", "european", "friendly", "playoff"]), { name: "isHome", in: "query", schema: { type: "boolean" }, description: "true for hjemmekamper, false for bortekamper" }, text("result", ["S", "U", "T"]), integer("minGoalDifference", "Negativ ved tap"), integer("maxGoalDifference"), integer("limit", "1–100, standard 20")], responses: responses({ "200": ok({ type: "array", items: { $ref: "#/components/schemas/Match" } }), "400": error }) } },
    "/matches/{id}": { get: { summary: "Én kanonisk kamp", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: responses({ "200": ok({ type: "object" }), "404": { description: "Ikke funnet" } }) } },
    "/seasons/{year}": { get: { summary: "Sesongsammendrag og dekning", parameters: [{ name: "year", in: "path", required: true, schema: { type: "integer" } }], responses: responses({ "200": ok({ type: "array", items: { type: "object" } }), "404": { description: "Ikke funnet" } }) } },
    "/research/overview": { get: { summary: "Aggregert oversikt over mangler", responses: responses({ "200": ok({ type: "object" }) }) } },
    "/research/cases": { get: { summary: "Bare publiserte, åpne verification cases", parameters: [text("category"), text("targetType"), integer("priority"), integer("limit", "1–100, standard 20")], responses: responses({ "200": ok({ type: "array", items: { $ref: "#/components/schemas/VerificationCase" } }), "400": error }) } },
    "/research/cases/{id}": { get: { summary: "Én publisert, åpen verification case", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: responses({ "200": ok({ $ref: "#/components/schemas/VerificationCase" }), "404": { description: "Draft, paused, resolved eller ukjent sak" } }) } },
    "/openapi.json": { get: { summary: "Denne OpenAPI-kontrakten", responses: responses({ "200": { description: "OpenAPI 3.1" } }) } },
  },
  components: { schemas: {
    Error: { type: "object", required: ["error"], properties: { error: { type: "object", required: ["code", "message"], properties: { code: { type: "string" }, message: { type: "string" } } } } },
    Result: {
      type: "object",
      required: ["evidenceLevel", "recordId", "season", "missingFields", "sources"],
      properties: {
        evidenceLevel: { type: "string", enum: ["canonical_match", "source_claim"] },
        recordId: { type: "string" },
        resultGroupId: { type: ["string", "null"] },
        date: { type: ["string", "null"] },
        datePrecision: { type: ["string", "null"] },
        season: { type: "integer" },
        opponent: { type: ["string", "null"] },
        opponentClubId: { type: ["string", "null"] },
        aafkScore: { type: ["integer", "null"] },
        opponentScore: { type: ["integer", "null"] },
        goalDifference: { type: ["integer", "null"] },
        result: { type: ["string", "null"], enum: ["S", "U", "T", null] },
        competitionId: { type: ["string", "null"], description: "Arkivets konkurranse-ID." },
        competition: { type: ["string", "null"], description: "Konkurransens visningsnavn. Null når ID-en ikke finnes i konkurranseregisteret." },
        confidence: { type: ["string", "null"], description: "Hvor godt den kanoniske oppføringen er dokumentert, ikke en sannsynlighet for at resultatet er riktig." },
        completeness: { type: ["number", "null"], description: "Andel utfylte kampfelt mellom 0 og 1. Dekningsgrad, ikke sannsynlighet." },
        hasConflicts: { type: "integer" },
        sourceCount: { type: ["integer", "null"], description: "Antall unike kilder for en gruppert source_claim." },
        note: { type: ["string", "null"], description: "Kildenotatene satt sammen til én lesbar tekst." },
        notes: { type: "array", description: "Ett element per kildenotat. Notatene kommer fra ulike kilder.", items: { type: "string" } },
        claimSummary: { type: ["object", "null"], description: "Hvor enige kildene i gruppen er med hverandre. Ikke et mål på om påstanden er sann." },
        claims: { type: ["array", "null"], description: "Originale kildepåstander, inkludert motstandernavn slik kilden trykte det.", items: { type: "object" } },
        missingFields: { type: "array", items: { type: "string" } },
        sources: { type: "array", items: { type: "object" } },
        canonicalUrl: { type: "string", format: "uri" },
      },
    },
    Match: {
      type: "object",
      description: "Én identifisert kamp, sett fra AaFKs synsvinkel. Lista viser de vanligste feltene.",
      required: ["matchId", "date", "season", "opponent"],
      properties: {
        matchId: { type: "string" },
        date: { type: "string", format: "date" },
        season: { type: "integer" },
        competition: { type: "string" },
        isHome: { type: "integer", enum: [0, 1] },
        opponent: { type: "string" },
        aafkScore: { type: ["integer", "null"], description: "Sluttresultatet, med mål i ekstraomganger." },
        opponentScore: { type: ["integer", "null"] },
        aafkHalfTimeScore: { type: ["integer", "null"], description: "Stillingen ved pause. Null når den ikke er kjent." },
        opponentHalfTimeScore: { type: ["integer", "null"] },
        afterExtraTime: { type: "integer", enum: [0, 1] },
        decidedOnPenalties: { type: "integer", enum: [0, 1] },
        wonOnPenalties: { type: ["integer", "null"] },
        result: { type: ["string", "null"], enum: ["S", "U", "T", null] },
        venue: { type: ["string", "null"] },
        attendance: { type: ["integer", "null"] },
        canonicalUrl: { type: "string", format: "uri" },
      },
    },
    VerificationCase: { type: "object", description: "Et spørsmål som trenger research, ikke et faktum.", required: ["id", "status", "question", "revision", "sources"], properties: { id: { type: "string" }, status: { const: "open" }, question: { type: "string" }, context: { type: "string" }, sources: { type: "array" }, researchTask: { type: ["object", "null"] }, revision: { type: "string" }, canonicalUrl: { type: "string", format: "uri" } } },
  } },
} as const;
