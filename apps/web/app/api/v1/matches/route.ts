import {
  QUERY_PARAMETERS, apiError, apiOptions, apiRateLimit, booleanParam, ignoredParameters, integerParam, runPublicTool,
} from "@/lib/public-api";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const limited = apiRateLimit(request);
  if (limited) return limited;
  try {
    const search = new URL(request.url).searchParams;
    return runPublicTool("search_matches", {
      season: integerParam(search, "season"), seasonFrom: integerParam(search, "seasonFrom"),
      seasonTo: integerParam(search, "seasonTo"), opponent: search.get("opponent") || undefined,
      competitionType: search.get("competitionType") || undefined, isHome: booleanParam(search, "isHome"),
      result: search.get("result") || undefined, minGoalDifference: integerParam(search, "minGoalDifference"),
      maxGoalDifference: integerParam(search, "maxGoalDifference"), limit: integerParam(search, "limit") ?? 20,
    }, ignoredParameters(search, QUERY_PARAMETERS.matches));
  } catch (error) {
    return apiError("invalid_parameter", error instanceof Error ? error.message : "Ugyldig parameter.");
  }
}

export const OPTIONS = apiOptions;
