import { describe, expect, test } from "bun:test"
import { search, type SearchOpts } from "../src/commands/search.js"
import { BOARD, ID, posting } from "./helpers.js"

const opts: SearchOpts = { query: "architect", page: 1, format: "json" }
const now = Date.parse("2026-09-08T12:00:00Z")
describe("public board search", () => {
  test("one GET per board; query covers full description and secondary location", async () => {
    const calls: string[] = []
    const result = await search({ ...opts, location: "NEW YORK" }, async token => { calls.push(token); return { jobs: [posting()] } }, [BOARD], now)
    expect(calls).toEqual([BOARD.token])
    expect(result.results[0]).toMatchObject({ id: `example:${ID}`, title: "Product Engineer", company: "Example Company", dateType: "last_published", date: "2026-09-07T12:00:00.000Z" })
    expect(result.meta.count).toBe(1)
  })
  test("unlisted and missing-listing-status postings never enter discovery", async () => {
    const result = await search(opts, async () => ({ jobs: [posting({ isListed: false }), posting({ isListed: null }), posting()] }), [BOARD], now)
    expect(result.results).toHaveLength(1)
    expect(result.meta.skippedInvalidJobs).toBe(1)
  })
  test("age distinguishes old, missing, invalid, and future dates", async () => {
    const payload = { jobs: [posting(), posting({ publishedAt: null }), posting({ publishedAt: "yesterday" }), posting({ publishedAt: "2020-01-01T00:00:00Z" }), posting({ publishedAt: "2026-09-09T00:00:00Z" })] }
    const all = await search(opts, async () => payload, [BOARD], now)
    expect(all.results).toHaveLength(5)
    expect(all.meta.unknownDates).toBe(2)
    const recent = await search({ ...opts, jobage: 1 }, async () => payload, [BOARD], now)
    expect(recent.results).toHaveLength(2)
    expect(recent.meta.unknownDates).toBe(2)
  })
  test("limit caps a fixed page rather than changing page boundaries", async () => {
    const payload = { jobs: Array.from({ length: 45 }, (_, n) => posting({ title: `Architect ${n}` })) }
    const result = await search({ ...opts, page: 2, limit: 5 }, async () => payload, [BOARD], now)
    expect(result.results.map(j => j.title)).toEqual([20,21,22,23,24].map(n => `Architect ${n}`))
    expect(result.meta).toMatchObject({ count: 5, page: 2, pageSize: 20, totalMatches: 45 })
    expect((await search({ ...opts, page: 4 }, async () => payload, [BOARD], now)).results).toEqual([])
  })
  test("reports partial board failure instead of presenting a complete search", async () => {
    const result = await search(opts, async token => token === "example" ? { jobs: [posting(), null, { id: "broken" }] } : null, [BOARD, { token: "gone", company: "Gone" }], now)
    expect(result.meta.failedBoards).toEqual([{ board: "gone", code: "NOT_FOUND", error: "Company board not found" }])
    expect(result.meta.skippedInvalidJobs).toBe(2)
    expect(result.results).toHaveLength(1)
  })
  test("malformed top-level schema and all-board outages fail", async () => {
    for (const payload of [null, {}, { jobs: null }, { jobs: "bad" }, { jobs: [null, {}] }, { jobs: [posting({ isListed: undefined })] }]) {
      await expect(search(opts, async () => payload, [BOARD], now)).rejects.toThrow("All Ashby boards failed")
    }
    await expect(search(opts, async () => { throw new Error("timeout") }, [BOARD], now)).rejects.toThrow("timeout")
  })
  test("empty live board is a valid empty search; missing registry fails", async () => {
    expect((await search(opts, async () => ({ jobs: [] }), [BOARD], now)).results).toEqual([])
    await expect(search(opts, async () => ({ jobs: [] }), [], now)).rejects.toThrow("No company boards")
  })
})
