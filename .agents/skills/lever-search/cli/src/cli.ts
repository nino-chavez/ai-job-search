import boardsData from "../../boards.json" with { type: "json" };
import { runBoards } from "./commands/boards.js";
import { runDetail } from "./commands/detail.js";
import { runSearch, type SearchOptions } from "./commands/search.js";
import type { Board, Format } from "./helpers.js";
import { CliError, writeError } from "./helpers.js";

const boards = boardsData as Board[];

const help = `Lever public-postings search

Usage:
  bun run src/cli.ts search [flags]
  bun run src/cli.ts detail <board:uuid|https://jobs.lever.co/board/uuid|uuid> [--board token] [--format json|plain]
  bun run src/cli.ts boards [--format json|table|plain]

Search flags:
  -q, --query <text>       Literal substring in title or full description
  -l, --location <text>    Literal substring in Lever primary or secondary locations
      --jobage <days>      Age from Lever's live createdAt timestamp
      --page <n>           1-indexed page; each page contains 20 results
  -n, --limit <n>          Cap output within the selected page
      --board <token>      One verified board from boards.json
      --format <format>    json (default), table, or plain
`;

const commandHelp: Record<"search" | "detail" | "boards", string> = {
  search: `Usage: bun run src/cli.ts search [flags]

Searches registered Lever boards. Flags: -q/--query, -l/--location, --jobage <positive days>,
--page <n>, -n/--limit <positive n>, --board <token>, --format json|table|plain.
`,
  detail: `Usage: bun run src/cli.ts detail <board:uuid|https://jobs.lever.co/board/uuid|uuid> [flags]

Reads one public posting. A bare UUID requires --board <token>. Flags: --board <token>,
--format json|plain.
`,
  boards: `Usage: bun run src/cli.ts boards [--format json|table|plain]

Lists the locally verified Lever board registry.
`,
};

function parseFormat(value: string, allowed: Format[]): Format {
  if (!allowed.includes(value as Format)) throw new CliError("BAD_ENUM", `--format must be one of: ${allowed.join(", ")}`);
  return value as Format;
}

function parseInteger(flag: string, value: string, minimum: number): number {
  if (!/^\d+$/.test(value)) throw new CliError("BAD_INTEGER", `${flag} must be an integer`);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < minimum) throw new CliError("BAD_INTEGER", `${flag} must be an integer greater than or equal to ${minimum}`);
  return parsed;
}

function readValue(args: string[], index: number, flag: string): string {
  const value = args[index + 1];
  if (value === undefined || value.startsWith("-") || !value.trim()) throw new CliError("MISSING_VALUE", `${flag} requires a non-empty value`);
  return value.trim();
}

function assertNoDuplicate(seen: Set<string>, flag: string): void {
  if (seen.has(flag)) throw new CliError("DUPLICATE_FLAG", `${flag} may only be provided once`);
  seen.add(flag);
}

function parseSearch(args: string[]): SearchOptions {
  const options: SearchOptions = { query: null, location: null, jobage: null, page: 1, limit: null, format: "json", board: null };
  const seen = new Set<string>();
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg.startsWith("-")) throw new CliError("UNEXPECTED_ARGUMENT", `Unexpected argument "${arg}"`);
    if (arg === "-q" || arg === "--query") {
      assertNoDuplicate(seen, "--query"); options.query = readValue(args, index, arg); index += 1;
    } else if (arg === "-l" || arg === "--location") {
      assertNoDuplicate(seen, "--location"); options.location = readValue(args, index, arg); index += 1;
    } else if (arg === "--jobage") {
      assertNoDuplicate(seen, "--jobage"); options.jobage = parseInteger(arg, readValue(args, index, arg), 1); index += 1;
    } else if (arg === "--page") {
      assertNoDuplicate(seen, "--page"); options.page = parseInteger(arg, readValue(args, index, arg), 1); index += 1;
    } else if (arg === "-n" || arg === "--limit") {
      assertNoDuplicate(seen, "--limit"); options.limit = parseInteger(arg, readValue(args, index, arg), 1); index += 1;
    } else if (arg === "--board") {
      assertNoDuplicate(seen, "--board"); options.board = readValue(args, index, arg); index += 1;
    } else if (arg === "--format") {
      assertNoDuplicate(seen, "--format"); options.format = parseFormat(readValue(args, index, arg), ["json", "table", "plain"]); index += 1;
    } else {
      throw new CliError("UNKNOWN_FLAG", `Unknown flag "${arg}"`);
    }
  }
  return options;
}

function parseDetail(args: string[]): { id: string; board: string | null; format: "json" | "plain" } {
  if (!args.length || args[0].startsWith("-")) throw new CliError("MISSING_ARGUMENT", "detail requires <id|url>");
  const [rawId, ...flags] = args;
  const id = rawId.trim();
  if (!id) throw new CliError("MISSING_ARGUMENT", "detail requires a non-empty <id|url>");
  const options = { id, board: null as string | null, format: "json" as "json" | "plain" };
  const seen = new Set<string>();
  for (let index = 0; index < flags.length; index += 1) {
    const arg = flags[index];
    if (arg === "--board") {
      assertNoDuplicate(seen, "--board"); options.board = readValue(flags, index, arg); index += 1;
    } else if (arg === "--format") {
      assertNoDuplicate(seen, "--format"); options.format = parseFormat(readValue(flags, index, arg), ["json", "plain"]) as "json" | "plain"; index += 1;
    } else if (arg.startsWith("-")) {
      throw new CliError("UNKNOWN_FLAG", `Unknown flag "${arg}"`);
    } else {
      throw new CliError("UNEXPECTED_ARGUMENT", `Unexpected argument "${arg}"`);
    }
  }
  return options;
}

function parseBoards(args: string[]): Format {
  if (!args.length) return "json";
  if (args.length !== 2 || args[0] !== "--format") {
    if (args[0]?.startsWith("-")) throw new CliError("UNKNOWN_FLAG", `Unknown flag "${args[0]}"`);
    throw new CliError("UNEXPECTED_ARGUMENT", `Unexpected argument "${args[0] ?? ""}"`);
  }
  return parseFormat(args[1], ["json", "table", "plain"]);
}

export async function main(args: string[]): Promise<number> {
  if (args.length === 1 && (args[0] === "--help" || args[0] === "-h")) {
    process.stdout.write(help);
    return 0;
  }
  const [command, ...rest] = args;
  try {
    if ((command === "search" || command === "detail" || command === "boards") && rest.length === 1 && (rest[0] === "--help" || rest[0] === "-h")) {
      process.stdout.write(commandHelp[command]);
      return 0;
    }
    if (command === "search") return await runSearch(parseSearch(rest), { boards });
    if (command === "detail") return await runDetail(parseDetail(rest), { boards });
    if (command === "boards") return runBoards(boards, parseBoards(rest));
    if (!command) throw new CliError("MISSING_COMMAND", "Expected search, detail, or boards. Use --help for usage.");
    throw new CliError("UNKNOWN_COMMAND", `Unknown command "${command}". Expected search, detail, or boards.`);
  } catch (error) {
    writeError(error instanceof Error ? error.message : String(error), error instanceof CliError ? error.code : "CLI_ERROR");
    return 1;
  }
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
