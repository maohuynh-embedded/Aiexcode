import { t } from "./i18n";
import type { SetupNeed } from "./setup";
import * as vscode from "vscode";
import { describe, ModelProfile } from "./profiler";
import { ModelInfo } from "./providers/types";
import { ProviderEntry } from "./registry";

export type Node =
  | { kind: "provider"; entry: ProviderEntry }
  | { kind: "model"; entry: ProviderEntry; model: ModelInfo }
  | { kind: "hint"; label: string; command?: vscode.Command; icon?: string };

export class ProvidersView implements vscode.TreeDataProvider<Node> {
  private entries: ProviderEntry[] = [];
  private scanning = false;
  private setupNeed: SetupNeed = "none";
  private skillCount = -1;

  setSkillCount(n: number): void {
    this.skillCount = n;
    this.changed.fire();
  }

  private skillsNode(): Node[] {
    if (this.skillCount < 0) return [];
    const label = this.skillCount ? t("Skills: {0} loaded", String(this.skillCount)) : t("Skills: none yet. Click to add");
    return [{ kind: "hint", label, command: { command: "localAiRouter.showSkills", title: "" }, icon: "book" }];
  }

  setSetupNeed(need: SetupNeed): void {
    this.setupNeed = need;
  }

  private setupHints(): Node[] {
    switch (this.setupNeed) {
      case "install":
        return [
          { kind: "hint", label: t("No local AI found. Click to install"), command: { command: "localAiRouter.setupLocalAi", title: "" }, icon: "cloud-download" },
        ];
      case "start":
        return [{ kind: "hint", label: t("Local AI is installed but not running. Click to start"), command: { command: "localAiRouter.setupLocalAi", title: "" }, icon: "play" }];
      case "pullModel":
        return [{ kind: "hint", label: t("No local models yet. Click to download suggested models"), command: { command: "localAiRouter.pullModels", title: "" }, icon: "cloud-download" }];
      default:
        return [];
    }
  }
  private readonly changed = new vscode.EventEmitter<void>();
  constructor(private readonly profileOf: (key: string) => ModelProfile | undefined) {}
  readonly onDidChangeTreeData = this.changed.event;

  setScanning(): void {
    this.scanning = true;
    this.changed.fire();
  }

  setEntries(entries: ProviderEntry[]): void {
    this.entries = entries;
    this.scanning = false;
    this.changed.fire();
  }

  getChildren(node?: Node): Node[] {
    if (!node) {
      if (this.scanning && this.entries.length === 0) {
        return [{ kind: "hint", label: t("Scanning for AI on this machine...") }];
      }
      // Running local backends first, then Claude, then offline ones.
      const rank = (e: ProviderEntry) => (e.status.state === "online" ? (e.provider.location === "local" ? 0 : 1) : 2);
      return [...this.setupHints(), ...this.skillsNode(), ...[...this.entries].sort((a, b) => rank(a) - rank(b)).map((entry): Node => ({ kind: "provider", entry }))];
    }
    if (node.kind === "provider") {
      const { status } = node.entry;
      if (status.state === "online") {
        return status.models.length
          ? status.models.map((model) => ({ kind: "model", entry: node.entry, model }))
          : [{ kind: "hint", label: t("Server is running but has no models yet") }];
      }
      if (status.state === "needsKey") {
        return [{ kind: "hint", label: t("Click to sign in to Claude"), command: { command: "localAiRouter.signInClaude", title: "" } }];
      }
    }
    return [];
  }

  getTreeItem(node: Node): vscode.TreeItem {
    if (node.kind === "hint") {
      const item = new vscode.TreeItem(node.label);
      item.command = node.command;
      item.iconPath = new vscode.ThemeIcon(node.icon ?? (node.command ? "key" : "info"));
      return item;
    }
    if (node.kind === "model") {
      const item = new vscode.TreeItem(node.model.id);
      const profile = this.profileOf(`${node.entry.provider.id}/${node.model.id}`);
      item.description = profile ? describe(profile) || node.model.detail : node.model.detail;
      item.contextValue = node.entry.provider.location === "local" ? "localModel" : "model";
      item.iconPath = new vscode.ThemeIcon("symbol-misc");
      item.tooltip = t("Click to test {0} ({1})", node.model.id, node.entry.provider.name);
      item.command = { command: "localAiRouter.testModel", title: "Test", arguments: [node] };
      return item;
    }
    const { provider, status, url } = node.entry;
    const online = status.state === "online";
    const item = new vscode.TreeItem(
      provider.name,
      online || status.state === "needsKey" ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.None,
    );
    const where = provider.location === "local" ? "local" : "online";
    item.description =
      status.state === "online"
        ? `${where} · ${t("{0} models", status.models.length)}`
        : status.state === "needsKey"
          ? `${where} · ${t("not signed in")}`
          : `${where} · ${status.reason}`;
    item.iconPath = new vscode.ThemeIcon(
      online ? "pass-filled" : status.state === "needsKey" ? "warning" : "circle-slash",
      new vscode.ThemeColor(online ? "testing.iconPassed" : status.state === "needsKey" ? "list.warningForeground" : "disabledForeground"),
    );
    item.tooltip = url ? `${provider.name} — ${url}` : provider.name;
    item.contextValue = "provider";
    return item;
  }
}
