## What and why
<!-- One or two sentences: the problem and the change. Link the issue / Jira ticket. -->

## Type
- [ ] Fix
- [ ] Feature
- [ ] Skills / docs only
- [ ] Release (version bump + CHANGELOG)

## How it was tested
- [ ] `npx tsc --noEmit` and `npm test` pass (CI green)
- [ ] `npm run eval -- --selftest` passes
- [ ] Tried in VS Code with the built .vsix (describe: model, scenario, result)
- [ ] Eval with a real model when agent behaviour changed (`npm run eval -- --model ...`, paste the summary row)

## Checklist
- [ ] New logic is in a `*Core.ts` file with tests in test/core.test.ts
- [ ] User-facing text uses `t()` and has a Vietnamese translation
- [ ] CHANGELOG.md updated (version is bumped only in the release PR)
- [ ] No secrets, .vsix or session links in the commits
