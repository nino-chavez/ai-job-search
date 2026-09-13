import { expect, test } from "bun:test";
import boards from "../../boards.json";
import { search } from "../src/commands/search.js";
import { detail } from "../src/commands/detail.js";

// Local acceptance only; ordinary tests and CI never contact a portal.
test.skipIf(process.env.PORTAL_LIVE !== "1")("live Tekton search and detail", async () => {
  const data = await search({ query: "architect", location: null, jobage: null, page: 1, limit: 5, format: "json", board: "tekton" }, { boards });
  expect(data.results.length).toBeGreaterThan(0);
  expect(data.meta.failedBoards).toEqual([]);
  const first = data.results[0];
  const job = await detail({ id: first.id, board: null, format: "json" }, { boards });
  expect(job.id).toBe(first.id);
  expect(job.company).toBe("Tekton");
  expect(job.description!.length).toBeGreaterThan(100);
}, 60000);
