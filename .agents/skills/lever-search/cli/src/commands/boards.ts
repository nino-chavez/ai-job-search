import type { Board, Format } from "../helpers.js";
import { formatTable } from "../helpers.js";

export function runBoards(boards: Board[], format: Format): number {
  if (format === "json") {
    process.stdout.write(`${JSON.stringify({ meta: { count: boards.length }, results: boards }, null, 2)}\n`);
  } else if (format === "table") {
    process.stdout.write(`${formatTable(boards, [["Board", "token"], ["Company", "company"]])}\n`);
  } else {
    process.stdout.write(`${boards.map((board) => `${board.token}\t${board.company}`).join("\n")}\n`);
  }
  return 0;
}
