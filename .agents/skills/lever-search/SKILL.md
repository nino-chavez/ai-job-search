---
name: lever-search
version: 1.0.0
description: >
  Search selected companies' live Lever job boards for work in AI, developer tools,
  commerce, SaaS, and startups. Use for Lever jobs, job openings, vacancies, hiring,
  or a specific jobs.lever.co posting. Trigger phrases: search Lever jobs, find jobs at
  a Lever company, open roles at Palantir, AI jobs, developer-tools jobs, commerce jobs,
  startup roles, remote job search, job openings, vacancies, hiring positions.
context: fork
enabled: true
allowed-tools: Bash(bun run .agents/skills/lever-search/cli/src/cli.ts *)
---

# Lever Search

Search live, public openings from 21 selected Lever boards. This uses Lever's official
read-only Postings API. It does not sign in, submit applications, or use credentials.

## Commands

```bash
# Search title and full description text across every registered board
bun run .agents/skills/lever-search/cli/src/cli.ts search -q "AI engineer" --limit 5 --format table

# Search a single company board and include secondary locations in the match
bun run .agents/skills/lever-search/cli/src/cli.ts search --board palantir -l "New York" --format table

# Keep only postings whose source-created timestamp is within seven days
bun run .agents/skills/lever-search/cli/src/cli.ts search -q "TypeScript" --jobage 7 --format json

# List the supported company boards
bun run .agents/skills/lever-search/cli/src/cli.ts boards --format table

# Read one result by its composite search ID
bun run .agents/skills/lever-search/cli/src/cli.ts detail palantir:11111111-1111-4111-8111-111111111111 --format plain

# The public hosted posting URL is also accepted; it is parsed locally and never fetched directly
bun run .agents/skills/lever-search/cli/src/cli.ts detail https://jobs.lever.co/palantir/11111111-1111-4111-8111-111111111111 --format plain
```

### Search flags

| Flag | Meaning |
|---|---|
| `-q`, `--query <text>` | Case-insensitive literal substring in the title or full readable description. |
| `-l`, `--location <text>` | Case-insensitive literal substring in the primary location or any secondary location. |
| `--jobage <days>` | Keep postings no older than this positive number of days based on Lever's live `createdAt` timestamp. |
| `--page <n>` | One-indexed page. A page always holds 20 matched jobs. |
| `-n`, `--limit <n>` | Positive cap inside the selected page. It never changes page boundaries. |
| `--board <token>` | Search one registered board. See `boards`. |
| `--format json|table|plain` | Output format; `json` is the default. |

`detail` accepts a `board:posting-id` result ID, or a strict global
`https://jobs.lever.co/{board}/{posting-id}` URL. A bare posting UUID requires
`--board <token>`. The URL is parsed into the official API URL; arbitrary hosts,
ports, userinfo, query strings, fragments, and path traversal are rejected.

## Output

`search --format json` returns `{meta, results}`. Every result includes `id`, `sourceId`,
`board`, `title`, `company`, `location`, `date`, `dateType`, and `url`; missing source values
are `null`. `id` is always `board:sourceId`, so it is safe to pass to `detail`.

`meta` reports the requested page, fixed page size, match total, any failed boards, malformed
items skipped, and postings without valid dates. One failed board still returns the other boards'
results and emits a JSON warning on stderr. If every selected board fails, the command exits 1.

All errors go to stderr as JSON and exit 1. Errors never appear on stdout.

## Date meaning

Live Lever responses currently include `createdAt` as epoch milliseconds. This CLI renders it as
ISO 8601 and labels it `dateType: "createdAt"`. Lever's official response-field table does not
define `createdAt` as a publication date, so the value is not described here as “posted” or
“published.” `--jobage` uses that source timestamp. Jobs without a valid timestamp remain in an
unfiltered search and are excluded when `--jobage` is set; the result metadata records them.

## Source limits

The CLI calls the global `api.lever.co` API and accepts the matching global
`jobs.lever.co/{board}/{id}` hosted URL form. The board registry has only `token` and `company`,
so it does not claim EU routing or query Lever's EU endpoint. Only official public GET requests
are made: one list request per selected board per search, and one detail request for `detail`.
429 and 5xx responses retry with bounded exponential backoff. The API's observed one-second
crawl delay is honored between board requests. A 403 is reported as an access failure; the CLI
does not impersonate a browser.

See [url-reference.md](url-reference.md) for the official API reference, field notes, and the
live board-verification receipt.
