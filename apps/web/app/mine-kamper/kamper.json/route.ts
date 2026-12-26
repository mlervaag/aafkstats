import { loadMyMatchesData } from "@/lib/my-matches-data";

/** Skrives ferdig i bygget, som sidene. Fila er lik for alle og sier ingenting om hvem som henter den. */
export const dynamic = "force-static";

export function GET(): Response {
  return Response.json(loadMyMatchesData());
}
