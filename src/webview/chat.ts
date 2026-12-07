import { marked, Tokens } from "marked";

declare function acquireVsCodeApi(): { postMessage(m: unknown): void; getState(): any; setState(s: any): void };
const vscode = acquireVsCodeApi();

type Mode = "auto" | "local" | "online";
let S: Record<string, string> = {};
let mode: Mode = "auto";
let busy = false;
let skills: { name: string; description: string }[] = [];

const app = document.getElementById("app")!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// Code blocks are kept in a table and referenced by index from their buttons.
const codes: { code: string; lang: string; answer: number }[] = [];
let currentAnswer = 0;
let currentCanApply = false;
const renderer = new marked.Renderer();
renderer.code = ({ text, lang }: Tokens.Code) => {
  const i = codes.push({ code: text, lang: lang ?? "", answer: currentAnswer }) - 1;
  const apply = currentCanApply ? `<button class="primary" data-act="apply" data-i="${i}" title="${esc(S.applyTitle)}">✓ ${esc(S.apply)}</button>` : "";
  return `<div class="code"><div class="code-bar"><span class="lang">${esc(lang ?? "")}</span>${apply}
<button data-act="copy" data-i="${i}">${esc(S.copy)}</button><button data-act="insert" data-i="${i}">${esc(S.insert)}</button>
<button data-act="replace" data-i="${i}">${esc(S.replace)}</button><button data-act="newFile" data-i="${i}">${esc(S.newFile)}</button></div>
<pre><code>${esc(text)}</code></pre></div>`;
};
// Never render raw HTML coming from a model.
renderer.html = ({ text }: Tokens.HTML | Tokens.Tag) => esc(text);
marked.use({ renderer, gfm: true, breaks: false });

function md(text: string): string {
  // An unfinished fence while streaming: close it so it renders as code.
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
  vscode.postMessage({ type: "send", text, mode, includeContext: inc.checked && !!ctxLabel.dataset.has });
}

function addUser(text: string, context?: string) {
  log.querySelector(".welcome")?.remove();
  const el = document.createElement("div");
  el.className = "msg user";
  el.innerHTML = `${context ? `<div class="ref">📎 ${esc(context)}</div>` : ""}<div class="body">${esc(text).replace(/\n/g, "<br>")}</div>`;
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
      addUser(it.text, it.context);
      pending(false);
    } else if (it.kind === "ai") {
      begin({ ...it, id: -1, canApply: false });
      answerText = it.text ?? "";
      paint();
      answerEl?.querySelector(".cursor")?.remove();
      if (answerEl) (answerEl.querySelector(".note") as HTMLElement).textContent = it.note ?? "";
      answerEl = answerBody = undefined;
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
  answerBody.innerHTML = md(answerText) + '<span class="cursor"></span>';
  if (atBottom) scroll();
}

window.addEventListener("message", (e) => {
  const m = e.data;
  switch (m.type) {
    case "init":
      S = m.strings;
      mode = m.mode;
      skills = m.skills ?? [];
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
    case "restore":
      setTitle(m.title);
      restore(m.items ?? []);
      setBusy(false);
      break;
    case "skills":
      skills = m.skills ?? [];
      break;
    case "user":
      addUser(m.text, m.context);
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
      document.querySelectorAll<HTMLButtonElement>('button[data-act="apply"][data-pending]').forEach((b) => {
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
    vscode.postMessage({ type: el.dataset.act, code: c.code, lang: c.lang, answer: c.answer });
    if (el.dataset.act === "apply") el.dataset.pending = "1";
    if (el.dataset.act === "copy") {
      el.textContent = S.copied;
      setTimeout(() => (el.textContent = S.copy), 1200);
    }
  }
});

input.addEventListener("keydown", (e) => {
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
