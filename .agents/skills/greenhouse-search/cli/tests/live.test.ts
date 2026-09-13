import { expect, test } from "bun:test"
import { readBoards } from "../src/helpers.js"
import { searchBoards } from "../src/commands/search.js"
import { fetchDetail } from "../src/commands/detail.js"

// Local acceptance only; ordinary tests and CI never contact a portal.
test.skipIf(process.env.PORTAL_LIVE !== "1")("live Stripe search and detail", async () => {
  const board = readBoards().find(b => b.token === "stripe")!
  const data = await searchBoards({ query: "architect", page: 1, limit: 5, board, format: "json" }, [board])
  expect(data.results.length).toBeGreaterThan(0)
  expect(data.meta.failedBoards).toEqual([])
  const first = data.results[0]
  const detail = await fetchDetail(first.id, undefined, [board])
  expect(detail?.id).toBe(first.id)
  expect(detail?.company).toBe("Stripe")
  expect(detail?.description!.length).toBeGreaterThan(100)
}, 60000)
