import { expect, test } from "bun:test"
import { jsonFetch, USER_AGENT } from "../src/helpers.js"

function mockFetch(fn: (url: string, init?: RequestInit) => Promise<Response>): typeof fetch { return fn as unknown as typeof fetch }
test("public GET uses honest UA and bounded request; retries only 429/5xx", async () => {
  const delays: number[] = []
  let calls = 0
  const result = await jsonFetch("openai", { random: () => 0, sleep: async ms => { delays.push(ms) }, fetcher: mockFetch(async (url, init) => {
    expect(url).toBe("https://api.ashbyhq.com/posting-api/job-board/openai?includeCompensation=true")
    expect(init?.headers).toMatchObject({ "User-Agent": USER_AGENT })
    expect(init?.signal).toBeInstanceOf(AbortSignal)
    expect(init?.redirect).toBe("error")
    return ++calls === 1 ? new Response("busy", { status: 429 }) : calls === 2 ? new Response("down", { status: 503 }) : Response.json({ jobs: [] })
  }) })
  expect(calls).toBe(3)
  expect(delays).toEqual([500, 1000])
  expect(result).toEqual({ jobs: [] })
})
test("exhausts after seven attempts", async () => {
  let calls = 0
  await expect(jsonFetch("openai", { sleep: async () => {}, fetcher: mockFetch(async () => { calls++; return new Response("", { status: 500 }) }) })).rejects.toThrow("after 7 attempts")
  expect(calls).toBe(7)
})
test("404 returns null; denied, malformed JSON and timeout fail without silent empty success", async () => {
  expect(await jsonFetch("missing", { fetcher: mockFetch(async () => new Response("", { status: 404 })) })).toBeNull()
  for (const code of [401, 403]) await expect(jsonFetch("openai", { fetcher: mockFetch(async () => new Response("", { status: code })) })).rejects.toThrow(`HTTP ${code}`)
  await expect(jsonFetch("openai", { fetcher: mockFetch(async () => new Response("bad")) })).rejects.toThrow("Invalid Ashby JSON")
  await expect(jsonFetch("openai", { fetcher: mockFetch(async () => { throw new DOMException("Timed out", "TimeoutError") }) })).rejects.toThrow("Timed out")
  await expect(jsonFetch("../private", { fetcher: mockFetch(async () => { throw new Error("should not fetch") }) })).rejects.toThrow("Invalid board token")
})
