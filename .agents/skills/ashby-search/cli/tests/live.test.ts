import { expect, test } from "bun:test"
import { detail } from "../src/commands/detail.js"
import { search } from "../src/commands/search.js"

// Explicit local acceptance only. Ordinary tests and hosted CI make no requests.
test.skipIf(process.env.PORTAL_LIVE !== "1")("live search and detail on OpenAI", async () => {
  const result = await search({ board: "openai", query: "architect", page: 1, limit: 5, format: "json" })
  expect(result.results.length).toBeGreaterThan(0)
  const first = result.results[0]
  expect(first.title).toBeTruthy()
  expect(first.company).toBe("OpenAI")
  const job = await detail({ id: first.id, format: "json" })
  expect(job.sourceId).toBe(first.sourceId)
  expect(job.description!.length).toBeGreaterThan(100)
}, 60000)
