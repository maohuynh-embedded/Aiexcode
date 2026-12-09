---
name: pull-request-workflow
description: Branch and pull request workflow on GitHub: feature branches, PR description and template, CI checks, review, branch protection, squash merge, gh CLI; tạo pull request, PR, review code, merge vào main, bảo vệ nhánh main
---
Rule: nothing goes to `main` directly. Every change: branch → PR → green CI → review/test by the owner → squash merge.

1. **Branch** from an up-to-date main: `git switch main && git pull --ff-only && git switch -c fix/<short-topic>` (`feat/`, `fix/`, `skills/`, `release/<version>`).
2. **Commit** small logical steps; run the project's checks locally first (AGENTS.md "Done when").
3. **Push and open the PR**: `git push -u origin HEAD`, then `gh pr create --base main --fill` (or the web UI). Fill the template: what and why, linked issue/ticket, how it was tested, risks. Open as draft while work continues (`--draft`).
4. **CI** must be green (type check, tests, packaging). A red check is fixed on the branch with a new commit; never merge red, never disable a test to get green.
5. **Review**: the reviewer tests the built artifact (e.g. the .vsix from the CI artifacts), comments in the PR; the author answers each comment with a fix or a reason.
6. **Merge**: `gh pr merge --squash --delete-branch` only after approval. Update local main afterwards.
7. **Protect main** once per repo (admin): require a PR, require the CI check, block force pushes: Settings → Branches → Branch protection rule (or Rulesets).

Done when: the PR is merged with green CI and the owner's approval, and the branch is deleted.
