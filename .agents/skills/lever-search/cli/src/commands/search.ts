import type { Board, RequestDependencies, SearchResult } from "../helpers.js";
import { CliError, PAGE_SIZE, descriptionFor, fetchJson, formatTable, isPosting, locationsFor, normalizeSearchResult, postingsUrl, writeError } from "../helpers.js";

export interface SearchOptions {
  query: string | null;
  location: string | null;
  jobage: number | null;
  page: number;
  limit: number | null;
  format: "json" | "table" | "plain";
  board: string | null;
}

export interface SearchDependencies extends RequestDependencies {
  boards: Board[];
  now?: () => number;
}

interface BoardFailure {
  board: string;
  code: string;
  error: string;
}

export interface SearchData {
  meta: {
    count: number;
    page: number;
    pageSize: typeof PAGE_SIZE;
    totalMatches: number;
    failedBoards: BoardFailure[];
    unknownDates: number;
    malformedItems: number;
    dateBasis: "Lever API createdAt epoch milliseconds; API documentation does not define it as a publication date";
  };
  results: SearchResult[];
}

function matches(posting: Parameters<typeof normalizeSearchResult>[1], result: SearchResult, query: string | null, location: string | null): boolean {
  if (query) {
    const haystack = `${result.title ?? ""}\n${descriptionFor(posting) ?? ""}`.toLocaleLowerCase();
    if (!haystack.includes(query.toLocaleLowerCase())) return false;
  }
  if (location) {
    const locations = locationsFor(posting).join("\n").toLocaleLowerCase();
    if (!locations.includes(location.toLocaleLowerCase())) return false;
  }
  return true;
}

export async function search(options: SearchOptions, dependencies: SearchDependencies): Promise<SearchData> {
  if (options.jobage !== null && options.jobage < 1) throw new CliError("BAD_INTEGER", "--jobage must be a positive integer");
  if (options.limit !== null && options.limit < 1) throw new CliError("BAD_INTEGER", "--limit must be a positive integer");
  const selectedBoards = options.board ? dependencies.boards.filter((board) => board.token === options.board) : dependencies.boards;
  if (!selectedBoards.length) throw new CliError("UNKNOWN_BOARD", `Unknown Lever board "${options.board}". Add a verified token to boards.json before using it.`);

  const allMatches: SearchResult[] = [];
  const failures: BoardFailure[] = [];
  let unknownDates = 0;
  let malformedItems = 0;
  const now = dependencies.now?.() ?? Date.now();

  const wait = dependencies.sleep ?? ((milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds)));
  for (const [index, board] of selectedBoards.entries()) {
    // api.lever.co advertised Crawl-delay: 1 on 2026-09-08. Keep separate board reads one second apart.
    if (index > 0) await wait(1_000);
    try {
      const payload = await fetchJson(postingsUrl(board.token), dependencies);
      if (!Array.isArray(payload)) throw new CliError("SCHEMA_ERROR", `Lever API returned a non-array payload for board "${board.token}"`);
      let normalizedItems = 0;
      for (const item of payload) {
        if (!isPosting(item)) {
          malformedItems += 1;
          continue;
        }
        const result = normalizeSearchResult(board, item);
        if (!result) {
          malformedItems += 1;
          continue;
        }
        normalizedItems += 1;
        if (!matches(item, result, options.query, options.location)) continue;
        if (!result.date) {
          unknownDates += 1;
          if (options.jobage !== null) continue;
        }
        if (options.jobage !== null && result.date !== null) {
          const timestamp = Date.parse(result.date);
          const ageMilliseconds = now - timestamp;
          if (ageMilliseconds > options.jobage * 86_400_000) continue;
        }
        allMatches.push(result);
      }
      if (payload.length > 0 && normalizedItems === 0) {
        throw new CliError("SCHEMA_ERROR", `Lever API returned no valid postings for non-empty board "${board.token}"`);
      }
    } catch (error) {
      failures.push({
        board: board.token,
        code: error instanceof CliError ? error.code : "REQUEST_FAILED",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (failures.length === selectedBoards.length) {
    throw new CliError("ALL_BOARDS_FAILED", "Every selected Lever board failed");
  }

  const start = (options.page - 1) * PAGE_SIZE;
  const selectedPage = allMatches.slice(start, start + PAGE_SIZE);
  const results = options.limit === null ? selectedPage : selectedPage.slice(0, options.limit);
  return {
    meta: {
      count: results.length,
      page: options.page,
      pageSize: PAGE_SIZE,
      totalMatches: allMatches.length,
      failedBoards: failures,
      unknownDates,
      malformedItems,
      dateBasis: "Lever API createdAt epoch milliseconds; API documentation does not define it as a publication date",
    },
    results,
  };
}

export async function runSearch(options: SearchOptions, dependencies: SearchDependencies): Promise<number> {
  try {
    const data = await search(options, dependencies);
    if (data.meta.failedBoards.length || data.meta.malformedItems) {
      writeError("Some Lever results could not be read", "PARTIAL_RESULTS", {
        failedBoards: data.meta.failedBoards,
        malformedItems: data.meta.malformedItems,
      });
    }
    if (options.jobage !== null && data.meta.unknownDates) {
      writeError("Jobs without a valid Lever createdAt timestamp were excluded by --jobage", "UNKNOWN_DATES", { unknownDates: data.meta.unknownDates });
    }
    if (options.format === "json") {
      process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
    } else if (options.format === "table") {
      process.stdout.write(`${formatTable(data.results, [["Title", "title"], ["Company", "company"], ["Location", "location"], ["Date", "date"], ["ID", "id"]])}\n`);
    } else {
      const output = data.results.map((job) => [job.title ?? "(untitled)", job.company, job.location ?? "(location unavailable)", job.date ?? "(createdAt unavailable)", job.url ?? "(URL unavailable)", job.id].join("\n")).join("\n\n");
      process.stdout.write(`${output || "No results."}\n`);
    }
    return 0;
  } catch (error) {
    const code = error instanceof CliError ? error.code : "SEARCH_FAILED";
    writeError(error instanceof Error ? error.message : String(error), code);
    return 1;
  }
}
