# greenhouse-cli

Searches live jobs from the verified public Greenhouse boards in `../boards.json`. It has no
runtime dependencies. `bun install` only installs TypeScript types for checks and tests.

## Install

```bash
cd .agents/skills/greenhouse-search/cli
bun install
```

## Commands

### search

```text
bun run src/cli.ts search [--query TEXT] [--location TEXT] [--jobage DAYS] [--page N] [--limit N] [--board TOKEN] [--format json|table|plain]
```

Searches titles and full descriptions across all boards, or a single `--board`.

- `--query`, `-q` filters a case-insensitive literal substring.
- `--location`, `-l` filters the primary location and listed office locations.
- `--jobage` filters `updated_at` by whole days. It does not mean first published.
- `--page` is 1-indexed with 20 results per page. Default: `1`.
- `--limit`, `-n` caps rows inside the selected page.
- `--board` requires a token listed by `boards`.
- `--format` is `json`, `table`, or `plain`. Default: `json`.

### detail

```text
bun run src/cli.ts detail <token:id|url|id> [--board TOKEN] [--format json|plain]
```

Reads one job. Use a composite ID from `search`, or a bare numeric ID with `--board`.
Only `boards.greenhouse.io/<board>/jobs/<id>` and
`job-boards.greenhouse.io/<board>/jobs/<id>` URLs are accepted. The CLI converts them to its
fixed public API URL instead of fetching arbitrary URLs.

### boards

```text
bun run src/cli.ts boards [--format json|table|plain]
```

Lists the verified board tokens and their company names.

## Examples

```bash
bun run src/cli.ts search -q "architect" --limit 5 --format table
bun run src/cli.ts search -q "agent" -l "New York" --format table
bun run src/cli.ts search --board databricks --jobage 7 --format json
bun run src/cli.ts detail stripe:8172508 --format plain
```

## Output and limits

`search` JSON returns `{ meta, results }`. Each result has a composite `id`, source ID,
board, company, location, `date`, `dateType`, and source `url`. `meta` reports failures,
unknown dates, and malformed items. Errors go to stderr as JSON and return exit code 1.

One search request is made for each selected board. Search never fans out into detail requests.
The request timeout is 15 seconds. HTTP 429 and 5xx responses retry up to six times with
backoff and jitter. A 404 board or job is treated as not found.

The API list date is `updated_at`, not a publication date. Detail can return
`first_published`, and labels that value when present. See [the source reference](../url-reference.md)
for the endpoint contract and the supported URL shapes.

## Live check

Ordinary tests make no network requests. Opt into one company search and
one detail read locally:

```bash
PORTAL_LIVE=1 bun test tests/live.test.ts
```
