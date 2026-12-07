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
  <div class="modes" title=""></div>
  <button class="icon" id="new"></button>
</div>
<div id="log"></div>
<div class="composer">
  <div class="ctx"><label><input type="checkbox" id="inc" checked> <span id="ctxLabel"></span></label></div>
  <div id="skillMenu" class="skill-menu" hidden></div>
  <textarea id="input" rows="3"></textarea>
  <div class="row"><span class="hint" id="hint"></span><button id="send" class="primary"></button></div>
</div>`;
const log = document.getElementById("log")!;
const input = document.getElementById("input") as HTMLTextAreaElement;
const sendBtn = document.getElementById("send") as HTMLButtonElement;
const inc = document.getElementById("inc") as HTMLInputElement;
const ctxLabel = document.getElementById("ctxLabel")!;
const modes = app.querySelector(".modes") as HTMLDivElement;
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
input.addEventListener("input", () => {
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

function welcome() {
  log.innerHTML = `<div class="welcome"><h3>${esc(S.welcomeTitle)}</h3><p>${esc(S.welcomeText)}</p>
<div class="quick">
<button data-cmd="localAiRouter.explain">${esc(S.explain)}</button>
<button data-cmd="localAiRouter.generateTests">${esc(S.tests)}</button>
<button data-cmd="localAiRouter.analyze">${esc(S.analyze)}</button>
<button data-cmd="localAiRouter.refactor">${esc(S.refactor)}</button></div></div>`;
}

function setBusy(b: boolean) {
  busy = b;
  sendBtn.textContent = b ? S.stop : S.send;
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
  setBusy(true);
  vscode.postMessage({ type: "send", text, mode, includeContext: inc.checked && !!ctxLabel.dataset.has });
}

function addUser(text: string, context?: string) {
  log.querySelector(".welcome")?.remove();
  const el = document.createElement("div");
  el.className = "msg user";
  el.innerHTML = `<div class="who">${esc(S.you)}${context ? ` <span class="chip">📎 ${esc(context)}</span>` : ""}</div><div class="body">${esc(text).replace(/\n/g, "<br>")}</div>`;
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

function begin(m: { location: string; model: string; reason?: string; id: number; canApply: boolean; skills?: string[] }) {
  currentAnswer = m.id;
  currentCanApply = m.canApply;
  pending(false);
  answerText = "";
  codeBase = codes.length;
  answerEl = document.createElement("div");
  answerEl.className = `msg ai ${m.location}`;
  const badge = m.location === "local" ? `🖥 ${esc(S.local)}` : "☁️ Claude";
  answerEl.innerHTML = `<div class="who"><span class="badge ${m.location}">${badge}</span> <span class="model">${esc(m.model)}</span></div>
${m.reason ? `<div class="reason">${esc(m.reason)}</div>` : ""}${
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
      input.placeholder = S.placeholder;
      (document.getElementById("new") as HTMLButtonElement).textContent = "＋ " + S.newChat;
      setBusy(false);
      renderModes();
      setContext(m.context);
      if (!log.children.length) welcome();
      break;
    case "context":
      setContext(m.label);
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
