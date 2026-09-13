import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

export const API_BASE = "https://boards-api.greenhouse.io/v1/boards"
const USER_AGENT = "Mozilla/5.0 (compatible; greenhouse-search-cli/1.0)"

export interface Board {
  token: string
  company: string
}

export interface RawJob {
  id?: unknown
  title?: unknown
  updated_at?: unknown
  first_published?: unknown
  location?: unknown
  offices?: unknown
  absolute_url?: unknown
  content?: unknown
  company_name?: unknown
}

export interface Job {
  id: string
  sourceId: string
  board: string
  title: string
  company: string
  location: string | null
  date: string | null
  dateType: "updated_at" | "first_published" | null
  url: string | null
  description: string | null
}

export class RequestError extends Error {
  constructor(message: string, public readonly code: string, public readonly status?: number) {
    super(message)
  }
}

export type Fetcher = (input: string, init?: RequestInit) => Promise<Response>

export function writeError(error: string, code: string): void {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
}

export function readBoards(): Board[] {
  const path = new URL("../../boards.json", import.meta.url)
  const data = JSON.parse(readFileSync(fileURLToPath(path), "utf8")) as unknown
  if (!Array.isArray(data) || data.some((board) => !isBoard(board))) {
    throw new RequestError("boards.json has an invalid board entry", "BAD_BOARD_REGISTRY")
  }
  return data
}

function isBoard(value: unknown): value is Board {
  return Boolean(
    value &&
      typeof value === "object" &&
      typeof (value as Board).token === "string" &&
      /^[a-z0-9][a-z0-9_-]*$/.test((value as Board).token) &&
      typeof (value as Board).company === "string" &&
      Boolean((value as Board).company.trim()),
  )
}

export async function requestJson<T>(url: string, fetcher: Fetcher = fetch, pause: (ms: number) => Promise<void> = sleep): Promise<T | null> {
  let delay = 250
  for (let attempt = 0; attempt <= 6; attempt++) {
    let response: Response
    try {
      response = await fetcher(url, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(15_000),
        redirect: "error",
      })
    } catch (error) {
      // Only 429 and 5xx responses retry. A timeout or network error is surfaced
      // immediately so an unavailable board does not multiply traffic.
      throw new RequestError(error instanceof Error ? error.message : String(error), "REQUEST_FAILED")
    }

    if (response.status === 404) {
      await discardBody(response)
      return null
    }
    if (response.status === 429 || response.status >= 500) {
      if (attempt === 6) {
        await discardBody(response)
        throw new RequestError(`Request failed: HTTP ${response.status}`, "HTTP_ERROR", response.status)
      }
      await discardBody(response)
      await pause(delay + Math.floor(Math.random() * 250))
      delay = Math.min(delay * 2, 8_000)
      continue
    }
    if (!response.ok) {
      await discardBody(response)
      throw new RequestError(`Request failed: HTTP ${response.status}`, "HTTP_ERROR", response.status)
    }
    try {
      return (await response.json()) as T
    } catch {
      throw new RequestError("API returned invalid JSON", "BAD_JSON", response.status)
    }
  }
  throw new RequestError("Request failed after retries", "REQUEST_FAILED")
}

async function discardBody(response: Response): Promise<void> {
  try { await response.body?.cancel() } catch { /* Releasing an already-used body is best effort. */ }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function boardJobsUrl(token: string): string {
  return `${API_BASE}/${encodeURIComponent(token)}/jobs?content=true`
}

export function detailUrl(token: string, id: string): string {
  return `${API_BASE}/${encodeURIComponent(token)}/jobs/${encodeURIComponent(id)}?questions=true`
}

export function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value))
}

export function descriptionToText(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null
  const decoded = decodeEntities(value)
  const withoutUnsafe = decoded.replace(/<\s*(script|style)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
  const withBreaks = withoutUnsafe
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*\/(?:p|div|li|ul|ol|h[1-6]|tr)\s*>/gi, "\n")
    .replace(/<\s*li\b[^>]*>/gi, "• ")
  const text = decodeEntities(withBreaks.replace(/<[^>]*>/g, " "))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .trim()
  return text || null
}

function decodeEntities(value: string): string {
  const names: Record<string, string> = {
    amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", hellip: "…",
  }
  const decodeOnce = (input: string): string => input
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => codePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal: string) => codePoint(Number.parseInt(decimal, 10)))
    .replace(/&([a-z]+);/gi, (whole, name: string) => names[name.toLowerCase()] ?? whole)
  // Greenhouse documents content that may itself contain encoded HTML entities.
  return decodeOnce(decodeOnce(value))
}

function codePoint(value: number): string {
  return Number.isInteger(value) && value >= 0 && value <= 0x10ffff ? String.fromCodePoint(value) : ""
}

export function locations(raw: unknown): string | null {
  if (!isRecord(raw)) return null
  const primary = isRecord(raw.location) ? raw.location.name : undefined
  const offices = Array.isArray(raw.offices) ? raw.offices.flatMap((office) => isRecord(office) ? [office.location, office.name] : []) : []
  const values = [primary, ...offices]
    .filter((value): value is string => typeof value === "string" && Boolean(value.trim()))
    .map((value) => value.trim())
  const distinct = [...new Set(values)]
  return distinct.length ? distinct.join(" · ") : null
}

export function normalizeJob(raw: unknown, board: Board, detail = false): Job | null {
  if (!isRecord(raw)) return null
  const sourceId = typeof raw.id === "number" || typeof raw.id === "string" ? String(raw.id) : ""
  const title = typeof raw.title === "string" ? raw.title.trim() : ""
  if (!/^\d+$/.test(sourceId) || !title) return null
  const firstPublished = isIsoDate(raw.first_published) ? raw.first_published : null
  const updatedAt = isIsoDate(raw.updated_at) ? raw.updated_at : null
  const date = detail && firstPublished ? firstPublished : updatedAt
  const dateType = detail && firstPublished ? "first_published" : updatedAt ? "updated_at" : null
  return {
    id: `${board.token}:${sourceId}`,
    sourceId,
    board: board.token,
    title,
    company: board.company,
    location: locations(raw),
    date,
    dateType,
    url: typeof raw.absolute_url === "string" && raw.absolute_url.trim() ? raw.absolute_url : null,
    description: descriptionToText(raw.content),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

export interface DetailTarget { board: string; sourceId: string }

export function normalizeDetailTarget(input: string, boardFlag?: string): DetailTarget | null {
  const composite = input.match(/^([a-z0-9][a-z0-9_-]*):(\d+)$/i)
  if (composite) {
    const target = { board: composite[1].toLowerCase(), sourceId: composite[2] }
    return boardFlag && boardFlag !== target.board ? null : target
  }
  if (/^\d+$/.test(input)) return boardFlag ? { board: boardFlag, sourceId: input } : null
  let url: URL
  try { url = new URL(input) } catch { return null }
  const authority = input.match(/^https:\/\/([^/?#]+)/i)?.[1]?.toLowerCase()
  if (url.protocol !== "https:" || url.username || url.password || url.port || !authority || !["boards.greenhouse.io", "job-boards.greenhouse.io"].includes(authority) || !["boards.greenhouse.io", "job-boards.greenhouse.io"].includes(url.hostname.toLowerCase())) return null
  // Match the original path as well as URL.pathname: URL normalizes /../ away.
  const rawPath = input.replace(/^https:\/\/[^/?#]+/i, "").split(/[?#]/)[0]
  const match = rawPath.match(/^\/([a-z0-9][a-z0-9_-]*)\/jobs\/(\d+)\/?$/i)
  if (!match) return null
  const target = { board: match[1].toLowerCase(), sourceId: match[2] }
  return boardFlag && boardFlag !== target.board ? null : target
}

export function isRegisteredBoard(token: string, boards: Board[]): Board | undefined {
  return boards.find((board) => board.token === token)
}
