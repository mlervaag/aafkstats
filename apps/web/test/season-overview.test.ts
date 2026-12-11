import { describe, expect, it } from "vitest";
import { surname } from "../lib/season-overview";

describe("surname", () => {
  it("tar etternavnet, ikke alt etter fornavnet", () => {
    expect(surname("Tor Hogne Aarøy")).toBe("Aarøy");
    expect(surname("Odd Inge Jansen")).toBe("Jansen");
  });
  it("tar med småord foran etternavnet", () => {
    expect(surname("Pelicles da Silva")).toBe("da Silva");
    expect(surname("Rafael van der Vaart")).toBe("van der Vaart");
  });
  it("lar et enkeltnavn stå", () => {
    expect(surname("Jansen")).toBe("Jansen");
  });
});
