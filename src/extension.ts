import * as vscode from "vscode";
import { answerLang, ask, AssistantDeps, prices } from "./assistant";
import { ChatView } from "./chatView";
import { ProcessManager } from "./shell";
import { McpManager } from "./mcp";
import { SemanticIndex } from "./rag";
import { registerProposalProvider } from "./apply";
import { setTranslator, t } from "./i18n";
import { DEFAULT_PATTERNS, parseIgnoreFile } from "./privacy";
import { benchmark, describe, inspect, ModelProfile } from "./profiler";
import { ClaudeProvider } from "./providers/claude";
import { Provider } from "./providers/types";
import { buildProviders, discover, EndpointConfig, ProviderEntry } from "./registry";
import { LocalCandidate } from "./router";
import { Node, ProvidersView } from "./providersView";
import { setBuiltinSkillsFolder, SkillLibrary } from "./skills";
import { CheckpointStore } from "./checkpoints";
import { registerRouterParticipant, RouterModelProvider, VENDOR } from "./vscodeChat";
import { fmtTokens, UsageTracker } from "./usage";
import { LocalInlineProvider, pickInlineModel } from "./inline";
import { installLmStudio, installOllama, localNeed, promptLocalSetup, pullModels, signInClaude, startLocalAi } from "./setup";

const KEY_SECRET = "localAiRouter.claudeApiKey";
const PROFILES_KEY = "localAiRouter.profiles";

export function activate(context: vscode.ExtensionContext): void {
  setTranslator(vscode.l10n.t);
  const log = vscode.window.createOutputChannel("AI Router");
  const chatView = new ChatView(context);
  registerProposalProvider(context);
  CheckpointStore.register(context);
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  status.command = "localAiRouter.showUsage";
  status.show();
  const inlineStatus = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 99);
  inlineStatus.command = "localAiRouter.toggleInline";
  inlineStatus.show();

  const config = () => vscode.workspace.getConfiguration("localAiRouter");
  const claude = new ClaudeProvider(
    async () => (await context.secrets.get(KEY_SECRET)) || undefined,
    () => config().get<string>("claude.model", "claude-opus-5-5"),
  );

  let entries: ProviderEntry[] = [];
  let profiles = new Map<string, ModelProfile>(Object.entries(context.globalState.get<Record<string, ModelProfile>>(PROFILES_KEY, {})));
  const view = new ProvidersView((key) => profiles.get(key));
  context.subscriptions.push(
    log,
    status,
    inlineStatus,
    vscode.window.registerTreeDataProvider("localAiRouter.providers", view),
    vscode.window.registerWebviewViewProvider(ChatView.id, chatView, { webviewOptions: { retainContextWhenHidden: true } }),
  );

  const saveProfiles = () => context.globalState.update(PROFILES_KEY, Object.fromEntries(profiles));

  const usage = new UsageTracker(context.globalState, () => updateStatus());
  const updateStatus = () => {
    const u = usage.today;
    const p = prices();
    status.text = `$(hubot) Local ${u.localRequests} · Claude ${fmtTokens(u.claudeInput + u.claudeOutput)}`;
    status.tooltip = new vscode.MarkdownString(
      [
        `**${t("AI Router today")}**`,
        `- ${t("Requests run locally: {0}", u.localRequests)}`,
        `- ${t("Requests sent to Claude: {0} ({1} in, {2} out, {3} from cache)", u.claudeRequests, fmtTokens(u.claudeInput), fmtTokens(u.claudeOutput), fmtTokens(u.claudeCachedInput))}`,
        `- ${t("Estimated Claude cost: ${0}", UsageTracker.cost(u, p).toFixed(3))}`,
        `- ${t("Estimated savings from local AI: ${0}", UsageTracker.saved(u, p).toFixed(3))}`,
        "",
        t("Click for daily and monthly details"),
      ].join("\n"),
    );
  };
  updateStatus();

  const localCandidates = (): LocalCandidate[] =>
    entries.flatMap((e) =>
      e.provider.location === "local" && e.status.state === "online"
        ? e.status.models.flatMap((m) => {
            const profile = profiles.get(`${e.provider.id}/${m.id}`);
            return profile ? [{ provider: e.provider, profile }] : [];
          })
        : [],
    );

  // .aiignore per workspace folder, cached and refreshed when the file changes.
  const ignoreCache = new Map<string, string[]>();
  const ignorePatterns = async (folder?: vscode.WorkspaceFolder): Promise<string[]> => {
    const extra = config().get<string[]>("privacy.extraPatterns", []);
    if (!folder) return [...DEFAULT_PATTERNS, ...extra];
    const k = folder.uri.toString();
    if (!ignoreCache.has(k)) {
      let fromFile: string[] = [];
      try {
        const bytes = await vscode.workspace.fs.readFile(vscode.Uri.joinPath(folder.uri, ".aiignore"));
        fromFile = parseIgnoreFile(new TextDecoder().decode(bytes));
      } catch {
        // No .aiignore: defaults only.
      }
      ignoreCache.set(k, fromFile);
    }
    return [...DEFAULT_PATTERNS, ...extra, ...ignoreCache.get(k)!];
  };
  const watcher = vscode.workspace.createFileSystemWatcher("**/.aiignore");
  watcher.onDidChange(() => ignoreCache.clear());
  watcher.onDidCreate(() => ignoreCache.clear());
  watcher.onDidDelete(() => ignoreCache.clear());
  context.subscriptions.push(watcher);

  setBuiltinSkillsFolder(vscode.Uri.joinPath(context.extensionUri, ".ai-skills"));
  const skills = new SkillLibrary(log);
  context.subscriptions.push(
    skills,
    skills.onDidChange((list) => {
      view.setSkillCount(list.length);
      chatView.skillsChanged();
    }),
  );
  void skills.reload();
  const shell = new ProcessManager();
  const mcp = new McpManager(context, log);
  // Embeddings come from the first local server that is online (Ollama preferred).
  const embedEndpoint = () => {
    const online = entries.filter((e) => e.provider.location === "local" && e.status.state === "online");
    const kindOf = (p: Provider) => (p as unknown as { kind?: string }).kind;
    const e = online.find((x) => kindOf(x.provider) === "ollama") ?? online.find((x) => kindOf(x.provider) === "openai");
    return e ? { kind: kindOf(e.provider) === "ollama" ? ("ollama" as const) : ("openai" as const), baseUrl: (e.provider as unknown as { baseUrl: string }).baseUrl } : undefined;
  };
  const rag = new SemanticIndex(context.storageUri ?? context.globalStorageUri, embedEndpoint, log);
  context.subscriptions.push(shell, mcp, rag);
  skills.setEmbedder((texts, kind) => rag.embedTexts(texts, kind));
  const deps: AssistantDeps = { claude, usage, log, locals: localCandidates, ignorePatterns, skills, sink: () => chatView.reveal(), shell, mcp, rag };
  chatView.setDeps(deps);

  // VS Code's own Chat: models in the model picker, and the @router participant.
  let modelProvider: RouterModelProvider | undefined;
  try {
    modelProvider = new RouterModelProvider(deps);
    context.subscriptions.push(vscode.lm.registerLanguageModelChatProvider(VENDOR, modelProvider));
    registerRouterParticipant(context, deps);
  } catch (err) {
    log.appendLine(`VS Code chat integration unavailable: ${err instanceof Error ? err.message : String(err)}`);
  }

  const inlineProvider = new LocalInlineProvider(localCandidates, log);
  context.subscriptions.push(inlineProvider);
  const updateInlineStatus = () => {
    const on = config().get<boolean>("inlineSuggest.enabled", true);
    const m = pickInlineModel(localCandidates(), config().get<string>("inlineSuggest.model") || undefined);
    inlineStatus.text = on ? `$(sparkle) ${m ? m.profile.modelId : t("no local model")}` : "$(circle-slash) " + t("Suggestions off");
    inlineStatus.tooltip = on
      ? m
        ? t("Inline suggestions by {0} ({1}). Click to turn off.", m.profile.modelId, m.profile.fim ? "FIM" : "chat")
        : t("Inline suggestions need a local model. Click to turn off.")
      : t("Inline suggestions are off. Click to turn on.");
  };

  context.subscriptions.push(
    vscode.languages.registerInlineCompletionItemProvider({ pattern: "**" }, inlineProvider),
    vscode.commands.registerCommand("localAiRouter.diagnoseInline", () => inlineProvider.diagnose()),
    vscode.commands.registerCommand("localAiRouter.generateTests", () => ask(deps, { kind: "tests" })),
  );

  const refresh = async () => {
    view.setScanning();
    const endpoints = config().get<EndpointConfig[]>("endpoints", []);
    const providers: Provider[] = buildProviders(endpoints, claude);
    const urls = new Map(endpoints.map((e, i) => [`${e.kind}-${i}`, e.url]));
    entries = await discover(providers, urls, config().get<number>("discoveryTimeoutMs", 1500));

    // Read each local model's context length and FIM support; keep measured speeds.
    await Promise.all(
      entries.flatMap((e) =>
        e.provider.location === "local" && e.status.state === "online"
          ? e.status.models.map(async (m) => {
              const key = `${e.provider.id}/${m.id}`;
              profiles.set(key, await inspect(e.provider, m, profiles.get(key)));
            })
          : [],
      ),
    );
    await saveProfiles();
    const need = (await localNeed(entries)).need;
    view.setSetupNeed(need);
    view.setEntries(entries);
    updateInlineStatus();
    modelProvider?.refresh();
    void promptLocalSetup(context, entries, refresh);

    const found = entries.filter((e) => e.status.state === "online");
    const modelCount = found.reduce((n, e) => n + (e.status.state === "online" ? e.status.models.length : 0), 0);
    log.appendLine(
      `[${new Date().toLocaleTimeString()}] ${t("Scan finished: {0} ({1} models)", found.map((e) => e.provider.name).join(", ") || t("no AI found"), modelCount)}`,
    );
  };

  const runBenchmark = async (targets: LocalCandidate[]) => {
    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: t("Measuring local model speed"), cancellable: true },
      async (progress, token) => {
        const ctrl = new AbortController();
        token.onCancellationRequested(() => ctrl.abort());
        for (const [i, c] of targets.entries()) {
          if (ctrl.signal.aborted) break;
          progress.report({ message: `${c.profile.modelId} (${i + 1}/${targets.length})`, increment: 100 / targets.length });
          try {
            const p = await benchmark(c.provider, c.profile, ctrl.signal);
            profiles.set(p.key, p);
            log.appendLine(t("Measured {0}: {1}", p.modelId, describe(p)));
          } catch (err) {
            log.appendLine(t("Could not measure {0}: {1}", c.profile.modelId, err instanceof Error ? err.message : String(err)));
          }
        }
      },
    );
    await saveProfiles();
    view.setEntries(entries);
  };

  context.subscriptions.push(
    vscode.commands.registerCommand("localAiRouter.refresh", refresh),
    vscode.commands.registerCommand("localAiRouter.openChat", () => chatView.reveal()),
    vscode.commands.registerCommand("localAiRouter.mcpServers", () => mcp.showStatus()),
    vscode.commands.registerCommand("localAiRouter.buildSemanticIndex", async () => {
      const summary = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: t("Building the semantic index"), cancellable: true },
        (progress, token) => {
          const ac = new AbortController();
          token.onCancellationRequested(() => ac.abort());
          return rag.update((m) => progress.report({ message: m }), ac.signal, true);
        },
      );
      vscode.window.showInformationMessage(summary);
    }),
    vscode.commands.registerCommand("localAiRouter.semanticSearch", async () => {
      const q = await vscode.window.showInputBox({ prompt: t("Search the project by meaning"), placeHolder: t("e.g. where is the CAN timeout handled") });
      if (!q) return;
      const { hits, note } = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: t("Searching...") },
        (progress) => rag.search(q, 12, () => false, (m) => progress.report({ message: m })),
      );
      if (note) vscode.window.showWarningMessage(note);
      const pick = await vscode.window.showQuickPick(
        hits.map((h) => ({
          label: `${h.path}:${h.start}`,
          description: h.label,
          detail: h.text.replace(/\s+/g, " ").slice(0, 160),
          hit: h,
        })),
        { placeHolder: hits.length ? q : t("No matching passages.") },
      );
      if (!pick) return;
      const root = vscode.workspace.workspaceFolders?.[0];
      if (!root) return;
      const uri = vscode.Uri.joinPath(root.uri, pick.hit.path);
      if (uri.path.toLowerCase().endsWith(".pdf")) return void vscode.commands.executeCommand("vscode.open", uri);
      const doc = await vscode.window.showTextDocument(uri);
      const pos = new vscode.Position(pick.hit.start - 1, 0);
      doc.selection = new vscode.Selection(pos, pos);
      doc.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.AtTop);
    }),
    vscode.commands.registerCommand("localAiRouter.openChatInEditor", () => chatView.openInEditor()),
    vscode.commands.registerCommand("localAiRouter.showSkills", () => skills.show()),
    vscode.commands.registerCommand("localAiRouter.openSkillsFolder", () => skills.openFolder()),
    vscode.commands.registerCommand("localAiRouter.reloadSkills", async () => {
      const list = await skills.reload();
      vscode.window.showInformationMessage(t("Skills loaded: {0}", String(list.length)));
    }),
    vscode.commands.registerCommand("localAiRouter.signInClaude", () =>
      signInClaude(() => vscode.commands.executeCommand("localAiRouter.setClaudeKey") as Thenable<void> as Promise<void>, refresh),
    ),
    vscode.commands.registerCommand("localAiRouter.setupLocalAi", async () => {
      const { need, state } = await localNeed(entries);
      if (need === "install") {
        const a = t("Install Ollama");
        const b = t("Install LM Studio");
        const r = await vscode.window.showQuickPick(
          [
            { label: a, detail: t("Recommended. Free, runs models like Qwen and Gemma, works with this extension out of the box.") },
            { label: b, detail: t("App with a model browser. Turn on its local server after loading a model.") },
          ],
          { title: t("Install local AI") },
        );
        if (r?.label === a) await installOllama();
        if (r?.label === b) await installLmStudio();
      } else if (need === "start") {
        await startLocalAi(state, refresh);
      } else {
        await pullModels(refresh);
      }
    }),
    vscode.commands.registerCommand("localAiRouter.pullModels", () => pullModels(refresh)),
    vscode.commands.registerCommand("localAiRouter.toggleInline", async () => {
      const on = config().get<boolean>("inlineSuggest.enabled", true);
      await config().update("inlineSuggest.enabled", !on, vscode.ConfigurationTarget.Global);
      updateInlineStatus();
    }),
    vscode.commands.registerCommand("localAiRouter.signOutClaude", async () => {
      await context.secrets.delete(KEY_SECRET);
      if ((await claude.authMode()) === "signin") {
        const out = t("Sign out");
        const r = await vscode.window.showInformationMessage(t("You are signed in with the browser (ant). Sign out of that too?"), out);
        if (r === out) {
          const term = vscode.window.createTerminal({ name: t("Claude sign-in") });
          term.show();
          term.sendText("ant auth logout");
        }
      }
      vscode.window.showInformationMessage(t("Claude API key removed."));
      setTimeout(() => void refresh(), 2000);
    }),
    vscode.commands.registerCommand("localAiRouter.ask", () => ask(deps)),
    vscode.commands.registerCommand("localAiRouter.askOnline", () => ask(deps, { kind: "custom", forceOnline: true })),
    vscode.commands.registerCommand("localAiRouter.askOpenFiles", () => ask(deps, { kind: "custom", multiFile: true })),
    vscode.commands.registerCommand("localAiRouter.explain", () => ask(deps, { kind: "explain" })),
    vscode.commands.registerCommand("localAiRouter.analyze", () => ask(deps, { kind: "analyze" })),
    vscode.commands.registerCommand("localAiRouter.comment", () => ask(deps, { kind: "comment" })),
    vscode.commands.registerCommand("localAiRouter.refactor", () => ask(deps, { kind: "refactor" })),

    vscode.commands.registerCommand("localAiRouter.benchmark", async (node?: Node) => {
      const all = localCandidates().filter((c) => !c.profile.isEmbedding);
      if (node?.kind === "model") {
        const one = all.find((c) => c.provider.id === node.entry.provider.id && c.profile.modelId === node.model.id);
        if (one) return runBenchmark([one]);
      }
      if (!all.length) {
        vscode.window.showWarningMessage(t("No local model to measure yet."));
        return;
      }
      await runBenchmark(all);
    }),

    vscode.commands.registerCommand("localAiRouter.pinModel", async (node?: Node) => {
      if (node?.kind !== "model" || node.entry.provider.location !== "local") return;
      const key = `${node.entry.provider.id}/${node.model.id}`;
      await config().update("localModel", key, vscode.ConfigurationTarget.Global);
      vscode.window.showInformationMessage(t("{0} will always be used for local tasks.", node.model.id));
    }),

    vscode.commands.registerCommand("localAiRouter.showUsage", async () => {
      const p = prices();
      const row = (name: string, b: typeof usage.today) =>
        `| ${name} | ${b.localRequests} | ${b.claudeRequests} | ${fmtTokens(b.claudeInput)} / ${fmtTokens(b.claudeOutput)} | ${fmtTokens(b.claudeCachedInput)} | $${UsageTracker.cost(b, p).toFixed(3)} | $${UsageTracker.saved(b, p).toFixed(3)} |`;
      const md = [
        `# ${t("AI Router: token usage")}`,
        "",
        `| | Local | Claude | ${t("Claude tokens (in/out)")} | ${t("From cache")} | ${t("Cost")} | ${t("Saved by local AI")} |`,
        "|---|---|---|---|---|---|---|",
        row(t("Today"), usage.today),
        row(t("This month"), usage.month),
        "",
        t("Budget: {0} tokens/day, {1} tokens/month (0 = unlimited).", fmtTokens(config().get<number>("budget.dailyTokens", 200000)), fmtTokens(config().get<number>("budget.monthlyTokens", 3000000))),
        "",
        t("\"Saved\" is the estimated cost if local requests and the compressed-away context had been sent to Claude."),
      ].join("\n");
      const doc = await vscode.workspace.openTextDocument({ language: "markdown", content: md });
      await vscode.commands.executeCommand("markdown.showPreview", doc.uri);
    }),

    vscode.commands.registerCommand("localAiRouter.resetUsage", async () => {
      const clear = t("Clear");
      const ok = await vscode.window.showWarningMessage(t("Clear all token usage data?"), { modal: true }, clear);
      if (ok === clear) await usage.reset();
    }),

    vscode.commands.registerCommand("localAiRouter.createAiIgnore", async () => {
      const folder = vscode.workspace.workspaceFolders?.[0];
      if (!folder) return;
      const uri = vscode.Uri.joinPath(folder.uri, ".aiignore");
      try {
        await vscode.workspace.fs.stat(uri);
      } catch {
        const tpl = [
          "# Files matching these patterns are only handled by local AI, never sent online.",
          "# File khớp các mẫu dưới đây chỉ được xử lý bằng AI local, không bao giờ gửi lên online.",
          "# Syntax like .gitignore / Cú pháp giống .gitignore. Always blocked / Luôn chặn: .env*, *.pem, *.key, id_rsa*, secrets/",
          "",
          "config/production/**",
          "**/*.secret.*",
          "",
        ].join("\n");
        await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(tpl));
      }
      await vscode.window.showTextDocument(uri);
    }),

    vscode.commands.registerCommand("localAiRouter.setClaudeKey", async () => {
      const key = await vscode.window.showInputBox({
        title: t("Claude API key"),
        prompt: t("Get a key at platform.claude.com. It is stored in VS Code SecretStorage, never in settings files."),
        password: true,
        ignoreFocusOut: true,
        validateInput: (v) => (v.trim().startsWith("sk-ant-") ? undefined : t("Claude keys start with sk-ant-")),
      });
      if (key) {
        await context.secrets.store(KEY_SECRET, key.trim());
        vscode.window.showInformationMessage(t("Claude API key saved."));
        await refresh();
      }
    }),

    vscode.commands.registerCommand("localAiRouter.clearClaudeKey", async () => {
      await context.secrets.delete(KEY_SECRET);
      vscode.window.showInformationMessage(t("Claude API key removed."));
      await refresh();
    }),

    vscode.commands.registerCommand("localAiRouter.testModel", async (node?: Node) => {
      let target = node?.kind === "model" ? { provider: node.entry.provider, model: node.model.id } : undefined;
      if (!target) {
        const picks = entries.flatMap((e) =>
          e.status.state === "online"
            ? e.status.models.map((m) => ({ label: m.id, description: `${e.provider.name} · ${e.provider.location}`, provider: e.provider }))
            : [],
        );
        if (!picks.length) {
          vscode.window.showWarningMessage(t("No models found. Start Ollama or LM Studio, then scan again."));
          return;
        }
        const pick = await vscode.window.showQuickPick(picks, { title: t("Pick a model to test") });
        if (!pick) return;
        target = { provider: pick.provider, model: pick.label };
      }
      if (target.provider.location === "online") {
        const go = t("Continue");
        const ok = await vscode.window.showWarningMessage(t("Testing {0} uses paid Claude tokens. Continue?", target.model), { modal: true }, go);
        if (ok !== go) return;
      }
      const prompt = await vscode.window.showInputBox({
        title: `Test ${target.model}`,
        value: answerLang() === "vi" ? "Viết một hàm TypeScript đảo ngược chuỗi, kèm một câu giải thích." : "Write a TypeScript function that reverses a string, with a one-sentence explanation.",
        ignoreFocusOut: true,
      });
      if (!prompt) return;

      const { provider, model } = target;
      const sink = await chatView.reveal();
      sink.user(prompt, `Test · ${provider.name}`);
      const signal = sink.begin({ location: provider.location, model });
      const started = Date.now();
      try {
        const result = await provider.chat(model, [{ role: "user", content: prompt }], { signal, maxTokens: 1024, onToken: (s) => sink.append(s) });
        const tokens = result.inputTokens !== undefined ? ` · ${t("{0} tokens in / {1} tokens out", result.inputTokens, result.outputTokens ?? "?")}` : "";
        sink.end(`${t("{0} s", ((Date.now() - started) / 1000).toFixed(1))}${tokens}`);
        if (provider.location === "online") await usage.recordClaude(result.inputTokens ?? 0, result.outputTokens ?? 0, result.cachedInputTokens ?? 0);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (err instanceof Error && (err.name === "AbortError" || err.name === "APIUserAbortError")) sink.end(t("Stopped"));
        else sink.fail(t("Error: {0}", msg));
      }
    }),

    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("localAiRouter.endpoints") || e.affectsConfiguration("localAiRouter.claude.model")) void refresh();
      if (e.affectsConfiguration("localAiRouter")) {
        updateStatus();
        updateInlineStatus();
      }
    }),
  );

  void refresh();
}

export function deactivate(): void {}
