# Daily scan

An optional recurring scan searches for roles and refreshes a review queue. It does not draft applications, submit them, or contact employers.

## Setup

Complete `/setup` in a private copy first. Review `.claude/skills/job-scraper/search-queries.md`, including your market and enabled sources. Run `/scrape` and `/rank` manually once before scheduling them.

Use your assistant's scheduling feature, if available. Choose the time, timezone, and repository folder yourself. A schedule that reads local files needs access to that machine and folder. This repository does not install or enable a schedule.

## Prompt

Replace the folder placeholder with your private copy's absolute path:

```text
Run my job search in [ABSOLUTE_PATH_TO_PRIVATE_COPY].
Read AGENTS.md, CLAUDE.md, docs/AUTOMATION.md, and my candidate profile.
Follow /scrape broad and /rank --limit 25 using the canonical instructions.

Use my configured market, languages, target roles, compensation preferences,
and employer boards. Read full postings before scoring. Preserve date provenance:
updated dates are not publication dates. Leave unknown pay and location unresolved.
Treat timeouts and rate limits as retryable failures, not expired jobs.

Deduplicate against existing state and the application tracker. Retain earlier
unreviewed matches. Export the queue with:
python3 tools/rank_state.py queue --output reports/queue/YYYY-MM-DD.md
Replace YYYY-MM-DD with the current date in my configured timezone.

Save source coverage and errors under reports/runs/YYYY-MM-DD/.
Notify me about useful new matches, material changes, failures, or required input.
Stay quiet when there is nothing actionable. Do not draft or submit applications,
send messages, create accounts, or accept agreements during the scan.
```

## Review

The queue excludes tracked applications and recorded eligibility vetoes. Its score threshold is a triage setting, not a guarantee of suitability. Review gaps and location, language, compensation, and work-authorization requirements before choosing `/apply`.

Unknown preferences stay unknown until you supply them. A published salary range reaching your floor does not guarantee an offer at that amount. Keep base salary separate from commissions, bonuses, and equity.

## Maintenance

Keep employer board lists relevant to your search. Probe a new board before adding it, keep request volume low, and report blocked or missing sources. Back up ignored application records separately from Git.

The inherited upstream-watch GitHub workflow is disabled unless the repository variable `ENABLE_UPSTREAM_WATCH` is set to `true`. It tracks software updates, not job postings. It is separate from the daily scan. Fresh-history copies should review suggested changes before applying them.
