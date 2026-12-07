# Release

Everything for distributing Local AI Router, kept out of the project root.

| Folder | Content | In git |
|---|---|---|
| `vsix/` | Packaged extension, one file per version (`local-ai-router-<version>.vsix`). Install the newest one. | no (`*.vsix` is ignored) |
| `skills/` | `ai-router-skills.zip`: the skill pack to unzip into `~/.ai-router/skills/`. | no |
| `notes/` | Release notes to paste into a GitHub release. | yes |
| `docs/` | Plan and comparison with other assistants. | yes |
| `images/` | Screenshots for the README and the Marketplace. | yes |

New version: `npm run package`, then move the vsix here: `mv local-ai-router-*.vsix release/vsix/`.
README.md, CHANGELOG.md, LICENSE and AGENTS.md stay in the project root: VS Code packaging and coding agents read them there.
