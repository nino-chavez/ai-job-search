import { describe, expect, test } from "bun:test"
import registry from "../../boards.json"
import { fetchDetail } from "../src/commands/detail.js"
import { SearchAllFailed, searchBoards } from "../src/commands/search.js"
import { descriptionToText, locations, normalizeDetailTarget, normalizeJob, requestJson, type Board, type Fetcher } from "../src/helpers.js"
import { parseJSON, runCLI, runLargeOutputFixture } from "./helpers.js"

const alpha: Board = { token: "alpha", company: "Alpha" }
const beta: Board = { token: "beta", company: "Beta" }
const fixture = {
  id: 101,
  title: "Principal Architect",
  updated_at: "2026-09-07T12:00:00Z",
  location: { name: "Austin, TX" },
  offices: [{ name: "Remote", location: "United States" }],
  absolute_url: "https://boards.greenhouse.io/alpha/jobs/101",
  content: "&lt;p&gt;Design <strong>platforms</strong>.&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Build tools&lt;/li&gt;&lt;/ul&gt;",
}

function response(body: unknown, status = 200): Response { return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }) }
function fetchFor(bodies: Record<string, Response>): Fetcher { return async (url) => bodies[new URL(url).pathname.split("/")[3]] ?? response({ error: "missing" }, 404) }

describe("normalization", () => {
  test("keeps composite identity, plain description, and secondary locations", () => {
    expect(normalizeJob(fixture, alpha)).toMatchObject({ id: "alpha:101", sourceId: "101", location: "Austin, TX · United States · Remote", dateType: "updated_at" })
    expect(normalizeJob(fixture, alpha)?.description).toBe("Design platforms.\n• Build tools")
  })

  test("uses first_published only for a retrieved detail", () => {
    const raw = { ...fixture, first_published: "2026-08-01T12:00:00Z" }
    expect(normalizeJob(raw, alpha)?.dateType).toBe("updated_at")
    expect(normalizeJob(raw, alpha, true)?.dateType).toBe("first_published")
  })

  test("drops malformed items and invalid dates instead of inventing values", () => {
    expect(normalizeJob(null, alpha)).toBeNull()
    expect(normalizeJob([], alpha)).toBeNull()
    expect(normalizeJob({ id: "x", title: "Broken" }, alpha)).toBeNull()
    expect(normalizeJob({ ...fixture, offices: { unexpected: true } }, alpha)?.location).toBe("Austin, TX")
    expect(locations(null)).toBeNull()
    expect(normalizeJob({ ...fixture, updated_at: "last Tuesday" }, alpha)).toMatchObject({ date: null, dateType: null })
  })

  test("removes encoded scripts and preserves readable paragraph breaks", () => {
    expect(descriptionToText("&lt;p&gt;Safe&lt;/p&gt;&lt;script&gt;bad()&lt;/script&gt;&lt;p&gt;Text&amp;nbsp;here&lt;/p&gt;")).toBe("Safe\nText here")
  })

  test("accepts only fixed Greenhouse URL shapes", () => {
    expect(normalizeDetailTarget("alpha:101")).toEqual({ board: "alpha", sourceId: "101" })
    expect(normalizeDetailTarget("https://job-boards.greenhouse.io/alpha/jobs/101")).toEqual({ board: "alpha", sourceId: "101" })
    expect(normalizeDetailTarget("101", "alpha")).toEqual({ board: "alpha", sourceId: "101" })
    expect(normalizeDetailTarget("https://boards.greenhouse.io@evil.test/alpha/jobs/101")).toBeNull()
    expect(normalizeDetailTarget("https://boards.greenhouse.io:443/alpha/jobs/101")).toBeNull()
    expect(normalizeDetailTarget("https://boards.greenhouse.io/../alpha/jobs/101")).toBeNull()
  })
})

describe("search", () => {
  test("finds query text in full descriptions, filters secondary locations, then pages before limiting", async () => {
    const jobs = Array.from({ length: 22 }, (_, index) => ({ ...fixture, id: index + 1, title: `Role ${index + 1}`, content: index === 20 ? "&lt;p&gt;Agentic workflow&lt;/p&gt;" : fixture.content }))
    jobs[20].offices = [{ name: "Chicago", location: "Illinois" }]
    const result = await searchBoards({ query: "agentic", location: "illinois", page: 1, limit: 1, format: "json" }, [alpha], fetchFor({ alpha: response({ jobs }) }))
    expect(result.meta.totalMatches).toBe(1)
    expect(result.results[0]?.id).toBe("alpha:21")
    const page = await searchBoards({ page: 2, limit: 1, format: "json" }, [alpha], fetchFor({ alpha: response({ jobs }) }))
    expect(page.meta.totalMatches).toBe(22)
    expect(page.results[0]?.sourceId).toBe("21")
  })

  test("excludes missing or invalid dates only when an age filter was requested", async () => {
    const jobs = [{ ...fixture, id: 1, updated_at: null }, { ...fixture, id: 2, updated_at: "invalid" }, { ...fixture, id: 3, updated_at: "2999-01-01T00:00:00Z" }]
    const all = await searchBoards({ page: 1, format: "json" }, [alpha], fetchFor({ alpha: response({ jobs }) }))
    expect(all.results).toHaveLength(3)
    const aged = await searchBoards({ page: 1, jobage: 1, format: "json" }, [alpha], fetchFor({ alpha: response({ jobs }) }))
    expect(aged.meta.unknownDates).toBe(2)
    expect(aged.results.map((job) => job.sourceId)).toEqual(["3"])
  })

  test("reports partial failures and rejects all-board failures", async () => {
    const partial = await searchBoards({ page: 1, format: "json" }, [alpha, beta], fetchFor({ alpha: response({ jobs: [fixture] }), beta: response({ error: "missing" }, 404) }))
    expect(partial.results).toHaveLength(1)
    expect(partial.meta.failedBoards).toHaveLength(1)
    await expect(searchBoards({ page: 1, format: "json" }, [alpha], fetchFor({ alpha: response({ error: "missing" }, 404) }))).rejects.toBeInstanceOf(SearchAllFailed)
  })

  test("skips malformed siblings but fails a nonempty response with no jobs", async () => {
    const partial = await searchBoards({ page: 1, format: "json" }, [alpha], fetchFor({ alpha: response({ jobs: [null, { ...fixture, offices: "not-an-array" }] }) }))
    expect(partial.results).toHaveLength(1)
    expect(partial.meta.malformedItems).toBe(1)
    try {
      await searchBoards({ page: 1, format: "json" }, [alpha], fetchFor({ alpha: response({ jobs: [null, [], { id: "bad" }] }) }))
      throw new Error("expected an all-board failure")
    } catch (error) {
      expect(error).toBeInstanceOf(SearchAllFailed)
      expect((error as SearchAllFailed).failedBoards[0]?.code).toBe("INVALID_RESPONSE")
    }
  })

  test("treats a missing jobs array as a board failure", async () => {
    await expect(searchBoards({ page: 1, format: "json" }, [alpha], fetchFor({ alpha: response({ nope: [] }) }))).rejects.toBeInstanceOf(SearchAllFailed)
  })
})

describe("HTTP behavior", () => {
  test("retries 429 and 5xx no more than six times", async () => {
    let calls = 0
    let pauses = 0
    await expect(requestJson("https://example.test", async () => { calls++; return response({ error: "busy" }, 503) }, async () => { pauses++ })).rejects.toThrow("HTTP 503")
    expect(calls).toBe(7)
    expect(pauses).toBe(6)
  })

  test("surfaces a timeout without retrying", async () => {
    let calls = 0
    await expect(requestJson("https://example.test", async () => { calls++; throw new DOMException("timed out", "TimeoutError") })).rejects.toThrow("timed out")
    expect(calls).toBe(1)
  })

  test("uses redirect:error for fixed API reads", async () => {
    let redirect: RequestRedirect | undefined
    await requestJson("https://example.test", async (_url, init) => { redirect = init?.redirect; return response({ ok: true }) })
    expect(redirect).toBe("error")
  })
})

describe("detail", () => {
  test("requires a registered board and requests only its fixed API URL", async () => {
    const calls: string[] = []
    const job = await fetchDetail("https://boards.greenhouse.io/alpha/jobs/101", undefined, [alpha], async (url) => { calls.push(url); return response({ ...fixture, first_published: "2026-08-01T12:00:00Z" }) })
    expect(calls[0]).toBe("https://boards-api.greenhouse.io/v1/boards/alpha/jobs/101?questions=true")
    expect(job?.dateType).toBe("first_published")
    await expect(fetchDetail("999", "unknown", [alpha], async () => response({}))).rejects.toThrow("Unknown board")
  })

  test("rejects mismatched or malformed detail payloads", async () => {
    await expect(fetchDetail("alpha:101", undefined, [alpha], async () => response({ ...fixture, id: 202 }))).rejects.toMatchObject({ code: "INVALID_RESPONSE" })
    await expect(fetchDetail("alpha:101", undefined, [alpha], async () => response({ id: 101 }))).rejects.toMatchObject({ code: "INVALID_RESPONSE" })
  })
})

describe("CLI validation", () => {
  test("drains stdout larger than a pipe buffer before the process exits", async () => {
    const result = await runLargeOutputFixture()
    expect(result.exitCode).toBe(0)
    expect(result.stderr).toBe("")
    expect(result.stdout.length).toBe(128 * 1024 + 123)
  })

  test("a missing command is a structured error", async () => {
    const result = await runCLI([])
    expect(result.exitCode).toBe(1)
    expect(result.stdout).toBe("")
    expect(JSON.parse(result.stderr).code).toBe("NO_COMMAND")
  })
  test("rejects unknown flags, bad enums, missing values, and bare detail ids without outputting errors to stdout", async () => {
    for (const args of [["search", "--nope", "x"], ["search", "--page", "0"], ["search", "--page", "1e3"], ["search", "--limit", "0x10"], ["search", "--jobage", "9007199254740992"], ["search", "--format", "yaml"], ["search", "--query"], ["search", "--query", "   "], ["detail", "123"], ["boards", "--board", "stripe"]]) {
      const result = await runCLI(args)
      expect(result.exitCode).toBe(1)
      expect(result.stdout).toBe("")
      expect(() => JSON.parse(result.stderr)).not.toThrow()
    }
  })

  test("shows help for every command", async () => {
    for (const command of ["search", "detail", "boards"]) {
      const result = await runCLI([command, "--help"])
      expect(result.exitCode).toBe(0)
      expect(result.stderr).toBe("")
      expect(result.stdout).toContain(command)
    }
  })

  test("lists boards as JSON without a network request", async () => {
    const data = parseJSON<{ boards: Board[] }>(await runCLI(["boards"]))
    expect(data.boards).toEqual(registry)
    expect(new Set(data.boards.map(board => board.token)).size).toBe(data.boards.length)
  })
})
