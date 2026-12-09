---
name: gitlab-workflow
description: GitLab workflow: merge requests (MR), .gitlab-ci.yml pipelines (stages, jobs, artifacts, rules), protected branches, approvals, issues and boards, glab CLI, GitLab runners for embedded builds; quy trình GitLab, merge request, pipeline CI
---
1. **Branch + MR**: `git switch -c feat/<topic>`, push, `glab mr create --target-branch main --fill --draft` (or web). Link the issue (`Closes #12`) so it closes on merge.
2. **Protected branches**: Settings → Repository → Protected branches: `main` allowed to merge = Maintainers, allowed to push = No one. Settings → Merge requests: "Pipelines must succeed", "All threads must be resolved", squash = encourage/require. Approval rules (Premium) or a CODEOWNERS file for required reviewers.
3. **Pipeline** in `.gitlab-ci.yml`:
```yaml
stages: [build, test, package]
default: { image: node:20 }
build:   { stage: build,   script: [npm ci, npx tsc --noEmit] }
test:    { stage: test,    script: [npm ci, npm test], artifacts: { reports: { junit: report.xml } } }
package: { stage: package, script: [npm ci, npm run package], artifacts: { paths: [release/vsix/*.vsix], expire_in: 2 weeks } }
workflow:
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
```
   Embedded: a tagged self-hosted runner with the cross compiler / debugger (`tags: [arm-gcc]`), cache the toolchain, publish map/hex/elf as artifacts, JUnit XML from unit tests (Unity, GoogleTest `--gtest_output=xml`) and Cobertura coverage (`coverage_report`) so the MR shows results.
4. **Review**: reviewers comment on lines; the author resolves threads with commits; "Pipelines must succeed" blocks merging red MRs.
5. **Release**: tag `vX.Y.Z` on main after merge; a `release` job (`release-cli`) creates the GitLab release with the artifacts.
6. **Issues/boards** for Scrum: labels `type::bug`, `priority::high`, milestones = sprints, board columns To do / Doing / Review / Done.

Done when the MR is merged with a green pipeline, threads resolved and approvals given.
