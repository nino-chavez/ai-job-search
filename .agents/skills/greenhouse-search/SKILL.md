---
name: greenhouse-search
version: 1.0.0
description: >
  Search public Greenhouse job boards for US technology, AI, commerce, and startup
  roles. Use when the user asks for Greenhouse openings, jobs at Stripe, Figma,
  Cloudflare, Scale AI, Databricks, or another listed company; find US startup jobs;
  search tech vacancies; or inspect a Greenhouse job posting. Trigger phrases: Greenhouse
  jobs, Greenhouse openings, startup jobs, AI jobs, commerce jobs, open roles, vacancies,
  hiring, job search, and look up this Greenhouse posting.
context: fork
enabled: true
allowed-tools: Bash(bun run .agents/skills/greenhouse-search/cli/src/cli.ts *)
---

# Greenhouse Search

Searches live public jobs from 20 verified Greenhouse boards for companies in commerce,
AI, and developer tooling. It uses Greenhouse's public Job Board API. It does not need a
credential and does not submit applications.

## Commands

### search

```bash
bun run .agents/skills/greenhouse-search/cli/src/cli.ts search [flags]
```

- `--query <text>` / `-q <text>` searches a literal, case-insensitive substring in the
  title and full description.
- `--location <text>` / `-l <text>` searches the location and Greenhouse office locations.
- `--jobage <days>` keeps jobs whose `updated_at` timestamp is within the requested days.
  It is an update filter, not a publication-date filter.
- `--page <n>` selects a 1-indexed page of 20 matched jobs. Default: `1`.
- `--limit <n>` caps rows within the selected page. It never changes page boundaries.
- `--board <token>` searches one verified board. Use `boards` to list valid tokens.
- `--format json|table|plain` selects output. Default: `json`.

### detail

```bash
bun run .agents/skills/greenhouse-search/cli/src/cli.ts detail <token:id|url|id> [--board <token>] [--format json|plain]
```

Use the composite `id` returned by `search`, such as `stripe:8172508`. A bare numeric
ID needs `--board stripe`. The CLI accepts only direct public Greenhouse URLs shaped like
`https://boards.greenhouse.io/<board>/jobs/<id>` or
`https://job-boards.greenhouse.io/<board>/jobs/<id>`. It deliberately does not fetch the
custom careers URLs that some employers put in a search result; pass that result's composite
ID instead.

### boards

```bash
bun run .agents/skills/greenhouse-search/cli/src/cli.ts boards [--format json|table|plain]
```

Lists the verified board tokens and their company names.

## Examples

```bash
# Architecture roles across every verified board
bun run .agents/skills/greenhouse-search/cli/src/cli.ts search -q "architect" --limit 5 --format table

# AI roles at Scale AI
bun run .agents/skills/greenhouse-search/cli/src/cli.ts search -q "AI" --board scaleai --format table

# Jobs mentioning agents in Chicago locations or offices
bun run .agents/skills/greenhouse-search/cli/src/cli.ts search -q "agent" -l "Chicago" --format table

# Jobs updated during the past week at Cloudflare
bun run .agents/skills/greenhouse-search/cli/src/cli.ts search --board cloudflare --jobage 7 --format table

# Read a job returned by search
bun run .agents/skills/greenhouse-search/cli/src/cli.ts detail stripe:8172508 --format plain
```

## Output

| Format | Use |
|---|---|
| `json` | Programmatic search and the composite ID for `detail`. |
| `table` | Quick scan of a result page. |
| `plain` | Readable result or full-detail text. |

Search JSON includes `id`, `sourceId`, `board`, `title`, `company`, `location`, `date`,
`dateType`, and `url` for each result. It also reports selected-page counts, failed boards,
unknown dates, and skipped malformed items in `meta`. Errors are JSON on stderr and exit 1.

## Notes

- A search makes one API request per selected board. It does not make a detail request for
  every result.
- Search results use Greenhouse `updated_at`, which records the last update. Detail can expose
  `first_published`; its `dateType` makes the distinction explicit.
- A job without a valid source date remains in an ordinary search. With `--jobage`, it is
  excluded and counted in `meta.unknownDates`.
- Board failures produce partial results when another selected board succeeds. If every board
  fails, the command exits 1.
