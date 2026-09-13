import { join } from "node:path"

const CLI_PATH = join(import.meta.dir, "../src/cli.ts")
const LARGE_OUTPUT_FIXTURE = join(import.meta.dir, "fixtures/large-output.ts")

export interface CLIResult { stdout: string; stderr: string; exitCode: number }

/** Run the real CLI without inheriting test stdin, and fail boundedly if it hangs. */
export async function runCLI(args: string[]): Promise<CLIResult> {
  const proc = Bun.spawn(["bun", "run", CLI_PATH, ...args], { stdin: "ignore", stdout: "pipe", stderr: "pipe" })
  const timer = setTimeout(() => proc.kill(), 30_000)
  try {
    const [stdout, stderr, exitCode] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited])
    return { stdout: stdout.trim(), stderr: stderr.trim(), exitCode }
  } finally {
    clearTimeout(timer)
  }
}

export function parseJSON<T>(result: CLIResult): T {
  if (result.exitCode !== 0) throw new Error(`CLI exited ${result.exitCode}: ${result.stderr}`)
  return JSON.parse(result.stdout) as T
}

export async function runLargeOutputFixture(): Promise<CLIResult> {
  const proc = Bun.spawn(["bun", "run", LARGE_OUTPUT_FIXTURE], { stdin: "ignore", stdout: "pipe", stderr: "pipe" })
  const timer = setTimeout(() => proc.kill(), 30_000)
  try {
    const [stdout, stderr, exitCode] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited])
    return { stdout, stderr, exitCode }
  } finally {
    clearTimeout(timer)
  }
}
