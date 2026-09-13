import { renderBoards } from "./commands/boards.js"
import { DetailInputError, fetchDetail, renderDetail } from "./commands/detail.js"
import { renderSearch, SearchAllFailed, searchBoards } from "./commands/search.js"
import { isRegisteredBoard, readBoards, writeError } from "./helpers.js"

type Format = "json" | "table" | "plain"
type Flags = Record<string, string | true>

const HELP = `greenhouse-search

  search [--query TEXT] [--location TEXT] [--jobage DAYS] [--page N] [--limit N] [--board TOKEN] [--format json|table|plain]
  detail <token:id|url|id> [--board TOKEN] [--format json|plain]
  boards [--format json|table|plain]

Searches the verified Greenhouse boards in boards.json. Search pages contain 20 results.
Use a composite id from search for detail, or use a numeric id with --board.`

function parse(argv: string[]): { positionals: string[]; flags: Flags } | Error {
  const flags: Flags = {}
  const positionals: string[] = []
  const aliases: Record<string, string> = { q: "query", l: "location", n: "limit" }
  const known = new Set(["query", "location", "jobage", "page", "limit", "board", "format"])
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index]
    if (arg === "--") return new Error("Unexpected arguments after --")
    if (!arg.startsWith("-") || arg === "-") { positionals.push(arg); continue }
    const raw = arg.startsWith("--") ? arg.slice(2) : aliases[arg.slice(1)]
    if (!raw || !known.has(raw)) return new Error(`Unknown flag ${arg}`)
    if (flags[raw] !== undefined) return new Error(`Flag ${arg} was passed more than once`)
    const value = argv[++index]
    if (!value || value.startsWith("-") || !value.trim()) return new Error(`Flag ${arg} requires a non-blank value`)
    flags[raw] = value
  }
  return { positionals, flags }
}

function integer(raw: string | true | undefined, name: string): number | undefined | Error {
  if (raw === undefined) return undefined
  if (typeof raw !== "string" || !/^[1-9]\d*$/.test(raw)) return new Error(`--${name} must be positive decimal digits without spaces or notation`)
  const value = Number(raw)
  return Number.isSafeInteger(value) ? value : new Error(`--${name} must be a safe whole number`)
}

function format(raw: string | true | undefined, allowed: Format[]): Format | Error {
  const value = raw ?? "json"
  return typeof value === "string" && allowed.includes(value as Format) ? value as Format : new Error(`--format must be one of: ${allowed.join(", ")}`)
}

function stringFlag(flags: Flags, key: string): string | undefined {
  return typeof flags[key] === "string" ? flags[key] : undefined
}

export async function main(argv = process.argv.slice(2)): Promise<number> {
  if (!argv.length) { writeError("A command is required; see --help", "NO_COMMAND"); return 1 }
  if (argv.length === 1 && (argv[0] === "--help" || argv[0] === "-h")) { process.stdout.write(HELP + "\n"); return 0 }
  const command = argv[0]
  if (!(["search", "detail", "boards"] as string[]).includes(command)) { writeError(`Unknown command "${command}"`, "BAD_COMMAND"); return 1 }
  if (argv.slice(1).some((arg) => arg === "--help" || arg === "-h")) { process.stdout.write(HELP + "\n"); return 0 }
  const parsed = parse(argv.slice(1))
  if (parsed instanceof Error) { writeError(parsed.message, "BAD_ARGUMENT"); return 1 }
  const { flags, positionals } = parsed
  const boards = readBoards()

  if (command === "boards") {
    if (positionals.length) { writeError("boards does not accept arguments", "UNEXPECTED_ARGUMENT"); return 1 }
    if (Object.keys(flags).some((flag) => flag !== "format")) { writeError("boards accepts only --format", "BAD_ARGUMENT"); return 1 }
    const output = format(flags.format, ["json", "table", "plain"])
    if (output instanceof Error) { writeError(output.message, "BAD_ARGUMENT"); return 1 }
    process.stdout.write(renderBoards(boards, output) + "\n")
    return 0
  }

  if (command === "search") {
    if (positionals.length) { writeError("search does not accept positional arguments", "UNEXPECTED_ARGUMENT"); return 1 }
    const page = integer(flags.page, "page")
    const limit = integer(flags.limit, "limit")
    const jobage = integer(flags.jobage, "jobage")
    const output = format(flags.format, ["json", "table", "plain"])
    if (page instanceof Error || limit instanceof Error || jobage instanceof Error || output instanceof Error) { writeError((page instanceof Error ? page : limit instanceof Error ? limit : jobage instanceof Error ? jobage : output as Error).message, "BAD_ARGUMENT"); return 1 }
    const token = stringFlag(flags, "board")?.toLowerCase()
    const board = token ? isRegisteredBoard(token, boards) : undefined
    if (token && !board) { writeError(`Unknown board "${token}". Add its verified token to boards.json before searching it.`, "UNKNOWN_BOARD"); return 1 }
    try {
      const result = await searchBoards({ query: stringFlag(flags, "query"), location: stringFlag(flags, "location"), jobage, page: page ?? 1, limit, board, format: output }, boards)
      process.stdout.write(renderSearch(result, output) + "\n")
      if (result.meta.failedBoards.length) writeError(JSON.stringify(result.meta.failedBoards), "PARTIAL_FAILURE")
      if (result.meta.malformedItems) writeError(`${result.meta.malformedItems} malformed job records were skipped`, "MALFORMED_ITEMS")
      if (result.meta.unknownDates && jobage !== undefined) writeError(`${result.meta.unknownDates} matching jobs had no valid updated_at timestamp and were excluded by --jobage`, "UNKNOWN_DATES")
      return 0
    } catch (error) {
      if (error instanceof SearchAllFailed) { writeError(JSON.stringify({ failedBoards: error.failedBoards }), "ALL_BOARDS_FAILED"); return 1 }
      writeError(error instanceof Error ? error.message : String(error), "SEARCH_FAILED")
      return 1
    }
  }

  if (positionals.length !== 1) { writeError("detail requires exactly one <id|url> argument", positionals.length ? "UNEXPECTED_ARGUMENT" : "NO_ID"); return 1 }
  if (Object.keys(flags).some((flag) => flag !== "format" && flag !== "board")) { writeError("detail accepts only --board and --format", "BAD_ARGUMENT"); return 1 }
  const output = format(flags.format, ["json", "plain"])
  if (output instanceof Error) { writeError(output.message, "BAD_ARGUMENT"); return 1 }
  if (output === "table") { writeError("--format table is not available for detail", "BAD_ARGUMENT"); return 1 }
  try {
    const job = await fetchDetail(positionals[0], stringFlag(flags, "board")?.toLowerCase(), boards)
    if (!job) { writeError("Job not found", "NOT_FOUND"); return 1 }
    process.stdout.write(renderDetail(job, output) + "\n")
    return 0
  } catch (error) {
    if (error instanceof DetailInputError) { writeError(error.message, error.code); return 1 }
    writeError(error instanceof Error ? error.message : String(error), "DETAIL_FAILED")
    return 1
  }
}

/**
 * Set the exit status without forcing process termination. `process.exit()` can
 * drop buffered stdout when JSON is larger than the pipe buffer; Bun drains the
 * streams naturally when only `exitCode` is set.
 */
export async function finish(run: () => Promise<number>): Promise<void> {
  try {
    process.exitCode = await run()
  } catch (error) {
    writeError(error instanceof Error ? error.message : String(error), "INTERNAL_ERROR")
    process.exitCode = 1
  }
}

if (import.meta.main) await finish(() => main())
