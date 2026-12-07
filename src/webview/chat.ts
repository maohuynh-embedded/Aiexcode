import { marked, Tokens } from "marked";
import { BlockInfo, classifyBlocks } from "../textUtil";

declare function acquireVsCodeApi(): { postMessage(m: unknown): void; getState(): any; setState(s: any): void };
const vscode = acquireVsCodeApi();

type Mode = "auto" | "local" | "online";
type Permission = "ask" | "plan" | "manual" | "auto";
const PERMS: Permission[] = ["ask", "plan", "manual", "auto"];
let permission: Permission = "ask";
let S: Record<string, string> = {};
let mode: Mode = "auto";
let busy = false;
let skills: { name: string; description: string }[] = [];

const app = document.getElementById("app")!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// Code blocks are kept in a table and referenced by index from their buttons.
const codes: { code: string; lang: string; answer: number; path?: string }[] = [];
let currentAnswer = 0;
let currentCanApply = false;
const renderer = new marked.Renderer();
// Kind and target file of each block of the answer being painted (see classifyBlocks).
let blockInfo: BlockInfo[] = [];
renderer.code = ({ text, lang }: Tokens.Code) => {
  const info = blockInfo[codes.length - codeBase];
  const i = codes.push({ code: text, lang: lang ?? "", answer: currentAnswer, path: info?.path }) - 1;
  const b = (act: string, label: string, cls = "", title = "") =>
    `<button class="${cls}" data-act="${act}" data-i="${i}"${title ? ` title="${esc(title)}"` : ""}>${label}</button>`;
  let buttons: string;
  if (info?.kind === "shell") {
    buttons = b("run", "▶ " + esc(S.run), "primary", S.runTitle) + b("copy", esc(S.copy));
  } else if (info?.kind === "plain") {
    buttons = b("copy", esc(S.copy)) + b("insert", esc(S.insert));
  } else if (info?.path) {
    buttons =
      b("applyFile", "✓ " + esc(S.apply) + " → " + esc(info.path.split("/").pop() ?? info.path), "primary", S.applyFileTitle.replace("{0}", info.path)) +
      b("copy", esc(S.copy)) + b("insert", esc(S.insert)) + b("newFile", esc(S.newFile));
  } else {
    buttons =
      (currentCanApply ? b("apply", "✓ " + esc(S.apply), "primary", S.applyTitle) : "") +
      b("copy", esc(S.copy)) + b("insert", esc(S.insert)) + b("replace", esc(S.replace)) + b("newFile", esc(S.newFile));
  }
  return `<div class="code"><div class="code-bar"><span class="lang">${esc(lang ?? "")}</span>${buttons}</div>
<pre><code>${esc(text)}</code></pre></div>`;
};
// Never render raw HTML coming from a model.
renderer.html = ({ text }: Tokens.HTML | Tokens.Tag) => esc(text);
marked.use({ renderer, gfm: true, breaks: false });

function md(text: string): string {
  // An unfinished fence while streaming: close it so it renders as code.
  blockInfo = classifyBlocks(text);
  const fences = (text.match(/^```/gm) ?? []).length;
  return marked.parse(fences % 2 ? text + "\n```" : text, { async: false }) as string;
}

app.innerHTML = `
<div class="top">
  <span id="title" class="title"></span>
  <button class="icon" id="history"><svg viewBox="0 0 16 16"><path d="M8 1.5a6.5 6.5 0 1 1-6.3 8.1l1-.3A5.5 5.5 0 1 0 3.3 4.6H5.5v1H1.8V1.9h1v1.9A6.5 6.5 0 0 1 8 1.5Zm-.5 3h1v3.3l2.4 1.4-.5.9-2.9-1.7V4.5Z"/></svg></button>
  <button class="icon" id="new"><svg viewBox="0 0 16 16"><path d="M7.5 2h1v5.5H14v1H8.5V14h-1V8.5H2v-1h5.5V2Z"/></svg></button>
</div>
<div id="log"></div>
<div class="composer">
  <div id="skillMenu" class="skill-menu" hidden></div>
  <div class="box">
    <textarea id="input" rows="2"></textarea>
    <div class="bar">
      <label class="ctxchip" id="ctxChip"><input type="checkbox" id="inc" checked><span id="ctxLabel"></span></label>
      <button id="perm" class="perm"></button>
      <span class="spacer"></span>
      <div class="modes" title=""></div>
      <button id="send" class="send"></button>
    </div>
  </div>
</div>`;
const log = document.getElementById("log")!;
const input = document.getElementById("input") as HTMLTextAreaElement;
const sendBtn = document.getElementById("send") as HTMLButtonElement;
const inc = document.getElementById("inc") as HTMLInputElement;
const ctxLabel = document.getElementById("ctxLabel")!;
const modes = app.querySelector(".modes") as HTMLDivElement;
const titleEl = document.getElementById("title")!;
function setTitle(t?: string) {
  titleEl.textContent = t || S.untitled || "";
  titleEl.title = titleEl.textContent;
}
const skillMenu = document.getElementById("skillMenu") as HTMLDivElement;
let menuItems: string[] = [];
let menuIndex = 0;

/** The "/word" being typed just before the cursor, if any. */
function slashWord(): { start: number; word: string } | undefined {
  const upto = input.value.slice(0, input.selectionStart ?? 0);
  const m = /(^|\s)\/([\w-]*)$/.exec(upto);
  return m ? { start: upto.length - m[2].length - 1, word: m[2].toLowerCase() } : undefined;
}

function updateSkillMenu() {
  const sw = slashWord();
  const list = sw ? skills.filter((s) => s.name.includes(sw.word)).slice(0, 8) : [];
  menuItems = list.map((s) => s.name);
  if (!list.length) {
    skillMenu.hidden = true;
    return;
  }
  menuIndex = Math.min(menuIndex, list.length - 1);
  skillMenu.innerHTML = list
    .map((s, i) => `<div class="item${i === menuIndex ? " on" : ""}" data-skill="${esc(s.name)}"><b>/${esc(s.name)}</b> <span>${esc(s.description)}</span></div>`)
    .join("");
  skillMenu.hidden = false;
}

function chooseSkill(name: string) {
  const sw = slashWord();
  if (!sw) return;
  const end = input.selectionStart ?? input.value.length;
  input.value = input.value.slice(0, sw.start) + "/" + name + " " + input.value.slice(end);
  const pos = sw.start + name.length + 2;
  input.setSelectionRange(pos, pos);
  skillMenu.hidden = true;
  input.focus();
}

skillMenu.addEventListener("mousedown", (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-skill]");
  if (!el) return;
  e.preventDefault();
  chooseSkill(el.dataset.skill!);
});
function autoGrow() {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 240) + "px";
}
input.addEventListener("input", () => {
  autoGrow();
  menuIndex = 0;
  updateSkillMenu();
});
input.addEventListener("blur", () => setTimeout(() => (skillMenu.hidden = true), 100));

let answerEl: HTMLElement | undefined;
let answerBody: HTMLElement | undefined;
let answerText = "";
let raf = 0;
// Code blocks of the answer being streamed start here; each repaint rebuilds them.
let codeBase = 0;

function scroll() {
  log.scrollTop = log.scrollHeight;
}

const permBtn = document.getElementById("perm") as HTMLButtonElement;
function renderPerm() {
  const icon = { ask: "💬", plan: "📋", manual: "✋", auto: "⚡" }[permission];
  const key = "perm" + permission[0].toUpperCase() + permission.slice(1);
  permBtn.textContent = `${icon} ${S[key]}`;
  permBtn.title = S[key + "Title"];
  permBtn.className = "perm " + permission;
}
function cyclePerm() {
  setPerm(PERMS[(PERMS.indexOf(permission) + 1) % PERMS.length]);
}
function setPerm(p: Permission) {
  permission = p;
  renderPerm();
  vscode.postMessage({ type: "setPermission", permission });
}

/** Folded "Thinking" block of the current answer part. */
function thinkBlock(create: boolean): HTMLElement | undefined {
  if (!answerEl) return undefined;
  let el = answerEl.querySelector<HTMLElement>(":scope > details.think");
  if (!el && create) {
    el = document.createElement("details");
    el.className = "think";
    el.innerHTML = `<summary>💭 ${esc(S.thinkingLabel ?? "Thinking")}</summary><pre></pre>`;
    answerEl.insertBefore(el, answerBody ?? null);
  }
  return el ?? undefined;
}
function addThinking(text: string) {
  const el = thinkBlock(true);
  if (!el) return;
  const pre = el.querySelector("pre")!;
  pre.textContent = (pre.textContent ?? "") + text;
  if ((el as HTMLDetailsElement).open) pre.scrollTop = pre.scrollHeight;
}

/** Inserts a card into the conversation, splitting the streamed answer around it. */
function insertCard(card: HTMLElement) {
  pending(false);
  const streaming = Boolean(answerEl);
  splitAnswer();
  log.appendChild(card);
  if (streaming) continueAnswer();
}

function renderTodo(items: { content: string; status: string }[]): HTMLElement {
  const el = document.createElement("div");
  el.className = "todo";
  const done = items.filter((x) => x.status === "done").length;
  el.innerHTML = `<div class="ttitle">☑ ${esc(S.todoTitle)} <span class="tcount">${done}/${items.length}</span></div>` +
    items.map((x) => `<div class="titem ${x.status}"><span class="tbox">${x.status === "done" ? "✔" : x.status === "in_progress" ? "◐" : "○"}</span>${esc(x.content)}</div>`).join("");
  return el;
}
function lastUserEl(): Element | null {
  const users = log.querySelectorAll(".msg.user");
  return users.length ? users[users.length - 1] : null;
}
function showTodo(items: { content: string; status: string }[]) {
  const card = renderTodo(items);
  const u = lastUserEl();
  let existing: Element | null = null;
  for (let n = u?.nextElementSibling ?? log.firstElementChild; n; n = n.nextElementSibling) if (n.classList.contains("todo")) existing = n;
  if (existing) existing.replaceWith(card);
  else insertCard(card);
  scroll();
}

function renderChanges(turn: string, files: { path: string; uri: string; status: string; added: number; removed: number }[]): HTMLElement {
  const el = document.createElement("div");
  el.className = "changes";
  el.dataset.turn = turn;
  const add = files.reduce((n, f) => n + f.added, 0);
  const rem = files.reduce((n, f) => n + f.removed, 0);
  el.innerHTML = `<div class="chead"><span>📝 ${esc(S.changesTitle.replace("{0}", String(files.length)))} <span class="plus">+${add}</span> <span class="minus">−${rem}</span></span>
<button data-undoturn="${esc(turn)}">${esc(S.undoAll)}</button></div>` +
    files
      .map(
        (f) => `<div class="cfile"><span class="cpath" title="${esc(f.path)}">${esc(f.path)}${f.status === "new" ? ` <i>(${esc(S.fileNew)})</i>` : f.status === "deleted" ? ` <i>(${esc(S.fileDeleted)})</i>` : ""}</span>
<span class="plus">+${f.added}</span><span class="minus">−${f.removed}</span>
<button data-review="${esc(f.uri)}" data-turn="${esc(turn)}">${esc(S.review)}</button><button data-undofile="${esc(f.uri)}" data-turn="${esc(turn)}">${esc(S.undo)}</button></div>`,
      )
      .join("");
  return el;
}
function showChanges(turn: string, files: any[]) {
  const existing = log.querySelector(`.changes[data-turn="${CSS.escape(turn)}"]`);
  if (!files.length) {
    existing?.remove();
    return;
  }
  const card = renderChanges(turn, files);
  if (existing) existing.replaceWith(card);
  else log.appendChild(card);
  scroll();
}

/** Ends the streamed text before a tool card; the next text goes into a new block below it. */
function splitAnswer() {
  if (answerEl) {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    paint();
    answerEl.querySelector(".cursor")?.remove();
    if (!answerText.trim()) answerBody?.remove();
  }
}
function continueAnswer() {
  const cont = document.createElement("div");
  cont.className = "msg ai cont";
  cont.innerHTML = `<div class="body md"><span class="cursor"></span></div><div class="note"></div>`;
  log.appendChild(cont);
  answerEl = cont;
  answerBody = cont.querySelector(".body") as HTMLElement;
  answerText = "";
  codeBase = codes.length;
}

const TOOL_ICON: Record<string, string> = { list_dir: "📁", read_file: "📄", search_text: "🔎", write_file: "✏️", edit_file: "✏️", make_dir: "📁", run_command: "▶" };
function toolCard(m: { id: string; name: string; summary: string; ok?: boolean; output?: string }): HTMLElement {
  const el = document.createElement("details");
  el.className = "tool" + (m.ok === undefined ? " running" : m.ok ? " ok" : " fail");
  el.dataset.id = m.id;
  el.innerHTML = `<summary><span class="ticon">${TOOL_ICON[m.name] ?? "•"}</span><b>${esc(m.name)}</b> <span class="targ">${esc(m.summary)}</span><span class="tstate"></span></summary><pre class="tout">${esc(m.output ?? "")}</pre>`;
  return el;
}

function renderModes() {
  modes.title = S.modeTitle;
  modes.innerHTML = (["auto", "local", "online"] as Mode[])
    .map((m) => `<button data-mode="${m}" class="${m === mode ? "on" : ""}">${esc(S[m])}</button>`)
    .join("");
}

const LOGO = `<svg class="logo" viewBox="0 0 48 48"><circle cx="24" cy="24" r="6" /><g stroke-width="3" stroke-linecap="round">
<path d="M24 4v10M24 34v10M4 24h10M34 24h10M9.9 9.9l7 7M31.1 31.1l7 7M38.1 9.9l-7 7M16.9 31.1l-7 7"/></g></svg>`;

function welcome() {
  setTitle("");
  log.innerHTML = `<div class="welcome">${LOGO}<h2>AI Router</h2><p>${esc(S.welcomeText)}</p>
<div class="quick">
<button data-cmd="localAiRouter.explain">${esc(S.explain)}</button>
<button data-cmd="localAiRouter.generateTests">${esc(S.tests)}</button>
<button data-cmd="localAiRouter.analyze">${esc(S.analyze)}</button>
<button data-cmd="localAiRouter.refactor">${esc(S.refactor)}</button></div></div>`;
}

function setBusy(b: boolean) {
  busy = b;
  sendBtn.innerHTML = b
    ? '<svg viewBox="0 0 16 16"><rect x="4" y="4" width="8" height="8" rx="1"/></svg>'
    : '<svg viewBox="0 0 16 16"><path d="M8 2.5 13 7.5l-.7.7L8.5 4.4V14h-1V4.4L3.7 8.2 3 7.5l5-5Z"/></svg>';
  sendBtn.title = b ? S.stop : S.send;
  sendBtn.classList.toggle("stop", b);
}

function send() {
  if (busy) {
    vscode.postMessage({ type: "stop" });
    return;
  }
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  autoGrow();
  setBusy(true);
  vscode.postMessage({ type: "send", text, mode, permission, includeContext: inc.checked && !!ctxLabel.dataset.has });
}

function addUser(text: string, context?: string, turn?: string) {
  log.querySelector(".welcome")?.remove();
  const el = document.createElement("div");
  el.className = "msg user";
  if (turn) el.dataset.turn = turn;
  el.innerHTML = `${context ? `<div class="ref">📎 ${esc(context)}</div>` : ""}<div class="ubox">${
    turn ? `<button class="rewind" data-rewind="${esc(turn)}" title="${esc(S.rewind)}">↺</button>` : ""
  }<div class="body">${esc(text).replace(/\n/g, "<br>")}</div></div>`;
  log.appendChild(el);
  pending(true);
  scroll();
}

let pendingEl: HTMLElement | undefined;
function pending(on: boolean, text?: string) {
  if (on) {
    if (!pendingEl) {
      pendingEl = document.createElement("div");
      pendingEl.className = "pending";
      log.appendChild(pendingEl);
    }
    pendingEl.textContent = text ?? S.thinking;
  } else {
    pendingEl?.remove();
    pendingEl = undefined;
  }
}

function metaHtml(m: { location: string; model: string; reason?: string; skills?: string[] }): string {
  const where = m.location === "local" ? esc(S.local) : "Claude";
  return `<div class="meta" title="${esc(m.reason ?? "")}"><span class="dot ${m.location}"></span>${where} · ${esc(m.model)}${
    m.reason ? `<span class="reason"> — ${esc(m.reason)}</span>` : ""
  }</div>`;
}

/** Rebuilds a saved conversation (no Apply buttons: the file links are gone). */
function restore(items: any[]) {
  codes.length = 0;
  log.innerHTML = "";
  currentCanApply = false;
  for (const it of items) {
    if (it.kind === "user") {
      addUser(it.text, it.context, it.turn);
      pending(false);
    } else if (it.kind === "ai") {
      begin({ ...it, id: -1, canApply: false });
      if (it.thinking) addThinking(it.thinking);
      answerText = it.text ?? "";
      paint();
      answerEl?.querySelector(".cursor")?.remove();
      if (answerEl) (answerEl.querySelector(".note") as HTMLElement).textContent = it.note ?? "";
      answerEl = answerBody = undefined;
    } else if (it.kind === "tool") {
      log.appendChild(toolCard(it));
    } else if (it.kind === "todo") {
      log.appendChild(renderTodo(it.items));
    } else if (it.kind === "changes") {
      if (it.files?.length) log.appendChild(renderChanges(it.turn, it.files));
    } else if (it.kind === "error") {
      const el = document.createElement("div");
      el.className = "msg error";
      el.textContent = "⚠ " + it.message;
      log.appendChild(el);
    }
  }
  if (!items.length) welcome();
  scroll();
}

function begin(m: { location: string; model: string; reason?: string; id: number; canApply: boolean; skills?: string[] }) {
  currentAnswer = m.id;
  currentCanApply = m.canApply;
  pending(false);
  answerText = "";
  codeBase = codes.length;
  answerEl = document.createElement("div");
  answerEl.className = `msg ai ${m.location}`;
  answerEl.innerHTML = metaHtml(m) + `${
    m.skills?.length ? `<div class="skills">${esc(S.skills)}: ${m.skills.map((n) => `<span class="chip">/${esc(n)}</span>`).join(" ")}</div>` : ""
  }<div class="body md"><span class="cursor"></span></div><div class="note"></div>`;
  answerBody = answerEl.querySelector(".body") as HTMLElement;
  log.appendChild(answerEl);
  scroll();
}

function paint() {
  raf = 0;
  if (!answerBody) return;
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  codes.length = codeBase;
  let shown = answerText;
  const th = /^\s*<think>([\s\S]*?)(<\/think>|$)/.exec(shown);
  if (th) {
    const el = thinkBlock(true);
    if (el) el.querySelector("pre")!.textContent = th[1].trim();
    shown = shown.slice(th[0].length);
  }
  answerBody.innerHTML = md(shown) + '<span class="cursor"></span>';
  if (atBottom) scroll();
}

window.addEventListener("message", (e) => {
  const m = e.data;
  switch (m.type) {
    case "init":
      S = m.strings;
      mode = m.mode;
      skills = m.skills ?? [];
      permission = m.permission ?? "ask";
      renderPerm();
      (document.getElementById("history") as HTMLButtonElement).title = S.history;
      (document.getElementById("new") as HTMLButtonElement).title = S.newChat;
      setTitle(m.title);
      input.placeholder = S.placeholder;
      setBusy(false);
      renderModes();
      setContext(m.context);
      if (!log.children.length) welcome();
      break;
    case "context":
      setContext(m.label);
      break;
    case "title":
      setTitle(m.title);
      break;
    case "tool": {
      insertCard(toolCard(m));
      scroll();
      break;
    }
    case "thinking":
      pending(false);
      if (!answerEl) continueAnswer();
      addThinking(m.text);
      break;
    case "todo":
      showTodo(m.items ?? []);
      break;
    case "changes":
      showChanges(m.turn, m.files ?? []);
      break;
    case "prefill":
      input.value = m.text ?? "";
      autoGrow();
      input.focus();
      break;
    case "planReady": {
      const card = document.createElement("div");
      card.className = "planready";
      card.innerHTML = `<button class="primary" data-plan="manual">✋ ${esc(S.runPlanManual)}</button><button data-plan="auto">⚡ ${esc(S.runPlanAuto)}</button>`;
      log.appendChild(card);
      scroll();
      break;
    }
    case "toolEnd": {
      const el = log.querySelector<HTMLElement>(`details.tool[data-id="${CSS.escape(m.id)}"]`);
      if (el) {
        el.className = "tool " + (m.ok ? "ok" : "fail");
        (el.querySelector(".tout") as HTMLElement).textContent = m.output ?? "";
      }
      log.querySelector(`.approval[data-id="${CSS.escape(m.id)}"]`)?.remove();
      break;
    }
    case "approval": {
      const card = document.createElement("div");
      card.className = "approval";
      card.dataset.id = m.id;
      card.innerHTML = `<div class="atitle">${esc(m.title)}</div><code class="adetail">${esc(m.detail)}</code><div class="abtns">
<button class="primary" data-approve="allow">${esc(S.allow)}</button><button data-approve="always">${esc(S.always)}</button>
${m.hasDiff ? `<button data-approve="diff">${esc(S.viewDiff)}</button>` : ""}<button data-approve="deny">${esc(S.deny)}</button></div>`;
      const tool = log.querySelector(`details.tool[data-id="${CSS.escape(m.id)}"]`);
      if (tool) tool.after(card);
      else log.appendChild(card);
      scroll();
      break;
    }
    case "restore":
      setTitle(m.title);
      restore(m.items ?? []);
      setBusy(false);
      break;
    case "skills":
      skills = m.skills ?? [];
      break;
    case "user":
      addUser(m.text, m.context, m.turn);
      setBusy(true);
      break;
    case "status":
      pending(true, m.text);
      scroll();
      break;
    case "begin":
      begin(m);
      break;
    case "delta":
      if (pendingEl) pending(false);
      answerText += m.text;
      if (!raf) raf = requestAnimationFrame(paint);
      break;
    case "end":
      if (raf) cancelAnimationFrame(raf);
      paint();
      answerEl?.querySelector(".cursor")?.remove();
      if (answerEl) (answerEl.querySelector(".note") as HTMLElement).textContent = m.note;
      answerEl = answerBody = undefined;
      break;
    case "fail": {
      pending(false);
      const el = document.createElement("div");
      el.className = "msg error";
      el.textContent = "⚠ " + m.message;
      log.appendChild(el);
      answerEl?.querySelector(".cursor")?.remove();
      answerEl = answerBody = undefined;
      scroll();
      break;
    }
    case "applied":
      document.querySelectorAll<HTMLButtonElement>('button[data-act="apply"][data-pending], button[data-act="applyFile"][data-pending]').forEach((b) => {
        delete b.dataset.pending;
        if (m.ok) {
          b.textContent = "✓ " + S.applied;
          b.disabled = true;
        }
      });
      break;
    case "idle":
      pending(false);
      setBusy(false);
      break;
    case "clear":
      codes.length = 0;
      log.innerHTML = "";
      welcome();
      setBusy(false);
      break;
  }
});

function setContext(label: string) {
  ctxLabel.textContent = label || S.noContext;
  if (label) ctxLabel.dataset.has = "1";
  else delete ctxLabel.dataset.has;
  inc.disabled = !label;
}

document.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest("button") as HTMLButtonElement | null;
  if (!el) return;
  if (el.id === "send") return send();
  if (el.id === "new") return vscode.postMessage({ type: "newChat" });
  if (el.id === "history") return vscode.postMessage({ type: "history" });
  if (el.id === "perm") return cyclePerm();
  if (el.dataset.plan) {
    el.closest(".planready")?.remove();
    setPerm(el.dataset.plan as Permission);
    if (busy) return;
    setBusy(true);
    vscode.postMessage({ type: "send", text: S.executePlan, mode, permission, includeContext: false });
    return;
  }
  if (el.dataset.rewind) return vscode.postMessage({ type: "rewind", turn: el.dataset.rewind });
  if (el.dataset.review) return vscode.postMessage({ type: "review", turn: el.dataset.turn, uri: el.dataset.review });
  if (el.dataset.undofile) return vscode.postMessage({ type: "undoFile", turn: el.dataset.turn, uri: el.dataset.undofile });
  if (el.dataset.undoturn) return vscode.postMessage({ type: "undoTurn", turn: el.dataset.undoturn });
  if (el.dataset.approve) {
    const card = el.closest(".approval") as HTMLElement;
    if (el.dataset.approve === "diff") return vscode.postMessage({ type: "approvalDiff", id: card.dataset.id });
    vscode.postMessage({ type: "approval", id: card.dataset.id, decision: el.dataset.approve });
    card.innerHTML = `<span class="adone">${esc(el.dataset.approve === "deny" ? S.denied : S.allowed)}</span>`;
    setTimeout(() => card.remove(), 1500);
    return;
  }
  if (el.dataset.mode) {
    mode = el.dataset.mode as Mode;
    renderModes();
    vscode.postMessage({ type: "setMode", mode });
    return;
  }
  if (el.dataset.cmd) return vscode.postMessage({ type: "command", id: el.dataset.cmd });
  if (el.dataset.act) {
    const c = codes[Number(el.dataset.i)];
    if (!c) return;
    vscode.postMessage({ type: el.dataset.act, code: c.code, lang: c.lang, answer: c.answer, path: c.path });
    if (el.dataset.act === "apply" || el.dataset.act === "applyFile") el.dataset.pending = "1";
    if (el.dataset.act === "copy") {
      el.textContent = S.copied;
      setTimeout(() => (el.textContent = S.copy), 1200);
    }
  }
});

input.addEventListener("keydown", (e) => {
  if (e.key === "Tab" && e.shiftKey) {
    e.preventDefault();
    cyclePerm();
    return;
  }
  if (!skillMenu.hidden && menuItems.length) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      menuIndex = (menuIndex + (e.key === "ArrowDown" ? 1 : menuItems.length - 1)) % menuItems.length;
      updateSkillMenu();
      return;
    }
    if ((e.key === "Enter" || e.key === "Tab") && !e.isComposing) {
      e.preventDefault();
      chooseSkill(menuItems[menuIndex]);
      return;
    }
    if (e.key === "Escape") {
      skillMenu.hidden = true;
      return;
    }
  }
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    send();
  }
});

vscode.postMessage({ type: "ready" });
