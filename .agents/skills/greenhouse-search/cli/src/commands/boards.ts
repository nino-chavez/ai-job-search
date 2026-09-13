import type { Board } from "../helpers.js"

export function renderBoards(boards: Board[], format: "json" | "table" | "plain"): string {
  if (format === "json") return JSON.stringify({ boards }, null, 2)
  if (format === "plain") return boards.map((board) => `${board.token}\t${board.company}`).join("\n")
  const header = "TOKEN".padEnd(16) + " COMPANY"
  return [header, "-".repeat(header.length), ...boards.map((board) => `${board.token.padEnd(16)} ${board.company}`)].join("\n")
}
