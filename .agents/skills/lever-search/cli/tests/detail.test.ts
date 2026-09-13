import { expect, test } from "bun:test";
import { detail, parseDetailTarget } from "../src/commands/detail.js";
import { board, firstId, posting } from "./fixtures.js";

test("detail accepts a composite ID and parses safe public Lever URLs without fetching the URL", async () => {
  expect(parseDetailTarget(`example:${firstId}`)).toEqual({ board: "example", sourceId: firstId });
  expect(parseDetailTarget(`https://jobs.lever.co/example/${firstId}`)).toEqual({ board: "example", sourceId: firstId });
  expect(parseDetailTarget(`https://jobs.lever.co@example.invalid/example/${firstId}`)).toBeNull();
  expect(parseDetailTarget(`https://jobs.lever.co:443/example/${firstId}`)).toBeNull();
  expect(parseDetailTarget(`https://jobs.lever.co/example/../${firstId}`)).toBeNull();
  expect(parseDetailTarget(`https://evil.example/example/${firstId}`)).toBeNull();
  const job = await detail({ id: `https://jobs.lever.co/example/${firstId}`, board: null, format: "json" }, {
    boards: [board],
    fetcher: async (url) => {
      expect(url).toBe(`https://api.lever.co/v0/postings/example/${firstId}?mode=json`);
      return { status: 200, json: async () => posting(firstId, { description: "<p>Hello &amp; welcome</p><script>ignore()</script>" }) };
    },
  });
  expect(job.description).toBe("Hello & welcome");
});

test("detail combines per-field fallbacks and lists once", async () => {
  const job = await detail({ id: `example:${firstId}`, board: null, format: "json" }, {
    boards: [board],
    fetcher: async () => ({
      status: 200,
      json: async () => posting(firstId, {
        openingPlain: "Plain opening\n\nSecond paragraph",
        descriptionBodyPlain: "",
        descriptionBody: "<p>HTML body</p>",
        lists: [{ text: "Requirements", content: "<li>TypeScript</li>" }],
      }),
    }),
  });
  expect(job.description).toBe("Plain opening\n\nSecond paragraph\n\nHTML body\n\nRequirements\n- TypeScript");
  expect(job.lists).toEqual([{ title: "Requirements", content: "- TypeScript" }]);
});

test("detail requires --board for bare IDs and rejects conflicts", async () => {
  await expect(detail({ id: firstId, board: null, format: "json" }, { boards: [board] })).rejects.toMatchObject({ code: "BOARD_REQUIRED" });
  await expect(detail({ id: `example:${firstId}`, board: "other", format: "json" }, { boards: [board] })).rejects.toMatchObject({ code: "CONFLICTING_BOARD" });
});

test("detail rejects a response for a different posting UUID", async () => {
  await expect(detail({ id: `example:${firstId}`, board: null, format: "json" }, {
    boards: [board],
    fetcher: async () => ({ status: 200, json: async () => posting("22222222-2222-4222-8222-222222222222") }),
  })).rejects.toMatchObject({ code: "DETAIL_ID_MISMATCH" });
});
