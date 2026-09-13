import { expect, test } from "bun:test"
import { BOARDS } from "../src/helpers.js"
import { parseJSON, runCLI } from "./helpers.js"

test("boards lists the checked-in registry without network", async () => {
  const result = await runCLI(["boards"])
  expect(parseJSON<{results: unknown[]}>(result).results).toEqual(BOARDS)
  expect(result.stderr).toBe("")
})
test("invalid invocation fails as JSON on stderr with no stdout", async () => {
  const bad = [[], ["unknown"], ["search", "--bogus", "x"], ["search", "-query", "x"], ["search", "-z", "x"], ["search", "--query"], ["search", "--query", ""], ["search", "--page", "1.5"], ["search", "--limit", "0"], ["search", "--page", "NaN"], ["search", "--jobage", "-1"], ["search", "--page", "9007199254740992"], ["search", "--format", "xml"], ["detail"], ["detail", "bad", "--format", "table"], ["search", "unexpected"], ["search", "--board", "no-such-board"], ["search", "-q", "x", "--query", "y"]]
  for (const args of bad) {
    const result = await runCLI(args)
    expect(result.exitCode).toBe(1)
    expect(result.stdout).toBe("")
    expect(JSON.parse(result.stderr)).toMatchObject({ error: expect.any(String), code: expect.any(String) })
  }
})
test("help documents page and age semantics", async () => {
  const result = await runCLI(["--help"])
  expect(result.exitCode).toBe(0)
  expect(result.stdout).toContain("Last published")
  expect(result.stdout).toContain("page of 20")
})
