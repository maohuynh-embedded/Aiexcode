import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vscode from "vscode";
import { loadConfig } from "@anthropic-ai/sdk/core/credentials";
import { t } from "./i18n";
import { ProviderEntry } from "./registry";

const HOME = os.homedir();
// VS Code started from the Dock does not see the shell PATH, so also look in the usual install folders.
const EXTRA_BIN = ["/opt/homebrew/bin", "/usr/local/bin", path.join(HOME, "go", "bin"), path.join(HOME, ".lmstudio", "bin"), path.join(HOME, ".local", "bin")];

function run(cmd: string, args: string[]): Promise<string | undefined> {
  return new Promise((resolve) =>
    execFile(cmd, args, { timeout: 4000, env: { ...process.env, PATH: [process.env.PATH, ...EXTRA_BIN].join(path.delimiter) } }, (err, stdout, stderr) =>
      resolve(err ? undefined : `${stdout}${stderr}`),
    ),
  );
}

export async function findBinary(name: string): Promise<string | undefined> {
  for (const dir of EXTRA_BIN) {
    const p = path.join(dir, process.platform === "win32" ? `${name}.exe` : name);
    if (existsSync(p)) return p;
  }
  const out = await run(process.platform === "win32" ? "where" : "which", [name]);
  return out?.split(/\r?\n/)[0]?.trim() || undefined;
}

export interface LocalInstallState {
  ollamaInstalled: boolean;
  lmStudioInstalled: boolean;
}

export async function detectInstalled(): Promise<LocalInstallState> {
  const ollamaApp = process.platform === "darwin" && existsSync("/Applications/Ollama.app");
  const lmApp =
    (process.platform === "darwin" && existsSync("/Applications/LM Studio.app")) ||
    existsSync(path.join(HOME, ".lmstudio"));
  return {
    ollamaInstalled: ollamaApp || Boolean(await findBinary("ollama")),
    lmStudioInstalled: lmApp || Boolean(await findBinary("lms")),
  };
}

import { baseSuggestion, ModelSuggestion } from "./suggest";
export type { ModelSuggestion };

/** Ollama models that fit this machine's memory. Override with localAiRouter.setup.suggestedModels. */
export function suggestModels(totalGB = os.totalmem() / 1024 ** 3): ModelSuggestion {
  const custom = vscode.workspace.getConfiguration("localAiRouter").get<Partial<ModelSuggestion>>("setup.suggestedModels", {});
  return { ...baseSuggestion(totalGB), ...custom };
}

function runInTerminal(name: string, command: string): vscode.Terminal {
  const term = vscode.window.createTerminal({ name });
  term.show();
  term.sendText(command);
  return term;
}

export type SetupNeed = "none" | "install" | "start" | "pullModel";

/** What the user still has to do before local AI works. */
export async function localNeed(entries: ProviderEntry[]): Promise<{ need: SetupNeed; state: LocalInstallState }> {
  const locals = entries.filter((e) => e.provider.location === "local");
  const running = locals.filter((e) => e.status.state === "online");
  const models = running.reduce((n, e) => n + (e.status.state === "online" ? e.status.models.length : 0), 0);
  const state = await detectInstalled();
  if (running.length && models) return { need: "none", state };
  if (running.length) return { need: "pullModel", state };
  return { need: state.ollamaInstalled || state.lmStudioInstalled ? "start" : "install", state };
}

export async function installOllama(): Promise<void> {
  await vscode.env.openExternal(vscode.Uri.parse("https://ollama.com/download"));
}

export async function installLmStudio(): Promise<void> {
  await vscode.env.openExternal(vscode.Uri.parse("https://lmstudio.ai"));
}

export async function startLocalAi(state: LocalInstallState, refresh: () => Promise<void>): Promise<void> {
  if (state.ollamaInstalled) {
    if (process.platform === "darwin" && existsSync("/Applications/Ollama.app")) {
      await run("open", ["-a", "Ollama"]);
    } else {
      runInTerminal("Ollama", "ollama serve");
    }
  } else if (state.lmStudioInstalled) {
    const lms = await findBinary("lms");
    if (lms) runInTerminal("LM Studio", `"${lms}" server start`);
    else if (process.platform === "darwin") await run("open", ["-a", "LM Studio"]);
    vscode.window.showInformationMessage(t("In LM Studio, load a model and turn on the local server (Developer tab)."));
  }
  setTimeout(() => void refresh(), 4000);
}

/** Downloads the suggested models with `ollama pull` in a terminal, then rescans when it finishes. */
export async function pullModels(refresh: () => Promise<void>, which?: (keyof ModelSuggestion)[]): Promise<void> {
  const s = suggestModels();
  const ram = Math.round(os.totalmem() / 1024 ** 3);
  const items = [
    { label: s.chat, description: t("chat, explain, refactor"), picked: !which || which.includes("chat") },
    { label: s.autocomplete, description: t("inline code suggestions"), picked: !which || which.includes("autocomplete") },
  ];
  const picks = await vscode.window.showQuickPick(items, {
    canPickMany: true,
    title: t("Models suggested for this machine ({0} GB RAM)", ram),
    placeHolder: t("Downloaded with ollama pull. You can change the suggestions in settings."),
  });
  if (!picks?.length) return;
  const term = runInTerminal(t("Download models"), picks.map((p) => `ollama pull ${p.label}`).join(" && "));
  const sub = vscode.window.onDidCloseTerminal((closed) => {
    if (closed === term) {
      sub.dispose();
      void refresh();
    }
  });
  vscode.window.showInformationMessage(t("Downloading in the terminal. Press Scan again when it finishes."), t("Scan again")).then((b) => {
    if (b) void refresh();
  });
}

let promptedThisSession = false;

/** Shown once per session when local AI is missing. */
export async function promptLocalSetup(ctx: vscode.ExtensionContext, entries: ProviderEntry[], refresh: () => Promise<void>): Promise<void> {
  if (promptedThisSession || ctx.globalState.get<boolean>("localAiRouter.setupDismissed")) return;
  const { need, state } = await localNeed(entries);
  if (need === "none") return;
  promptedThisSession = true;
  const never = t("Don't show again");
  if (need === "install") {
    const a = t("Install Ollama");
    const b = t("Install LM Studio");
    const r = await vscode.window.showInformationMessage(
      t("No local AI found on this machine. Install Ollama (recommended) or LM Studio to run AI for free, without using Claude tokens."),
      a, b, never,
    );
    if (r === a) await installOllama();
    if (r === b) await installLmStudio();
    if (r === never) await ctx.globalState.update("localAiRouter.setupDismissed", true);
  } else if (need === "start") {
    const a = t("Start it");
    const r = await vscode.window.showInformationMessage(
      state.ollamaInstalled ? t("Ollama is installed but not running.") : t("LM Studio is installed but its server is not running."),
      a, never,
    );
    if (r === a) await startLocalAi(state, refresh);
    if (r === never) await ctx.globalState.update("localAiRouter.setupDismissed", true);
  } else {
    const s = suggestModels();
    const a = t("Download models");
    const r = await vscode.window.showInformationMessage(
      t("Local AI is running but has no models. Suggested for this machine: {0} (chat) and {1} (suggestions).", s.chat, s.autocomplete),
      a, never,
    );
    if (r === a) await pullModels(refresh);
    if (r === never) await ctx.globalState.update("localAiRouter.setupDismissed", true);
  }
}

// ── Claude sign-in ────────────────────────────────────────────────────────────

async function findAnt(): Promise<string | undefined> {
  const bin = await findBinary("ant");
  if (!bin) return undefined;
  // Apache Ant (the Java build tool) has the same name.
  const out = await run(bin, ["--version"]);
  return out && /apache ant/i.test(out) ? undefined : bin;
}

/** Browser sign-in with the Claude Console through the `ant` CLI; the SDK then finds the profile itself. */
export async function signInWithBrowser(refresh: () => Promise<void>): Promise<void> {
  const ant = await findAnt();
  if (!ant) {
    const install = t("Install with Homebrew");
    const docs = t("Open install guide");
    const r = await vscode.window.showInformationMessage(
      t("Browser sign-in uses Anthropic's `ant` command-line tool, which is not installed yet."),
      ...(process.platform === "darwin" ? [install] : []),
      docs,
    );
    if (r === install) {
      runInTerminal(t("Claude sign-in"), "brew install anthropics/tap/ant && ant auth login");
      waitForSignIn(refresh);
    }
    if (r === docs) await vscode.env.openExternal(vscode.Uri.parse("https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart"));
    return;
  }
  runInTerminal(t("Claude sign-in"), `"${ant}" auth login`);
  vscode.window.showInformationMessage(t("Approve the sign-in in the browser tab that opens. The extension picks it up automatically."));
  waitForSignIn(refresh);
}

function waitForSignIn(refresh: () => Promise<void>): void {
  const started = Date.now();
  const timer = setInterval(async () => {
    if (await loadConfig().catch(() => null)) {
      clearInterval(timer);
      vscode.window.showInformationMessage(t("Signed in to Claude."));
      await refresh();
    } else if (Date.now() - started > 10 * 60 * 1000) {
      clearInterval(timer);
    }
  }, 3000);
}

export async function signInClaude(setKey: () => Promise<void>, refresh: () => Promise<void>): Promise<void> {
  const items = [
    {
      id: "browser",
      label: `$(globe) ${t("Sign in with browser")}`,
      detail: t("Claude Console account (platform.claude.com). No key to copy. Uses the `ant` tool."),
    },
    { id: "key", label: `$(key) ${t("Paste an API key")}`, detail: t("Create a key at platform.claude.com → Settings → API Keys.") },
    { id: "page", label: `$(link-external) ${t("Open the API keys page")}`, detail: "https://platform.claude.com/settings/keys" },
  ];
  const pick = await vscode.window.showQuickPick(items, {
    title: t("Connect Claude"),
    placeHolder: t("Note: a claude.ai Pro/Max plan cannot be used here. The API needs a Console account with credits."),
  });
  if (pick?.id === "browser") await signInWithBrowser(refresh);
  if (pick?.id === "key") await setKey();
  if (pick?.id === "page") await vscode.env.openExternal(vscode.Uri.parse("https://platform.claude.com/settings/keys"));
}
