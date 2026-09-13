# ashby-cli

Search configured company boards and read job descriptions through Ashby's
public API. Run from this directory with Bun; no install is needed for use.

## search

```bash
bun run src/cli.ts search -q architect --limit 5 --format table
```

- `--query`, `-q`: literal substring in title or full description, ignoring case.
- `--location`, `-l`: substring in primary and secondary locations.
- `--board`: restrict to one registered board token.
- `--jobage`: positive whole days since last publication. Unknown dates are excluded with a notice.
- `--page`: page of 20 matches, starting at 1. Order follows the registry and API response.
- `--limit`, `-n`: cap the selected page without changing its boundaries.
- `--format`: `json` (default), `table`, or `plain`.

JSON returns `{meta, results}`. `meta.count` counts emitted rows and
`meta.totalMatches` counts matches before paging. Partial failures are listed
in `meta.failedBoards` and on stderr. All-board failure exits 1.

## detail

```bash
bun run src/cli.ts detail openai:8fb1615c-34bf-47c4-a1d1-b7b2f836bbd3 --format plain
```

Use a current search result's composite ID or its public Ashby URL.
A bare UUID requires `--board`. Detail makes one board request and selects the
matching job; Ashby's public API has no separate detail endpoint here.

- `--board`: required only for a bare UUID; must match a supplied URL or composite ID.
- `--format`: `json` (default) or `plain`, including the full description.

## boards

```bash
bun run src/cli.ts boards --format table
```

List configured company tokens and names without a network request.
Add verified `{token, company}` objects to `../boards.json` to expand coverage.
Company selection does not imply that every role is based in the US.

## Dates

`date` comes from `publishedAt`, and `dateType` is `last_published`.
It records the latest publication, which can be a republication. Missing or
invalid values stay `null`; the CLI never estimates them from discovery time.

## Checks

```bash
bun install
bun run typecheck
bun test
```

Tests use synthetic fixtures modeled on observed response fields. Ordinary
runs make no requests. For an explicit local live check:

```bash
PORTAL_LIVE=1 bun test tests/live.test.ts
```

Read the [skill](../SKILL.md) for limits and the [API reference](../url-reference.md)
for source mappings and the board-verification receipt.
