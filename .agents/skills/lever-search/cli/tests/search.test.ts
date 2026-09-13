import { expect, test } from "bun:test";
import { CliError } from "../src/helpers.js";
import { search } from "../src/commands/search.js";
import { board, firstId, posting, secondId } from "./fixtures.js";

const defaults = { query: null, location: null, jobage: null, page: 1, limit: null, format: "json" as const, board: null };

test("search finds a literal query in the full description and a secondary location", async () => {
  const data = await search({ ...defaults, query: "durable developer", location: "remote" }, {
    boards: [board],
    fetcher: async () => ({ status: 200, json: async () => [posting(firstId)] }),
  });
  expect(data.meta.count).toBe(1);
  expect(data.results[0]).toMatchObject({ id: `example:${firstId}`, sourceId: firstId, board: "example", location: "Austin, TX", dateType: "createdAt" });
});

test("search includes list requirements and mixed plaintext/HTML fields in the full description", async () => {
  const mixed = posting(firstId, {
    openingPlain: "A plain opening\nwith a preserved paragraph break.",
    descriptionBodyPlain: "",
    descriptionBody: "<p>The HTML body explains the role.</p>",
    lists: [{ text: "Requirements", content: "<li>Needle only appears here</li>" }],
  });
  const data = await search({ ...defaults, query: "needle only" }, {
    boards: [board],
    fetcher: async () => ({ status: 200, json: async () => [mixed] }),
  });
  expect(data.results).toHaveLength(1);
});

test("search applies a fixed page of 20 before the client limit", async () => {
  const rows = Array.from({ length: 25 }, (_, index) => posting(`${index.toString(16).padStart(8, "0")}-1111-4111-8111-111111111111`));
  const data = await search({ ...defaults, page: 2, limit: 3 }, {
    boards: [board],
    fetcher: async () => ({ status: 200, json: async () => rows }),
  });
  expect(data.meta.totalMatches).toBe(25);
  expect(data.meta.count).toBe(3);
  expect(data.results[0].sourceId.startsWith("00000014")).toBe(true);
});

test("search excludes missing, null, and invalid dates only when an age filter is used and never treats future dates as old", async () => {
  const missing = posting(secondId, { createdAt: undefined });
  const nullDate = posting("44444444-4444-4444-8444-444444444444", { createdAt: null });
  const invalid = posting("55555555-5555-4555-8555-555555555555", { createdAt: "not-a-date" });
  const future = posting("33333333-3333-4333-8333-333333333333", { createdAt: Date.UTC(2027, 0, 1) });
  const dependencies = { boards: [board], fetcher: async () => ({ status: 200, json: async () => [missing, nullDate, invalid, future] }), now: () => Date.UTC(2026, 8, 8) };
  const unfiltered = await search(defaults, dependencies);
  const filtered = await search({ ...defaults, jobage: 1 }, dependencies);
  expect(unfiltered.meta.unknownDates).toBe(3);
  expect(unfiltered.results).toHaveLength(4);
  expect(filtered.meta.unknownDates).toBe(3);
  expect(filtered.results).toHaveLength(1);
  expect(filtered.results[0].sourceId).toBe("33333333-3333-4333-8333-333333333333");
});

test("search skips malformed posting items and reports the count", async () => {
  const data = await search(defaults, {
    boards: [board],
    fetcher: async () => ({ status: 200, json: async () => [null, { id: "not-a-uuid" }, posting(secondId, { text: " " }), posting(firstId)] }),
  });
  expect(data.results).toHaveLength(1);
  expect(data.meta.malformedItems).toBe(3);
});

test("search reports a partial board failure and fails when every board fails", async () => {
  const partial = await search(defaults, {
    boards: [board, { token: "broken", company: "Broken Co" }],
    fetcher: async (url) => url.includes("broken") ? { status: 400, json: async () => ({}) } : { status: 200, json: async () => [posting(firstId)] },
    sleep: async () => {},
  });
  expect(partial.results).toHaveLength(1);
  expect(partial.meta.failedBoards).toEqual([{ board: "broken", code: "HTTP_ERROR", error: "Lever API returned HTTP 400" }]);
  await expect(search(defaults, { boards: [board], fetcher: async () => ({ status: 500, json: async () => ({}) }), sleep: async () => {} })).rejects.toBeInstanceOf(CliError);
});

test("a non-empty board with no normalized jobs is a schema failure, while mixed siblings continue", async () => {
  await expect(search(defaults, {
    boards: [board],
    fetcher: async () => ({ status: 200, json: async () => [posting(firstId, { text: " " })] }),
  })).rejects.toMatchObject({ code: "ALL_BOARDS_FAILED" });
});

test("search waits for Lever's one-second crawl delay between board requests", async () => {
  const waits: number[] = [];
  const data = await search(defaults, {
    boards: [board, { token: "other", company: "Other Co" }],
    fetcher: async (url) => ({ status: 200, json: async () => [posting(url.includes("other") ? secondId : firstId)] }),
    sleep: async (milliseconds) => { waits.push(milliseconds); },
  });
  expect(data.results).toHaveLength(2);
  expect(waits).toEqual([1_000]);
});

test("a non-array API response is an error, not an empty board", async () => {
  await expect(search(defaults, { boards: [board], fetcher: async () => ({ status: 200, json: async () => ({ results: [] }) }) })).rejects.toMatchObject({ code: "ALL_BOARDS_FAILED" });
});
