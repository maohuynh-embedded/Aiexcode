---
name: release-versioning
description: Versioning and releases: semantic versioning (major.minor.patch), CHANGELOG, release branches or release PRs, git tags, GitHub/GitLab releases with artifacts, release notes, hotfixes, pre-releases; đánh số phiên bản, phát hành, changelog, tag
---
1. **SemVer**: patch for fixes and small compatible features, minor for new features, major for breaking changes. Pre-1.0: minor may break; say so in the notes.
2. **Changelog**: every PR adds a line under `## Unreleased` in CHANGELOG.md (what changed for the user, not commit messages).
3. **Release only after testing**: features are merged and tested on main first. Then a `release/X.Y.Z` PR: bump the version (package.json, lock file, firmware version header), rename `Unreleased` to `X.Y.Z`, add release notes. Merge it when CI is green and the owner approves.
4. **Tag and publish** from main after the merge: `git tag -a vX.Y.Z -m "X.Y.Z" && git push origin vX.Y.Z`; create the release (GitHub `gh release create vX.Y.Z --notes-file ... artifact.vsix`, GitLab release job) with the built artifacts and checksums. Pre-release flag for previews.
5. **Never move a published tag**; fix with a new patch version.
6. **Hotfix**: branch from the release tag (`hotfix/X.Y.Z+1`), fix, PR to main (and to the maintenance branch if one exists), release as the next patch.
7. **Embedded**: version in the binary (build ID, git hash), map/elf/hex archived per release, release note lists requirement/issue IDs and test report references.
