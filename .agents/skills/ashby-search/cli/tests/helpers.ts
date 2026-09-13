import { join } from "path"

// Same subprocess contract as jobindex-search/tests/helpers.ts, with bounded
// execution and closed stdin so a failed test cannot wait on the runner.
export interface CLIResult { stdout: string; stderr: string; exitCode: number }
export async function runCLI(args: string[]): Promise<CLIResult> {
  const proc = Bun.spawn(["bun", "run", join(import.meta.dir, "../src/cli.ts"), ...args], { stdin: "ignore", stdout: "pipe", stderr: "pipe" })
  const timeout = setTimeout(() => proc.kill(), 5000)
  try {
    const [stdout, stderr, exitCode] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited])
    return { stdout: stdout.trim(), stderr: stderr.trim(), exitCode }
  } finally { clearTimeout(timeout) }
}
export function parseJSON<T = unknown>(result: CLIResult): T {
  if (result.exitCode !== 0) throw new Error(`CLI exited ${result.exitCode}: ${result.stderr}`)
  return JSON.parse(result.stdout) as T
}

// Synthetic values in the field shape fetched from OpenAI's public Ashby board
// on 2026-09-08. Live acceptance is a separate opt-in test and receipt.
export const BOARD = { token: "example", company: "Example Company" }
export const ID = "11111111-1111-4111-8111-111111111111"
export function posting(overrides: Record<string, unknown> = {}) {
  return { id: ID, title: "Product Engineer", department: "Engineering", employmentType: "FullTime", location: "Chicago",
    secondaryLocations: [{ location: "New York" }], publishedAt: "2026-09-07T12:00:00+00:00", isListed: true, isRemote: false,
    jobUrl: `https://jobs.ashbyhq.com/example/${ID}`, applyUrl: `https://jobs.ashbyhq.com/example/${ID}/application`,
    descriptionPlain: "Build a commerce platform.\n\nWork with the architect.", ...overrides }
}
