import { expect, test } from "bun:test";
import { runCLI } from "./helpers.js";

test("invalid CLI input writes one JSON error to stderr and nothing to stdout", async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  for (const args of [
    ["search", "--wat"],
    ["search", "-z"],
    ["search", "-q"],
    ["search", "--page", "0"],
    ["search", "--limit", "0"],
    ["search", "--jobage", "0"],
    ["search", "--query", "   "],
    ["search", "--format", "csv"],
    ["detail"],
    ["detail", `tekton:${id}`, "--board", "shyftlabs"],
    ["boards", "extra"],
  ]) {
    const result = await runCLI(args);
    expect(result.exitCode).toBe(1);
    expect(result.stdout).toBe("");
    expect(JSON.parse(result.stderr)).toHaveProperty("code");
  }
});

test("each command accepts --help without attempting a request", async () => {
  for (const args of [["search", "--help"], ["detail", "--help"], ["boards", "--help"]]) {
    const result = await runCLI(args);
    expect(result.exitCode).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("Usage:");
  }
});
