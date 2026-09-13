# Greenhouse Job Board API reference

This skill uses the official public Greenhouse Job Board API. It sends only read-only GET
requests. The API documentation says Job Board data is public and GET endpoints need no
authentication. It does not call the application POST endpoint.

Official documentation: <https://docs.greenhouse.io/job-board.html>

## Endpoints

| Purpose | Request | Use in this skill |
|---|---|---|
| Board search | `GET https://boards-api.greenhouse.io/v1/boards/{board_token}/jobs?content=true` | One request for each selected board. `content=true` provides descriptions for local text matching. |
| Job detail | `GET https://boards-api.greenhouse.io/v1/boards/{board_token}/jobs/{job_id}?questions=true` | Fetches one selected job. The CLI reads job fields and description only. |

The list response must have a top-level `jobs` array. Each usable item has `id`, `title`,
`location.name`, `absolute_url`, `updated_at`, and, with `content=true`, `content`,
`departments`, and `offices`. The detail response can also include `first_published`,
`questions`, and other application-form metadata.

## Date meaning

`updated_at` is the latest source update. The list endpoint supplies that field, so it is the
only date used by search and by `--jobage`. The CLI labels it `dateType: "updated_at"`.
It does not call every detail endpoint just to find `first_published`.

Detail uses `first_published` when Greenhouse returns a valid value, otherwise `updated_at`.
It labels the selected source in `dateType`. Missing or invalid dates remain `null`; the CLI
does not infer dates from IDs, retrieval time, or a first-seen timestamp.

## Accepted detail URLs

`detail` parses these public URL shapes into the fixed API endpoint; it never fetches a
user-supplied URL directly:

```text
https://boards.greenhouse.io/{board_token}/jobs/{job_id}
https://job-boards.greenhouse.io/{board_token}/jobs/{job_id}
```

Some board responses have an employer-owned careers URL with a `gh_jid` parameter. That URL remains the accurate result `url`,
but it is not accepted as `detail` input. Use the result's composite `id` instead.

## Verification receipt

Verified on 2026-09-08 with public GET requests. `https://boards-api.greenhouse.io/robots.txt`
allowed these API paths and disallowed only `/embed/`. The official docs were read the same day.
The following seed boards returned an HTTP 200 response with a `jobs` array: Airtable (16),
Affirm (199), Asana (113), Brex (278), Chime (65), Cloudflare (331), Coinbase (192),
Databricks (870), Datadog (450), Elastic (357), Figma (158), GitLab (229), Gusto (92),
MongoDB (406), PagerDuty (43), Postman (64), Samsara (249), Scale AI (212), Stripe (620),
and Webflow (25). Counts are a point-in-time receipt, not a promise of current inventory.

The live Stripe detail request for job `8172508` returned readable HTML-encoded content and
the `questions=true` response shape. Its list `absolute_url` was an employer-owned Stripe URL,
which is why the CLI's supported detail URL policy is explicit above.


## Coverage expansion — 2026-09-08

Employer board identity and nonempty public API responses were checked before
registration. Counts below are the captured response sizes, not matching jobs.
Raw responses and live CLI normalization receipts are retained in
`reports/runs/2026-09-08/coverage-expansion/`.

| Employer | Verified board | Jobs in captured response |
|---|---|---|
| Anthropic | [anthropic](https://job-boards.greenhouse.io/anthropic) | 590 |
| commercetools | [commercetools](https://job-boards.greenhouse.io/commercetools) | 22 |
| Algolia | [algolia](https://job-boards.greenhouse.io/algolia) | 32 |
| Grafana Labs | [grafanalabs](https://job-boards.greenhouse.io/grafanalabs) | 131 |
| LaunchDarkly | [launchdarkly](https://job-boards.greenhouse.io/launchdarkly) | 48 |
| Bloomreach | [bloomreach](https://job-boards.greenhouse.io/bloomreach) | 78 |
