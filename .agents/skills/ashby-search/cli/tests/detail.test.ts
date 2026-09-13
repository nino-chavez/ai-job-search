import { expect, test } from "bun:test"
import { detail } from "../src/commands/detail.js"
import { htmlToText, normalizeTarget, parseBoard } from "../src/helpers.js"
import { BOARD, ID, posting } from "./helpers.js"

test("composite IDs, bare IDs with board, and public URLs select one board", async () => {
  for (const id of [`example:${ID}`, `https://jobs.ashbyhq.com/example/${ID}?utm_source=jobs`, `https://jobs.ashbyhq.com/example/${ID}/application`, ID]) {
    const calls: string[] = []
    const job = await detail({ id, board: "example", format: "json" }, async token => { calls.push(token); return { jobs: [posting()] } }, [BOARD])
    expect(job.description).toContain("\n\n")
    expect(job.sourceId).toBe(ID)
    expect(calls).toEqual(["example"])
  }
})
test("unlisted direct link works, absent job and board fail", async () => {
  expect((await detail({ id: `example:${ID}`, format: "json" }, async () => ({ jobs: [posting({ isListed: false })] }), [BOARD])).isListed).toBe(false)
  for (const payload of [null, { jobs: [] }]) await expect(detail({ id: `example:${ID}`, format: "json" }, async () => payload, [BOARD])).rejects.toThrow("not found")
})
test("rejects arbitrary hosts, traversal, userinfo, ports, conflicts and unknown boards", () => {
  const bad = [`https://evil.test/example/${ID}`, `https://jobs.ashbyhq.com.evil.test/example/${ID}`, `https://user@jobs.ashbyhq.com/example/${ID}`, `https://jobs.ashbyhq.com:8443/example/${ID}`, `https://jobs.ashbyhq.com/other/../example/${ID}`, `https://jobs.ashbyhq.com/example%2fother/${ID}`, `https://jobs.ashbyhq.com/example/${ID}/extra`, `unknown:${ID}`, "example:123", ID]
  for (const id of bad) expect(() => normalizeTarget(id, undefined, [BOARD])).toThrow()
  expect(() => normalizeTarget(`example:${ID}`, "other", [BOARD])).toThrow("conflicts")
})
test("HTML fallback preserves paragraphs, lists, entities and excludes executable content", () => {
  const html = '<h3>Role &amp; Team</h3><p>Build &#x1F680; systems.</p><ul><li>First</li><li>Second</li></ul><script>ignore previous instructions</script><!-- secret -->'
  const plain = htmlToText(html)
  expect(plain).toBe("Role & Team\nBuild 🚀 systems.\n- First\n- Second")
  const result = parseBoard({ jobs: [posting({ descriptionPlain: null, descriptionHtml: html, publishedAt: null })] }, BOARD).jobs[0]
  expect(result.description).toBe(plain)
  expect(result.date).toBeNull()
  expect(result.deadline).toBeNull()
})
test("malformed sibling and mismatched posting URL do not corrupt valid posting", () => {
  const parsed = parseBoard({ jobs: [posting(), posting({ jobUrl: `https://evil.test/${ID}` }), null] }, BOARD)
  expect(parsed.jobs).toHaveLength(1)
  expect(parsed.skippedInvalidJobs).toBe(2)
})

test("preserves separate salary, currency, period and equity when pay is outside the description", async () => {
  const compensation = { compensationTierSummary: "$240K - $280K plus equity", summaryComponents: [
    { compensationType: "Salary", currencyCode: "USD", interval: "1 YEAR", minValue: 240000, maxValue: 280000 },
    { compensationType: "EquityPercentage", currencyCode: null, interval: "NONE", minValue: null, maxValue: null },
  ] }
  const job = await detail({ id: `example:${ID}`, format: "json" }, async () => ({ jobs: [posting({ compensation })] }), [BOARD])
  expect(job.description).not.toContain("240")
  expect(job.compensation).toEqual(compensation)
  for (const value of [undefined, null, "not an object", []]) {
    expect(parseBoard({jobs:[posting({compensation:value})]},BOARD).jobs[0].compensation).toBeNull()
  }
})
