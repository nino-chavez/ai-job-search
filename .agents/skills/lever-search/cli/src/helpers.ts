export const API_BASE = "https://api.lever.co/v0/postings";
export const JOBS_HOST = "jobs.lever.co";
export const PAGE_SIZE = 20;
export const FETCH_TIMEOUT_MS = 15_000;
export const MAX_RETRIES = 6;
export const MAX_ATTEMPTS = MAX_RETRIES + 1;

export type Format = "json" | "table" | "plain";

export interface Board {
  token: string;
  company: string;
}

export interface LeverPosting {
  id?: unknown;
  text?: unknown;
  categories?: { location?: unknown; allLocations?: unknown } | null;
  descriptionPlain?: unknown;
  description?: unknown;
  openingPlain?: unknown;
  opening?: unknown;
  descriptionBodyPlain?: unknown;
  descriptionBody?: unknown;
  lists?: unknown;
  additionalPlain?: unknown;
  additional?: unknown;
  hostedUrl?: unknown;
  applyUrl?: unknown;
  createdAt?: unknown;
  workplaceType?: unknown;
  country?: unknown;
}

export interface SearchResult {
  id: string;
  sourceId: string;
  board: string;
  title: string | null;
  company: string;
  location: string | null;
  date: string | null;
  dateType: "createdAt" | null;
  url: string | null;
  workplaceType: string | null;
  country: string | null;
}

export interface DetailResult extends SearchResult {
  description: string | null;
  applyUrl: string | null;
  lists: Array<{ title: string | null; content: string }>;
}

export class CliError extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
  }
}

export function writeError(error: string, code: string, extra: Record<string, unknown> = {}): void {
  process.stderr.write(`${JSON.stringify({ error, code, ...extra })}\n`);
}

export function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = decodeEntities(value).replace(/\s+/g, " ").trim();
  return text || null;
}

export function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_match, entity: string) => {
      const number = entity.toLowerCase().startsWith("x") ? Number.parseInt(entity.slice(1), 16) : Number.parseInt(entity, 10);
      return Number.isFinite(number) && number >= 0 && number <= 0x10ffff && !(number >= 0xd800 && number <= 0xdfff)
        ? String.fromCodePoint(number)
        : _match;
    });
}

/** Decodes a provider plaintext field without flattening its paragraph structure. */
export function plainToReadable(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const lines = decodeEntities(value)
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.replace(/[\t ]+/g, " ").trim());
  const compact = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return compact || null;
}

/** Converts the public API's rich HTML into readable paragraphs and list breaks. */
export function htmlToPlain(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const withoutUnsafe = value.replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, "");
  const text = withoutUnsafe
    .replace(/<\/?(?:p|div|section|article|h[1-6]|br)\b[^>]*>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<\/li\s*>/gi, "")
    .replace(/<[^>]+>/g, "");
  const lines = decodeEntities(text)
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.replace(/[\t ]+/g, " ").trim())
    .filter(Boolean);
  return lines.length ? lines.join("\n\n") : null;
}

export function descriptionFor(posting: LeverPosting): string | null {
  const field = (plain: unknown, html: unknown): string | null => plainToReadable(plain) ?? htmlToPlain(html);
  const opening = field(posting.openingPlain, posting.opening);
  const body = field(posting.descriptionBodyPlain, posting.descriptionBody) ?? field(posting.descriptionPlain, posting.description);
  const additional = field(posting.additionalPlain, posting.additional);
  const listText = normalizeLists(posting.lists).map((list) => [list.title, list.content].filter(Boolean).join("\n"));
  const parts: string[] = [];
  for (const text of [opening, body, additional, ...listText]) {
    if (!text || parts.includes(text)) continue;
    // `description` is a combined opening/body field. Avoid repeating a separately sourced opening.
    if (opening && text.includes(opening) && text !== opening) {
      const openingIndex = parts.indexOf(opening);
      if (openingIndex >= 0) parts.splice(openingIndex, 1);
    }
    parts.push(text);
  }
  return parts.length ? parts.join("\n\n") : null;
}

export function normalizeLists(value: unknown): Array<{ title: string | null; content: string }> {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const record = entry as { text?: unknown; content?: unknown };
    const content = htmlToPlain(record.content);
    return content ? [{ title: cleanText(record.text), content }] : [];
  });
}

export function locationsFor(posting: LeverPosting): string[] {
  const categories = posting.categories;
  if (!categories || typeof categories !== "object") return [];
  const values = [categories.location, ...(Array.isArray(categories.allLocations) ? categories.allLocations : [])]
    .map(cleanText)
    .filter((value): value is string => value !== null);
  return [...new Set(values)];
}

/** Lever exposes createdAt live as epoch milliseconds. The official field table does not define publication semantics. */
export function dateFor(value: unknown): { date: string | null; dateType: "createdAt" | null } {
  if (typeof value !== "number" || !Number.isFinite(value)) return { date: null, dateType: null };
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return { date: null, dateType: null };
  return { date: date.toISOString(), dateType: "createdAt" };
}

export function isPosting(value: unknown): value is LeverPosting {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function normalizeSearchResult(board: Board, posting: LeverPosting): SearchResult | null {
  const sourceId = cleanText(posting.id);
  const title = cleanText(posting.text);
  if (!sourceId || !isProviderId(sourceId) || !title) return null;
  const { date, dateType } = dateFor(posting.createdAt);
  const locations = locationsFor(posting);
  return {
    id: `${board.token}:${sourceId}`,
    sourceId,
    board: board.token,
    title,
    company: board.company,
    location: locations[0] ?? null,
    date,
    dateType,
    url: hostedUrlFor(board.token, sourceId, posting.hostedUrl),
    workplaceType: cleanText(posting.workplaceType),
    country: cleanText(posting.country),
  };
}

export function normalizeDetail(board: Board, posting: LeverPosting): DetailResult | null {
  const base = normalizeSearchResult(board, posting);
  if (!base) return null;
  return {
    ...base,
    description: descriptionFor(posting),
    applyUrl: cleanUrl(posting.applyUrl),
    lists: normalizeLists(posting.lists),
  };
}

function cleanUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function hostedUrlFor(token: string, sourceId: string, supplied: unknown): string {
  const url = cleanUrl(supplied);
  return url ?? `https://${JOBS_HOST}/${token}/${sourceId}`;
}

export function isProviderId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export interface FetchResponse {
  status: number;
  json(): Promise<unknown>;
  body?: ReadableStream<Uint8Array> | null;
  redirected?: boolean;
}

export type Fetcher = (url: string, init: RequestInit) => Promise<FetchResponse>;

export interface RequestDependencies {
  fetcher?: Fetcher;
  sleep?: (milliseconds: number) => Promise<void>;
  random?: () => number;
  timeoutMs?: number;
}

const defaultFetcher: Fetcher = async (url, init) => fetch(url, init) as Promise<FetchResponse>;
const defaultSleep = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

async function discardResponse(response: FetchResponse): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // The status has already been handled; cancellation failure must not hide it.
  }
}

export async function fetchJson(url: string, dependencies: RequestDependencies = {}): Promise<unknown | null> {
  const fetcher = dependencies.fetcher ?? defaultFetcher;
  const sleep = dependencies.sleep ?? defaultSleep;
  const random = dependencies.random ?? Math.random;
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), dependencies.timeoutMs ?? FETCH_TIMEOUT_MS);
    try {
      const response = await fetcher(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "Mozilla/5.0 (compatible; lever-cli/1.0)",
        },
        redirect: "error",
        signal: controller.signal,
      });
      if (response.redirected) {
        await discardResponse(response);
        throw new CliError("REDIRECT_NOT_ALLOWED", "Lever API redirected the request");
      }
      if (response.status === 404) {
        await discardResponse(response);
        return null;
      }
      if (response.status >= 200 && response.status < 300) return await response.json();
      await discardResponse(response);
      if (response.status !== 429 && response.status < 500) throw new CliError("HTTP_ERROR", `Lever API returned HTTP ${response.status}`);
      lastError = new Error(`Lever API returned HTTP ${response.status}`);
    } catch (error) {
      if (error instanceof CliError) throw error;
      throw new CliError("REQUEST_FAILED", `Lever API request failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      clearTimeout(timer);
    }
    if (attempt < MAX_ATTEMPTS) {
      const backoff = Math.min(8_000, 250 * 2 ** (attempt - 1));
      await sleep(Math.round(backoff * (0.75 + random() * 0.5)));
    }
  }
  throw new CliError("RETRY_EXHAUSTED", `Lever API request failed after the initial request and ${MAX_RETRIES} retries: ${lastError instanceof Error ? lastError.message : String(lastError)}`);
}

export function postingsUrl(board: string, sourceId?: string): string {
  const suffix = sourceId ? `/${encodeURIComponent(sourceId)}` : "";
  return `${API_BASE}/${encodeURIComponent(board)}${suffix}?mode=json`;
}

export function formatTable<T extends object>(rows: T[], fields: Array<[string, string]>): string {
  if (!rows.length) return "No results.";
  const values = rows.map((row) => fields.map(([, key]) => String((row as Record<string, unknown>)[key] ?? "—")));
  const widths = fields.map(([label], index) => Math.max(label.length, ...values.map((row) => row[index].length)));
  const line = (cells: string[]) => cells.map((cell, index) => cell.padEnd(widths[index])).join("  ");
  return [line(fields.map(([label]) => label)), line(widths.map((width) => "-".repeat(width))), ...values.map(line)].join("\n");
}
