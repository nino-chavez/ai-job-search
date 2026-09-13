import { expect, test } from "bun:test";
import { join } from "path";

test("search drains large JSON to a slow pipe before exiting", async () => {
  const description = "Architecture evidence. ".repeat(100000);
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => Response.json({
    data: [{ public_slug: "architect-example", title: "Enterprise Architect",
      company: "Example", url: "https://example.com/job", description,
      skills: [], countries: ["US"], regions: ["us"] }], meta: { total: 1 },
  }) });
  const proc = Bun.spawn(["bun", "run", join(import.meta.dir, "../src/cli.ts"), "search", "--limit", "1"], {
    env: { ...process.env, FREEHIRE_API_URL: server.url.toString().replace(/\/$/, "") },
    stdin: "ignore", stdout: "pipe", stderr: "pipe", timeout: 10000,
  });
  try {
    // Let output exceed pipe capacity before consuming it, as a scheduler can.
    await Bun.sleep(200);
    const [stdout, stderr, code] = await Promise.all([
      new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited,
    ]);
    expect(code).toBe(0);
    expect(stderr).toBe("");
    expect(JSON.parse(stdout).results[0].description).toBe(description);
  } finally {
    proc.kill();
    server.stop(true);
  }
}, 15000);
