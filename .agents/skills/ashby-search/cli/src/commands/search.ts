import { BOARDS, CLIError, PAGE_SIZE, errorCode, errorText, jsonFetch, parseBoard, renderJobs, selectBoards, writeError, type Board, type BoardLoader, type Job } from "../helpers.js"

export interface SearchOpts { query?: string; location?: string; jobage?: number; page: number; limit?: number; format: "json" | "table" | "plain"; board?: string }
export async function search(opts: SearchOpts, load: BoardLoader = jsonFetch, boards: Board[] = BOARDS, now = Date.now()) {
  const selected = selectBoards(opts.board, boards)
  if (!selected.length) throw new CLIError("No company boards configured", "NO_BOARDS")
  const failedBoards: { board: string; code: string; error: string }[] = []
  let skippedInvalidJobs = 0
  const jobs: Job[] = []
  for (const board of selected) {
    try {
      const payload = await load(board.token)
      if (payload === null) throw new CLIError("Company board not found", "NOT_FOUND")
      const parsed = parseBoard(payload, board)
      skippedInvalidJobs += parsed.skippedInvalidJobs
      jobs.push(...parsed.jobs.filter(j => j.isListed === true))
    } catch (e) { failedBoards.push({ board: board.token, code: errorCode(e, "FETCH_FAILED"), error: errorText(e) }) }
  }
  if (failedBoards.length === selected.length) throw new CLIError(`All Ashby boards failed: ${JSON.stringify(failedBoards)}`, "SEARCH_FAILED")
  const query = opts.query?.toLowerCase(), location = opts.location?.toLowerCase()
  const matching = jobs.filter(j => (!query || `${j.title}\n${j.description ?? ""}`.toLowerCase().includes(query)) && (!location || (j.location ?? "").toLowerCase().includes(location)))
  const unknownDates = matching.filter(j => j.date === null).length
  const dated = opts.jobage === undefined ? matching : matching.filter(j => j.date !== null && Date.parse(j.date) >= now - opts.jobage! * 86400000)
  const start = (opts.page - 1) * PAGE_SIZE
  const results = dated.slice(start, start + PAGE_SIZE).slice(0, opts.limit ?? PAGE_SIZE)
  return { meta: { count: results.length, page: opts.page, pageSize: PAGE_SIZE, totalMatches: dated.length, failedBoards, unknownDates, skippedInvalidJobs }, results }
}

export async function runSearch(opts: SearchOpts): Promise<number> {
  try {
    const result = await search(opts)
    if (result.meta.failedBoards.length) writeError(`Partial results: ${JSON.stringify(result.meta.failedBoards)}`, "PARTIAL_RESULTS")
    if (result.meta.skippedInvalidJobs) writeError(`Skipped ${result.meta.skippedInvalidJobs} malformed posting(s)`, "INVALID_POSTINGS")
    if (opts.jobage !== undefined && result.meta.unknownDates) writeError(`Excluded ${result.meta.unknownDates} matching posting(s) with unknown publication dates`, "UNKNOWN_DATES")
    process.stdout.write((opts.format === "json" ? JSON.stringify(result, null, 2) : renderJobs(result.results, opts.format)) + "\n")
    return 0
  } catch (e) { writeError(errorText(e), errorCode(e, "SEARCH_FAILED")); return 1 }
}
