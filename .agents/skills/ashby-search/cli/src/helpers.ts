import registry from "../../boards.json"

export interface Board { token: string; company: string }
export const BOARDS: Board[] = registry
export const PAGE_SIZE = 20
export const USER_AGENT = "Mozilla/5.0 (compatible; ashby-search-cli/1.0)"
const API_BASE = "https://api.ashbyhq.com/posting-api/job-board/"
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export class CLIError extends Error {
  constructor(message: string, public code: string) { super(message) }
}
export function writeError(error: string, code: string): void {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
}
export function errorText(e: unknown): string { return e instanceof Error ? e.message : String(e) }
export function errorCode(e: unknown, fallback: string): string { return e instanceof CLIError ? e.code : fallback }

export function selectBoards(token?: string, boards: Board[] = BOARDS): Board[] {
  if (token === undefined) return boards
  const found = boards.find(b => b.token === token)
  if (!found) throw new CLIError(`Unknown board '${token}'. Add its verified token and company to ashby-search/boards.json first.`, "UNKNOWN_BOARD")
  return [found]
}

export interface FetchDeps {
  fetcher?: typeof fetch
  sleep?: (ms: number) => Promise<void>
  random?: () => number
}

/** Official public read API. No posting-body URL is fetched. */
export async function jsonFetch(token: string, deps: FetchDeps = {}): Promise<unknown | null> {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(token)) throw new CLIError("Invalid board token", "BAD_BOARD")
  const fetcher = deps.fetcher ?? fetch
  const sleep = deps.sleep ?? (ms => new Promise(resolve => setTimeout(resolve, ms)))
  let delay = 500
  for (let attempt = 0; attempt <= 6; attempt++) {
    const response = await fetcher(API_BASE + encodeURIComponent(token) + "?includeCompensation=true", {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    })
    if (response.status === 429 || response.status >= 500) {
      await response.body?.cancel()
      if (attempt === 6) throw new CLIError(`Ashby request failed: HTTP ${response.status} after 7 attempts`, "HTTP_ERROR")
      await sleep(delay + Math.floor((deps.random ?? Math.random)() * 500))
      delay = Math.min(delay * 2, 8000)
      continue
    }
    if (response.status === 404) { await response.body?.cancel(); return null }
    if (!response.ok) { await response.body?.cancel(); throw new CLIError(`Ashby request failed: HTTP ${response.status}`, "HTTP_ERROR") }
    try { return await response.json() }
    catch (e) { throw new CLIError(`Invalid Ashby JSON: ${errorText(e)}`, "INVALID_RESPONSE") }
  }
  throw new CLIError("Ashby request exhausted retries", "HTTP_ERROR")
}

const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value)
const text = (value: unknown): string | null => typeof value === "string" && value.trim() ? value.trim() : null
export function htmlToText(html: string): string {
  const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", bull: "•" }
  return html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<br\s*\/?>|<\/(?:p|div|li|ul|ol|h[1-6])\s*>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "- ").replace(/<[^>]+>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, name: string) => {
      if (!name.startsWith("#")) return entities[name.toLowerCase()] ?? match
      const point = name[1]?.toLowerCase() === "x" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10)
      return point >= 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff) ? String.fromCodePoint(point) : ""
    }).replace(/[\t \r]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim()
}
export function normalizeDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(value)) return null
  const time = Date.parse(value)
  return Number.isFinite(time) ? new Date(time).toISOString() : null
}

export interface Job {
  id: string; sourceId: string; board: string; title: string; company: string
  location: string | null; date: string | null; dateType: "last_published"; url: string
  description: string | null; employmentType: string | null; department: string | null
  applyUrl: string | null; isListed: boolean | null; isRemote: boolean | null
  workplaceType: string | null; compensation: Record<string, unknown> | null; deadline: null
}

export function normalizeTarget(input: string, boardToken?: string, boards: Board[] = BOARDS): { board: Board; sourceId: string } {
  let token: string | undefined, sourceId: string | undefined
  if (input.startsWith("https://")) {
    let url: URL
    try { url = new URL(input) } catch { throw new CLIError("Invalid posting URL", "BAD_ID") }
    if (url.hostname !== "jobs.ashbyhq.com" || url.username || url.password || url.port || /%|\\|\/\.\.?\//.test(input)) {
      throw new CLIError("Use a public https://jobs.ashbyhq.com/<board>/<uuid> URL", "BAD_ID")
    }
    const parts = url.pathname.replace(/\/$/, "").split("/").slice(1)
    if (parts.length !== 2 && !(parts.length === 3 && parts[2] === "application")) throw new CLIError("Invalid Ashby posting path", "BAD_ID")
    ;[token, sourceId] = parts
  } else if (input.includes(":")) {
    const parts = input.split(":")
    if (parts.length !== 2) throw new CLIError("Expected <board>:<uuid>", "BAD_ID")
    ;[token, sourceId] = parts
  } else { token = boardToken; sourceId = input }
  if (!sourceId || !UUID.test(sourceId)) throw new CLIError("Expected a job UUID, <board>:<uuid>, or public Ashby posting URL", "BAD_ID")
  if (!token) throw new CLIError("A bare job UUID needs --board <token>; use the composite id returned by search instead.", "NO_BOARD")
  if (boardToken && token !== boardToken) throw new CLIError("--board conflicts with the posting's board", "BOARD_CONFLICT")
  return { board: selectBoards(token, boards)[0], sourceId: sourceId.toLowerCase() }
}

export function parseBoard(payload: unknown, board: Board): { jobs: Job[]; skippedInvalidJobs: number } {
  if (!record(payload) || !Array.isArray(payload.jobs)) throw new CLIError(`Board ${board.token} did not return a jobs array`, "INVALID_RESPONSE")
  const jobs: Job[] = []
  let skippedInvalidJobs = 0
  for (const raw of payload.jobs) {
    if (!record(raw) || !text(raw.title) || typeof raw.id !== "string" || !UUID.test(raw.id) || typeof raw.isListed !== "boolean") { skippedInvalidJobs++; continue }
    const sourceId = raw.id.toLowerCase()
    const canonicalUrl = `https://jobs.ashbyhq.com/${board.token}/${sourceId}`
    // The list is the source of IDs; arbitrary URLs from fields never become requests.
    if (raw.jobUrl !== undefined && raw.jobUrl !== null) {
      try {
        if (typeof raw.jobUrl !== "string" || normalizeTarget(raw.jobUrl, board.token, [board]).sourceId !== sourceId) { skippedInvalidJobs++; continue }
      } catch { skippedInvalidJobs++; continue }
    }
    const locations = [text(raw.location), ...(Array.isArray(raw.secondaryLocations) ? raw.secondaryLocations.map(l => record(l) ? text(l.location) : null) : [])].filter((l): l is string => l !== null)
    const description = text(raw.descriptionPlain) ?? (typeof raw.descriptionHtml === "string" ? htmlToText(raw.descriptionHtml) || null : null)
    let applyUrl: string | null = null
    if (typeof raw.applyUrl === "string") {
      try { if (normalizeTarget(raw.applyUrl, board.token, [board]).sourceId === sourceId) applyUrl = raw.applyUrl } catch { /* unknown apply links stay absent */ }
    }
    jobs.push({
      id: `${board.token}:${sourceId}`,
      sourceId,
      board: board.token,
      title: text(raw.title)!,
      company: board.company,
      location: [...new Set(locations)].join("; ") || null,
      date: normalizeDate(raw.publishedAt),
      dateType: "last_published",
      url: canonicalUrl,
      description,
      employmentType: text(raw.employmentType),
      department: text(raw.department),
      applyUrl,
      isListed: typeof raw.isListed === "boolean" ? raw.isListed : null,
      isRemote: typeof raw.isRemote === "boolean" ? raw.isRemote : null,
      workplaceType: text(raw.workplaceType),
      compensation: record(raw.compensation) ? raw.compensation : null,
      deadline: null,
    })
  }
  if (payload.jobs.length && !jobs.length) throw new CLIError(`Board ${board.token} returned no parseable postings in a non-empty jobs array`, "INVALID_RESPONSE")
  return { jobs, skippedInvalidJobs }
}

export type BoardLoader = (token: string) => Promise<unknown | null>
export function renderJobs(jobs: Job[], format: "table" | "plain"): string {
  if (!jobs.length) return "No results."
  if (format === "plain") return jobs.map(j => `${j.title}\n  ${j.company} | ${j.location ?? "Unknown location"}\n  Last published: ${j.date ?? "unknown"}\n  id: ${j.id}\n  ${j.url}`).join("\n\n")
  return ["TITLE | COMPANY | LOCATION | LAST PUBLISHED | ID", ...jobs.map(j => `${j.title} | ${j.company} | ${j.location ?? "unknown"} | ${j.date ?? "unknown"} | ${j.id}`)].join("\n")
}
