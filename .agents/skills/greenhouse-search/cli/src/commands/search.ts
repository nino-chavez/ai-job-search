import { boardJobsUrl, isIsoDate, normalizeJob, RequestError, requestJson, type Board, type Fetcher, type Job } from "../helpers.js"

export interface SearchOpts {
  query?: string
  location?: string
  jobage?: number
  page: number
  limit?: number
  board?: Board
  format: "json" | "table" | "plain"
}

export interface SearchMeta {
  count: number
  page: number
  pageSize: 20
  totalMatches: number
  failedBoards: Array<{ board: string; code: string; error: string }>
  unknownDates: number
  malformedItems: number
}

export interface SearchResult { meta: SearchMeta; results: Job[] }

export async function searchBoards(opts: SearchOpts, boards: Board[], fetcher?: Fetcher): Promise<SearchResult> {
  const selected = opts.board ? [opts.board] : boards
  const matches: Job[] = []
  const failedBoards: SearchMeta["failedBoards"] = []
  let unknownDates = 0
  let malformedItems = 0
  for (const board of selected) {
    try {
      const body = await requestJson<{ jobs?: unknown }>(boardJobsUrl(board.token), fetcher)
      if (!body || !Array.isArray(body.jobs)) {
        throw new RequestError(body ? "API response is missing a jobs array" : "Board not found", body ? "INVALID_RESPONSE" : "NOT_FOUND")
      }
      let parseableItems = 0
      for (const raw of body.jobs) {
        const job = normalizeJob(raw, board)
        if (!job) { malformedItems++; continue }
        parseableItems++
        if (!matchesText(job, opts)) continue
        if (!job.date || !isIsoDate(job.date)) {
          unknownDates++
          if (opts.jobage !== undefined) continue
        } else if (opts.jobage !== undefined && !withinAge(job.date, opts.jobage)) {
          continue
        }
        matches.push(job)
      }
      if (body.jobs.length > 0 && parseableItems === 0) {
        throw new RequestError("API response contains no parseable job records", "INVALID_RESPONSE")
      }
    } catch (error) {
      failedBoards.push({
        board: board.token,
        code: error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : "BOARD_FAILED",
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }
  if (failedBoards.length === selected.length) throw new SearchAllFailed(failedBoards)
  const start = (opts.page - 1) * 20
  const page = matches.slice(start, start + 20)
  const results = opts.limit === undefined ? page : page.slice(0, opts.limit)
  return {
    meta: { count: results.length, page: opts.page, pageSize: 20, totalMatches: matches.length, failedBoards, unknownDates, malformedItems },
    results,
  }
}

export class SearchAllFailed extends Error {
  constructor(public readonly failedBoards: SearchMeta["failedBoards"]) {
    super("Every selected Greenhouse board failed")
  }
}

function matchesText(job: Job, opts: SearchOpts): boolean {
  const query = opts.query?.trim().toLocaleLowerCase()
  if (query && !`${job.title}\n${job.description ?? ""}`.toLocaleLowerCase().includes(query)) return false
  const location = opts.location?.trim().toLocaleLowerCase()
  return !location || (job.location?.toLocaleLowerCase().includes(location) ?? false)
}

function withinAge(date: string, days: number): boolean {
  const timestamp = Date.parse(date)
  if (timestamp > Date.now()) return true
  return timestamp >= Date.now() - days * 86_400_000
}

export function renderSearch(result: SearchResult, format: SearchOpts["format"]): string {
  if (format === "json") return JSON.stringify(result, null, 2)
  if (result.results.length === 0) return "No results."
  if (format === "plain") return result.results.map((job) => `${job.title}\n  ${job.company} · ${job.location ?? "—"} · ${job.date ?? "—"}\n  id: ${job.id}\n  ${job.url ?? "—"}`).join("\n\n")
  const header = "ID".padEnd(22) + " TITLE".padEnd(45) + " COMPANY".padEnd(18) + " LOCATION"
  const rows = result.results.map((job) => `${job.id.padEnd(22)} ${(job.title.slice(0, 43)).padEnd(44)} ${(job.company.slice(0, 16)).padEnd(17)} ${job.location ?? "—"}`)
  return [header, "-".repeat(header.length), ...rows].join("\n")
}
