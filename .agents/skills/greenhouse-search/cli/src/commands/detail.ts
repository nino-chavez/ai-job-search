import { detailUrl, isRegisteredBoard, normalizeDetailTarget, normalizeJob, requestJson, type Board, type Fetcher, type Job } from "../helpers.js"

export async function fetchDetail(input: string, boardFlag: string | undefined, boards: Board[], fetcher?: Fetcher): Promise<Job | null> {
  const target = normalizeDetailTarget(input, boardFlag)
  if (!target) throw new DetailInputError("Pass a composite id such as stripe:8172508, a supported Greenhouse URL, or a numeric id with --board <token>", "BAD_ID")
  const board = isRegisteredBoard(target.board, boards)
  if (!board) throw new DetailInputError(`Unknown board "${target.board}". Add its verified token to boards.json before searching it.`, "UNKNOWN_BOARD")
  const raw = await requestJson<unknown>(detailUrl(board.token, target.sourceId), fetcher)
  if (!raw) return null
  const job = normalizeJob(raw, board, true)
  if (!job) throw new DetailInputError("Detail response is missing a valid numeric id and title", "INVALID_RESPONSE")
  if (job.sourceId !== target.sourceId) throw new DetailInputError("Detail response job id does not match the requested job", "INVALID_RESPONSE")
  return job
}

export class DetailInputError extends Error {
  constructor(message: string, public readonly code: string) { super(message) }
}

export function renderDetail(job: Job, format: "json" | "plain"): string {
  if (format === "json") return JSON.stringify(job, null, 2)
  return [job.title, `${job.company} · ${job.location ?? "—"}`, job.date ? `Date (${job.dateType}): ${job.date}` : "Date: —", "", job.description ?? "(no description)", "", `URL: ${job.url ?? "—"}`].join("\n")
}
