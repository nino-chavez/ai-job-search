# Lever CLI

Search a small, verified set of public Lever job boards. It is for reading openings, not applying.

## First use

Run a search from the repository root:

```bash
bun run .agents/skills/lever-search/cli/src/cli.ts search -q "architect" --limit 5 --format table
```

Install only if you want the typecheck and test commands:

```bash
cd .agents/skills/lever-search/cli
bun install
bun run typecheck
bun test
```

## What it searches

The CLI makes one public `GET https://api.lever.co/v0/postings/{board}?mode=json` request for
each selected board. It filters the returned title, full description, and locations locally.
Use `boards --format table` to see the supported board tokens. Pass `--board <token>` to search
one company.

```bash
# Search titles and descriptions
bun run src/cli.ts search -q "developer experience" --format table

# Search a location, including provider secondary locations
bun run src/cli.ts search -l "Remote" --board neuron7 --format json

# Inspect a result returned by search
bun run src/cli.ts detail neuron7:11111111-1111-4111-8111-111111111111 --format plain
```

## Command reference

| Command | Job |
|---|---|
| `search` | Find openings across all boards, or one `--board`. |
| `detail <id|url>` | Read one posting. Bare UUIDs require `--board`. |
| `boards` | List the verified board registry. |

Search flags:

- `-q`, `--query <text>` searches a literal substring in the title and full description.
- `-l`, `--location <text>` searches the primary and secondary provider locations.
- `--jobage <positive days>` filters using Lever's `createdAt` timestamp.
- `--page <n>` selects a one-indexed page of 20 results.
- `-n`, `--limit <positive n>` caps output after the page is selected.
- `--board <token>` searches one verified company board.
- `--format json|table|plain` controls search and board output; JSON is the default.

Detail accepts `--board` and `--format json|plain`. Boards accepts
`--format json|table|plain`.

All errors are JSON on stderr with a nonzero exit status. A partial board failure produces data
from the boards that worked and a JSON warning on stderr.

## Dates and URLs

Lever's live data currently provides `createdAt` in epoch milliseconds. The CLI converts it to
ISO 8601 and retains the source name as `dateType: "createdAt"`. Lever's official field table
does not say this is a publication date. `--jobage` uses that source timestamp, and rows without
one are excluded only when that filter is set.

For a detail request, the CLI accepts a composite result ID or an exact global
`https://jobs.lever.co/{board}/{uuid}` URL. It parses that URL locally and calls the official API;
it never fetches a supplied URL. The registry does not contain a region field, so this CLI uses
the global API and does not claim EU endpoint support.

More API and board details: [../url-reference.md](../url-reference.md).

## Live check

Ordinary tests make no network requests. Opt into one company search and
one detail read locally:

```bash
PORTAL_LIVE=1 bun test tests/live.test.ts
```
