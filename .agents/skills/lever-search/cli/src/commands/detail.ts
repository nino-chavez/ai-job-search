import type { Board, DetailResult, RequestDependencies } from "../helpers.js";
import { CliError, JOBS_HOST, fetchJson, isPosting, normalizeDetail, postingsUrl, writeError } from "../helpers.js";

export interface DetailOptions {
  id: string;
  board: string | null;
  format: "json" | "plain";
}

export interface DetailDependencies extends RequestDependencies {
  boards: Board[];
}

const providerIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tokenPattern = /^[a-z0-9][a-z0-9-]*$/;

export function parseDetailTarget(input: string): { board: string | null; sourceId: string } | null {
  const composite = input.match(/^([a-z0-9][a-z0-9-]*):([0-9a-f-]{36})$/i);
  if (composite && tokenPattern.test(composite[1]) && providerIdPattern.test(composite[2])) return { board: composite[1], sourceId: composite[2] };
  if (providerIdPattern.test(input)) return { board: null, sourceId: input };

  if (input.includes("%") || /\/(?:\.{1,2})(?:\/|$)/.test(input)) return null;
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  const authority = input.slice("https://".length).split("/")[0];
  if (url.protocol !== "https:" || url.hostname !== JOBS_HOST || authority.includes(":") || url.username || url.password || url.search || url.hash) return null;
  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.length !== 2 || !tokenPattern.test(segments[0]) || !providerIdPattern.test(segments[1])) return null;
  return { board: segments[0], sourceId: segments[1] };
}

export async function detail(options: DetailOptions, dependencies: DetailDependencies): Promise<DetailResult> {
  const parsed = parseDetailTarget(options.id);
  if (!parsed) throw new CliError("BAD_ID", `Expected a composite ID, a bare posting UUID with --board, or https://${JOBS_HOST}/{board}/{uuid}`);
  if (parsed.board && options.board && parsed.board !== options.board) throw new CliError("CONFLICTING_BOARD", "The board in the ID/URL conflicts with --board");
  const boardToken = parsed.board ?? options.board;
  if (!boardToken) throw new CliError("BOARD_REQUIRED", "A bare Lever posting UUID requires --board <token>; the CLI will not scan every board.");
  const board = dependencies.boards.find((entry) => entry.token === boardToken);
  if (!board) throw new CliError("UNKNOWN_BOARD", `Unknown Lever board "${boardToken}". Add a verified token to boards.json before using it.`);
  const payload = await fetchJson(postingsUrl(board.token, parsed.sourceId), dependencies);
  if (payload === null) throw new CliError("NOT_FOUND", "Job not found or no longer public");
  if (!isPosting(payload)) throw new CliError("SCHEMA_ERROR", `Lever API returned an invalid detail payload for board "${board.token}"`);
  if (payload.id !== parsed.sourceId) throw new CliError("DETAIL_ID_MISMATCH", "Lever API detail response did not match the requested posting ID");
  const result = normalizeDetail(board, payload);
  if (!result) throw new CliError("SCHEMA_ERROR", "Lever detail payload did not contain a valid posting UUID");
  return result;
}

export async function runDetail(options: DetailOptions, dependencies: DetailDependencies): Promise<number> {
  try {
    const job = await detail(options, dependencies);
    if (options.format === "json") {
      process.stdout.write(`${JSON.stringify(job, null, 2)}\n`);
    } else {
      const output = [job.title ?? "(untitled)", `${job.company} · ${job.location ?? "location unavailable"}`, job.date ? `createdAt: ${job.date}` : "createdAt: unavailable", "", job.description ?? "(no description)", "", `URL: ${job.url ?? "unavailable"}`, job.applyUrl ? `Apply: ${job.applyUrl}` : ""].filter(Boolean).join("\n");
      process.stdout.write(`${output}\n`);
    }
    return 0;
  } catch (error) {
    const code = error instanceof CliError ? error.code : "DETAIL_FAILED";
    writeError(error instanceof Error ? error.message : String(error), code);
    return 1;
  }
}
