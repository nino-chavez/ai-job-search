import { BOARDS, CLIError, errorCode, errorText, jsonFetch, normalizeTarget, parseBoard, writeError, type Board, type BoardLoader } from "../helpers.js"

export interface DetailOpts { id: string; board?: string; format: "json" | "plain" }
export async function detail(opts: DetailOpts, load: BoardLoader = jsonFetch, boards: Board[] = BOARDS) {
  const target = normalizeTarget(opts.id, opts.board, boards)
  const payload = await load(target.board.token)
  if (payload === null) throw new CLIError("Company board not found", "NOT_FOUND")
  const job = parseBoard(payload, target.board).jobs.find(j => j.sourceId === target.sourceId)
  if (!job) throw new CLIError("Job not found in the current published board", "NOT_FOUND")
  return job
}

export async function runDetail(opts: DetailOpts): Promise<number> {
  try {
    const job = await detail(opts)
    process.stdout.write((opts.format === "json" ? JSON.stringify(job, null, 2) : [job.title, `${job.company} | ${job.location ?? "Unknown location"}`, `Last published: ${job.date ?? "unknown"}`, `Employment: ${job.employmentType ?? "unknown"}`, `Compensation (source): ${typeof job.compensation?.compensationTierSummary === "string" ? job.compensation.compensationTierSummary : "not supplied"}`, "", job.description ?? "(No description supplied)", "", `URL: ${job.url}`].join("\n")) + "\n")
    return 0
  } catch (e) { writeError(errorText(e), errorCode(e, "DETAIL_FAILED")); return 1 }
}
