# Contributing / project workflow

## Branches and pull requests
- `main` is always releasable. Nobody pushes to `main` directly: every change goes through a pull request.
- Branch from `main`: `feat/<topic>`, `fix/<topic>`, `skills/<topic>`, `release/<version>`.
- Open a PR early (draft is fine). The PR template lists what to check.
- CI (`.github/workflows/ci.yml`) runs type check, unit tests, the eval self-test and packaging on every PR. A PR is merged only when CI is green **and** the owner has tested the built .vsix and approved.
- Merge with **squash**; delete the branch after merging.

## Versions and releases
- Patch version (0.14.x) for fixes and small features, minor (0.x.0) for bigger features.
- The version in package.json and the CHANGELOG heading change only in a `release/<version>` PR, after the owner has tested the features on `main` or in the feature PRs.
- After the release PR is merged: tag `v<version>` on main, create the GitHub release with the .vsix and `ai-router-skills.zip`, notes from `release/notes/`.

## Commits
- Imperative subject ≤ 72 characters, body says why. Author is the maintainer; AI assistance is credited with a `Co-Authored-By` line only.
- No secrets, .vsix, build output or links to chat sessions in commits.

## Definition of done
- `npx tsc --noEmit`, `npm test` and `npm run eval -- --selftest` pass.
- New logic has tests; user-facing text has English and Vietnamese.
- Agent behaviour changes: eval run with at least one real local model, result in the PR.
