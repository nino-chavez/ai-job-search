# Ashby API reference

## Source

The [official Job Postings API documentation](https://developers.ashbyhq.com/docs/public-job-posting-api)
was fetched on 2026-09-08. It documents public board reads, `publishedAt` as
last publication, and `isListed` as the discovery visibility flag.

## Endpoint

```text
GET https://api.ashbyhq.com/posting-api/job-board/{boardToken}?includeCompensation=true
```

The CLI uses GET only and sends an honest `ashby-search-cli/1.0` User-Agent.
Descriptions arrive with the list. Detail selects a UUID from the same board
response; no private API or guessed per-job endpoint is used.

`api.ashbyhq.com/robots.txt` returned HTTP 401 on 2026-09-08. That did not
establish a robots policy. The documented public API and board requests worked
without authentication. No browser impersonation or firewall retry was used.

## Fields

| API field | CLI field or behavior |
|---|---|
| `jobs[].id` | `sourceId`; combined with board token for `id` |
| `title` | `title`; missing titles are counted and skipped |
| Registry `company` | `company` |
| `location`, `secondaryLocations[].location` | Joined `location` |
| `compensation` | Preserved object, or `null`; requested with `includeCompensation=true`; salary, bonus, equity, currency, period, and tiers remain distinct |
| `publishedAt` | ISO `date`, labeled `dateType: last_published` |
| `descriptionPlain`, fallback `descriptionHtml` | Full plain `description` and query matching |
| `jobUrl` | Validated against the fixed Ashby host, board, and UUID |
| `applyUrl` | Preserved only when it matches the same Ashby posting |
| `isListed` | Must be true for search; direct detail can read unlisted postings |
| `employmentType`, `department`, `isRemote`, `workplaceType` | Preserved, or `null` |

The client supplies keyword, location, age, and fixed-page filtering. Unknown
dates are not evidence of recency. A malformed top-level response fails that
board; an empty `jobs` array is a valid response.

Requests time out after 15 seconds. HTTP 429 and 5xx responses allow up to six
retries with exponential backoff and jitter. HTTP 404 returns no board; other
HTTP errors are surfaced. Redirects are rejected rather than followed.

## Board checks

Observed on 2026-09-08 around 18:49 UTC using one public GET per candidate.
Counts are operating diagnostics from that response, not expected current
counts or a claim that all jobs match the search. The registry contains only
the non-empty boards below.

| Token | Company | HTTP | Jobs in response |
|---|---|---|---|
| openai | OpenAI | 200 | 778 |
| notion | Notion | 200 | 130 |
| ramp | Ramp | 200 | 141 |
| linear | Linear | 200 | 29 |
| cursor | Cursor | 200 | 124 |
| perplexity | Perplexity | 200 | 112 |
| cohere | Cohere | 200 | 144 |
| vanta | Vanta | 200 | 111 |
| replit | Replit | 200 | 71 |
| elevenlabs | ElevenLabs | 200 | 249 |
| langchain | LangChain | 200 | 106 |
| modal | Modal | 200 | 30 |
| baseten | Baseten | 200 | 88 |
| pinecone | Pinecone | 200 | 6 |
| supabase | Supabase | 200 | 60 |
| unstructured | Unstructured | 200 | 5 |
| mercor | Mercor | 200 | 98 |
| decagon | Decagon | 200 | 138 |
| sierra | Sierra | 200 | 212 |

`vercel` returned an empty jobs array and was excluded. `clay` and `togetherai`
returned 404 and were excluded. No aliases were guessed into the registry.

The live CLI search `search -q architect --limit 5 --format table` returned
OpenAI roles. Detail by composite ID and public URL both retrieved Technical
Program Manager, Compute Infrastructure (`openai:8fb1615c-34bf-47c4-a1d1-b7b2f836bbd3`).
Its description retained paragraph breaks. These are live checks of that
snapshot, separate from network-free tests and any human assessment of job fit.


## Coverage expansion — 2026-09-08

Employer board identity and nonempty public API responses were checked before
registration. Counts below are the captured response sizes, not matching jobs.
Raw responses and live CLI normalization receipts are retained in
`reports/runs/2026-09-08/coverage-expansion/`.

| Employer | Verified board | Jobs in captured response |
|---|---|---|
| Temporal | [temporal](https://jobs.ashbyhq.com/temporal) | 65 |
| Docker | [docker](https://jobs.ashbyhq.com/docker) | 62 |
| Kong | [kong](https://jobs.ashbyhq.com/kong) | 71 |
| Redis | [redis](https://jobs.ashbyhq.com/redis) | 21 |
| ClickHouse | [clickhouse](https://jobs.ashbyhq.com/clickhouse) | 179 |
| Airbyte | [airbyte](https://jobs.ashbyhq.com/airbyte) | 12 |
| Sentry | [sentry](https://jobs.ashbyhq.com/sentry) | 40 |
| PostHog | [posthog](https://jobs.ashbyhq.com/posthog) | 10 |
