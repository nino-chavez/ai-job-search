# Lever URL reference

This skill uses Lever's official, public Postings API. It makes read-only GET requests and does
not call the application endpoint.

## Official sources

- [Lever Postings API README](https://github.com/lever/postings-api/blob/master/README.md)
- [Global list example](https://api.lever.co/v0/postings/lever?mode=json)
- [API robots.txt](https://api.lever.co/robots.txt)

The official documentation says published postings are public and describes list and detail GET
endpoints. `https://api.lever.co/robots.txt` allowed `/` when checked on 2026-09-08 and set a
crawl delay of one second.

## Endpoints used

| Request | Use |
|---|---|
| `GET https://api.lever.co/v0/postings/{site}?mode=json` | List every public posting for one selected board. |
| `GET https://api.lever.co/v0/postings/{site}/{posting-id}?mode=json` | Read one public posting. |

The official global hosted-page form is `https://jobs.lever.co/{site}/{posting-id}`. The CLI
accepts that exact HTTPS shape and turns it into the detail API request above. It does not fetch
the supplied URL. The registry cannot identify regional API placement, so this implementation uses
the documented global endpoint and makes no EU-routing claim.

### List query parameters

The official API supports `skip`, `limit`, `location`, `commitment`, `team`, `department`,
`level`, and `group`. The CLI intentionally sends only `mode=json`, gets one board response per
search, and applies its title, full-description, location, date, page, and limit rules locally.
That keeps its result contract stable across selected boards.

## Response mapping

| Lever field | CLI field | Notes |
|---|---|---|
| `id` | `sourceId`; part of `id` | The CLI ID is `{board}:{id}`. Invalid items are skipped and counted. |
| `text` | `title` | Missing title stays `null`. |
| `categories.location`, `categories.allLocations` | `location`; location matching | The first primary/secondary value is displayed; all values are searched. |
| `descriptionPlain`, `description`, related opening/body/additional fields, `lists` | `description` | Each field uses plaintext when available, otherwise converted HTML. List titles and content are included in search and detail text. Scripts, styles, and comments are removed. |
| `hostedUrl` | `url` | The official hosted URL; the expected global path is used only as a fallback. |
| `applyUrl` | `applyUrl` in detail | Returned as source data only; the CLI never submits an application. |
| `createdAt` | `date`, `dateType` | Observed live as epoch milliseconds. It is converted to ISO 8601 and labelled `createdAt`. It is not called a publication date because the official field table does not define its semantics. |

The official README's JSON field table does not list `createdAt`. Live responses for this skill's
verified boards did include it on 2026-09-08. A minimal captured response is stored at
[`cli/tests/fixtures/live-shyftlabs-createdat-2026-09-08.json`](cli/tests/fixtures/live-shyftlabs-createdat-2026-09-08.json).
`--jobage` therefore uses it as an available source timestamp, while preserving its source name
and uncertainty in output.

## Live board verification receipt

Checked 2026-09-08 with one global `?mode=json` GET per token. Each response was HTTP 200, a JSON
array, and contained the listed number of public postings at that check. Counts will change.

| Token | Company | Results |
|---|---|---:|
| `tekton` | Tekton | 11 |
| `shyftlabs` | ShyftLabs | 24 |
| `broad-path` | Broadpath | 2 |
| `meesho` | Meesho | 50 |
| `smartcuts` | Smartcuts | 2 |
| `quantco-` | QuantCo | 17 |
| `gridline` | Gridline | 4 |
| `palantir` | Palantir Technologies | 309 |
| `relay-commerce` | Relay Commerce | 3 |
| `renegade` | Renegade | 3 |
| `elfbeauty` | e.l.f. Beauty | 73 |
| `pipedrive` | Pipedrive | 16 |
| `happy-sleep` | Happy Health | 9 |
| `terrific-innovation` | Terrific | 10 |
| `starcompliance` | StarCompliance | 5 |
| `spinai` | Spin.AI | 7 |
| `spreetail` | Spreetail | 31 |
| `tektome` | Tektome | 5 |
| `neuron7` | Neuron7.ai | 18 |
| `contentsquare` | Contentsquare | 30 |
| `brillio-2` | Brillio | 161 |

Candidate tokens such as `openai`, `anthropic`, `figma`, `notion`, `plaid`, `brex`, `datadog`,
and `vercel` returned 404 and were not added. A 404 or non-array response is never treated as a
valid board.
