## Local AI Router 0.14.7 (preview)

Chat with local AI first (Ollama, LM Studio, llama.cpp, Jan) and Claude only for advanced tasks, inside VS Code.

### Install
1. Download `local-ai-router-0.14.7.vsix` below.
2. VS Code → Extensions view → `…` menu → **Install from VSIX…** (or `code --install-extension local-ai-router-0.14.7.vsix`).
3. Needs VS Code 1.104+. For local AI install Ollama and pull a model (`/pull` in the chat). Claude is optional (AI Router: Sign in to Claude).
4. Open the chat: AI Router icon in the right side bar, or `Cmd/Ctrl+Alt+A`.

90 skills now ship inside the extension: no skill pack to unzip.

### New in 0.14.7
- **"Continue" goes on where the agent stopped:** "tiếp tục" / "continue" after an agent run reuses that run's messages; later turns keep the steps done and the unfinished tasks, so the model does not redo them.
- **No more hangs:** a local server that stops sending data (e.g. Ollama stuck in "Stopping...") fails after 5 min without a first byte or 2 min of silence and is retried once.
- **Agent recovers instead of stopping:** empty or thinking-only replies are asked again without thinking, cut-off answers are continued, printed code is saved with write_file, and `write_file` refuses to damage a file (placeholders, thinking text, cutting a large file).
- **Steadier Ollama:** chat, agent and inline suggestions use fixed context sizes, so the model is not reloaded between requests; local chat answers are capped.
- **Built-in skills (90):** test tools, test case design (positive/negative, black-box/white-box, MC/DC), standards (ISO 26262, ISO 21448 SOTIF, ISO/SAE 21434, IEC 61508, ASPICE 4.0, MISRA C/C++, SEI CERT C, ISO 25010), workflow (pull requests, GitLab, V-model, Scrum, release versioning). The project's own test tool is preferred; commercial tool skills are picked only when asked for or used.
- **Generate tests** asks for positive, negative and boundary cases and branch coverage.
- `edit_file` keeps the file's indentation (tabs stay tabs).

### Measured
Eval with gemma4:12b: 20 of 23 tasks solved (C, Python, JavaScript), 0 failed edits. 0.14.6 solved 5 of 7 C tasks.

Full list: CHANGELOG.md. Please report problems in Issues.
