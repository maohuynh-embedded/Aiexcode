---
name: windows-batch-powershell
description: Write Windows batch (.bat/.cmd) and PowerShell scripts for automation, build and test on Windows; viết script batch, cmd, powershell trên windows
---
**Batch (.bat/.cmd)**:
```bat
@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
if "%~1"=="" (echo Usage: %~nx0 ^<file^> & exit /b 2)
call build.bat || (echo Build failed & exit /b 1)
for %%F in (*.hex) do echo Flashing %%F
exit /b 0
```
- `%~dp0` = folder of the script; quote paths; `%%F` in scripts, `%F` on the command line; `!var!` inside loops with delayed expansion.
- Check `errorlevel` right after each command (`|| exit /b 1`); `exit /b <code>` so callers see failures.
- Escape `^ & | < > %` in echo text.

**PowerShell** (prefer for anything non-trivial):
- `$ErrorActionPreference = 'Stop'`; `Set-StrictMode -Version Latest`; `param([Parameter(Mandatory)][string]$Port)`.
- Paths with `Join-Path`, `Test-Path`; run tools with `& $exe @args` and check `$LASTEXITCODE`.
- Objects, not text: `Get-ChildItem *.log | Select-String 'ERROR'`.
- Execution policy: run with `powershell -ExecutionPolicy Bypass -File script.ps1` for local tools.

For cross-platform tools, prefer Python.
