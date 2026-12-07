---
name: bash-scripting
description: Write safe Bash/shell scripts for Linux and macOS: automation, build, test runners, loops over files, pipelines; viết script bash, shell, tự động hóa
---
```bash
#!/usr/bin/env bash
set -euo pipefail          # stop on errors, unset vars, failed pipes
IFS=$'\n\t'
usage() { echo "Usage: $0 <dir> [-n]"; exit 2; }
[[ $# -ge 1 ]] || usage
log() { printf '%s %s\n' "$(date +%T)" "$*" >&2; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
```
Rules:
- Quote every variable: `"$file"`; use arrays for argument lists: `args=(-v --out "$dir"); cmd "${args[@]}"`.
- Loop over files safely: `find . -name '*.log' -print0 | while IFS= read -r -d '' f; do ...; done`.
- Check tools exist: `command -v jq >/dev/null || { log "jq missing"; exit 1; }`.
- Return meaningful exit codes; send logs to stderr, data to stdout.
- Portable between Linux and macOS: avoid GNU-only flags (`sed -i` differs: use `sed -i.bak` or Python), `date -d` (GNU only).
- Timeouts for things that can hang: `timeout 60 cmd` (Linux; `gtimeout` on macOS).
- Lint with `shellcheck script.sh`. When logic grows beyond ~50 lines or needs parsing, switch to Python.
