# Contributing

Contribute reusable improvements to this public template. Keep personalized profiles, applications, employer correspondence, and credentials in your own private workspace.

## Scope

Useful changes include portal reliability fixes, clearer setup, accessible document templates, and improvements to application tracking. Keep `.claude/` as the canonical workflow source; other assistant integrations should point there.

Employer boards and market-specific tools are welcome when documented and tested. Board availability changes, so include the date and result of any live verification. Keep network requests out of routine CI tests.

## Checks

Run from the repository root:

```bash
python3 -m unittest discover -s tests -t .
python3 tools/security_guards.py
python3 tools/lint_skills.py
```

The skill linter needs PyYAML. For a changed portal CLI, run `bun install`, `bun run typecheck`, and `bun test` inside that CLI folder. CI also compiles the example CV and cover letter.

## Pull requests

Describe the problem, the resulting behavior, and how you checked it. Use fictional fixtures. Preserve template placeholders and the original MIT attribution. Do not paste personal job-search records into issues or pull requests.

## Upstream

This edition derives from Mads Lorentzen's AI Job Search. `CHANGELOG.md` preserves the inherited release record. The automated upstream watch is opt-in; see `docs/AUTOMATION.md`. Fresh-history copies should review upstream changes before cherry-picking them, rather than merging unrelated histories blindly.
