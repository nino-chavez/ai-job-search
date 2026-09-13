# AI Job Search

**Find roles worth pursuing. Prepare applications you can stand behind.**

A workspace for using an AI assistant to search job boards, compare roles with your experience, tailor application documents, and prepare for interviews. Your profile and application history stay in your own copy.

This edition adds Greenhouse, Lever, and Ashby employer-board searches and a persistent review queue to Mads Lorentzen's original project.

## First application

Open your private copy in Claude Code, or open it in Codex and ask it to follow `AGENTS.md`. Start with a real résumé and a job posting:

```text
Read AGENTS.md and follow the setup workflow using my résumé.
Ask about missing facts rather than filling them in.

Then evaluate this job posting against my profile.
Show the strongest matches, missing evidence, salary, and location constraints.
Wait for my choice before preparing an application.
```

| You bring | The assistant prepares | You decide |
| :--- | :--- | :--- |
| Your résumé and preferences | A profile grounded in your actual experience | Whether the facts and targets are right |
| A job posting or search request | A shortlist with strengths, gaps, and constraints | Which roles to pursue |
| A selected role | A tailored CV, cover letter, and interview preparation | What to submit and when |
| An employer response | An updated application record | What to change next |

This is a folder of instructions, templates, and search tools. It requires an AI assistant with access to local files and a terminal. It is not a hosted job-search website.

## Private setup

**Create a private copy before entering personal data.** Setup fills tracked files with your contact details, work history, and preferences. The ignore rules protect generated applications, but do not hide changes to tracked profile files.

On this repository's GitHub page, choose **Use this template → Create a new repository**, give it a name such as `my-job-search`, and select **Private**. Clone that new repository and open its folder in your assistant.

With the GitHub CLI, the same route is:

```bash
gh repo create my-job-search --private --template nino-chavez/ai-job-search --clone
cd my-job-search
gh repo set-default
```

Select your new private repository when `gh repo set-default` asks. If you prefer a local-only copy, use **Code → Download ZIP** and keep it off public remotes.

### Requirements

- **Claude Code or another capable coding assistant.** Claude Code uses the included slash commands directly. Codex follows the same Markdown workflows through `AGENTS.md`; command discovery and scheduling depend on the host app.
- **Python 3.10 or newer** for tracking and document checks.
- **Bun** for the job-board search tools. Install their dependencies from the repository root:

  ```bash
  for cli in .agents/skills/*/cli; do
    (cd "$cli" && bun install)
  done
  ```

- **LaTeX** with `lualatex` and `xelatex` for the included PDF templates. You can start with profiling and searching before installing it. See [SETUP.md](SETUP.md) for installation help and alternative templates.

The project is free under the MIT license. Your AI provider may charge for its service. Optional integrations require their own accounts.

## Workflow

In Claude Code, use these commands. In another assistant, ask it to read and follow the matching file in `.claude/commands/`; `/scrape` lives in `.claude/skills/job-scraper/SKILL.md`.

| Command | Purpose |
| :--- | :--- |
| `/setup` | Build your profile from documents or guided questions |
| `/scrape` | Search the portals selected for your market |
| `/rank` | Compare retrieved postings and prepare a shortlist |
| `/apply` | Evaluate one role, then prepare and verify documents with your approval |
| `/interview` | Prepare from the posting and the materials you submitted |
| `/outcome` | Record an interview, offer, rejection, or withdrawal |

A fit score is a structured comparison, **not a probability of getting hired**. Check the missing evidence and hard requirements alongside the number. A polished draft must still accurately represent your experience.

Application preparation and submission are separate. Approve any external submission explicitly, and record it as submitted only after confirmation from the employer's site.

## Job boards

| Source | Coverage |
| :--- | :--- |
| Greenhouse, Lever, Ashby | Public employer boards listed in each tool's `boards.json` |
| LinkedIn, Freehire | Searches supported by the included portal tools |
| Jobindex, Jobnet, Jobbank, Jobdanmark | Danish-market tools inherited from the original project |
| Other sources | Web-search fallback or a new portal added with `/add-portal` |

The employer lists are starting points, not a complete index of available jobs. During setup, choose your market, working languages, target roles, salary preferences, and appropriate sources. Individual boards can move or block requests; the assistant should report missing coverage.

For a recurring search, use the [daily scan instructions](docs/AUTOMATION.md). Scheduling is optional and must be configured in your assistant. Downloading this project does not schedule anything.

## Documents and privacy

Put source materials in the folders described in [documents/README.md](documents/README.md). Generated CVs, letters, application archives, reports, and the tracking CSV are ignored by Git by default.

**Ignored files are not backed up by a Git push.** Use a private backup for those files. Your assistant may send document contents to its AI provider; review that provider's data settings before importing sensitive material. Never upload credentials or another person's private documents here.

## Contributing

Use a public development copy with placeholder profiles. Keep your personal search in a separate private copy. See [CONTRIBUTING.md](CONTRIBUTING.md) for checks and contribution guidance.

## Credits

Adapted from **Mads Lorentzen's [AI Job Search](https://github.com/MadsLorentzen/ai-job-search)**. The original workflow, templates, and portal tools are distributed under the [MIT license](LICENSE). This edition is maintained by Nino Chavez and retains that license and attribution.

The original project's history is recorded in [CHANGELOG.md](CHANGELOG.md). This public edition starts with fresh Git history and blank candidate templates.
