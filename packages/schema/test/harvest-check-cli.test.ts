import { describe, expect, it } from "vitest";
import { parseCheckCliArgs } from "../src/cli/historical-harvest-check.js";

describe("parseCheckCliArgs", () => {
  it("tar én batch som før", () => {
    expect(parseCheckCliArgs(["--file", "a.yaml"])).toEqual({ file: "a.yaml", files: ["a.yaml"] });
  });

  it("tar flere batcher i rekkefølge, så CI kan sjekke alle i én kjøring", () => {
    const options = parseCheckCliArgs(["--file", "a.yaml", "--file", "b.yaml", "--base", "abc"]);
    expect(options.files).toEqual(["a.yaml", "b.yaml"]);
    expect(options.file).toBe("a.yaml");
    expect(options.base).toBe("abc");
  });
});
