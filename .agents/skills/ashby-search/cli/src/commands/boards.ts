import { BOARDS } from "../helpers.js"

export function runBoards(format: "json" | "table" | "plain"): number {
  const output = format === "json" ? JSON.stringify({ meta: { count: BOARDS.length }, results: BOARDS }, null, 2)
    : [ ...(format === "table" ? ["BOARD | COMPANY"] : []), ...BOARDS.map(b => `${b.token} | ${b.company}`) ].join("\n")
  process.stdout.write(output + "\n")
  return 0
}
