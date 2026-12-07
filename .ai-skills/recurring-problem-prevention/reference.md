# Preventing repeat problems – templates

## docs/known-issues.md entry
```markdown
## KI-007: "fetch failed" when the agent reads many files
- Symptom: agent stops with "Agent error: fetch failed" after ~10 read_file calls.
- Cause: local model needs > 5 min per step when the context is full.
- Fix: v0.11.1 (no fetch timeout), v0.14.0 (repo_map, observation masking).
- Detect: context meter > 80 %, steps getting slower.
- Prevent: skill local-context-budget; read files by range.
```
Search before solving: `grep -n -i "fetch failed" docs/known-issues.md`.

## From manual steps to a script
1. Write the steps exactly as you typed them.
2. Put them in `scripts/<verb>-<thing>.sh|py|bat` with `set -euo pipefail` / exit codes.
3. Add checks between steps (file exists, device answers, version matches).
4. Add `--help` and a README line. Next time, run the script.

## Guard rails by type of problem
| Problem seen | Automatic guard |
|---|---|
| Formatting / style fights | formatter + pre-commit hook |
| Same bug pattern (e.g. missing null check) | lint rule / semgrep rule / static analysis |
| Broken build after merge | CI on every push, required check |
| Wrong config on device | config validation at startup + test |
| Forgotten release step | release script or checklist in the repo |
| Secret committed | gitleaks pre-commit + CI |
| Regression of a fixed bug | regression test named after the issue |

## Tell future AI sessions
Add one line to AGENTS.md, e.g. "Run `npm run test:ut` after changing src/; never edit generated files in dist/." Or add/extend a skill in `.ai-skills/`.

## Weekly 10-minute review
Look at the issues/known-issues added this week: which can be turned into a test, a script or a rule? Do one.
