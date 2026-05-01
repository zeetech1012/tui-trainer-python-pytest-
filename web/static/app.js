// ─── Markdown + highlight.js setup ───────────────────────────────────────────
marked.use({
  renderer: {
    code(code, lang) {
      const language = lang && hljs.getLanguage(lang) ? lang : "python";
      const highlighted = hljs.highlight(code, { language }).value;
      return `<pre><code class="hljs language-${language}">${highlighted}</code></pre>`;
    },
  },
  breaks: true,
  gfm: true,
});

// ─── Constants ────────────────────────────────────────────────────────────────
const XP_VALUES = { theory: 5, task: 20, quiz: 10 };
const stepTypes = ["theory", "task", "quiz"];
const stepTitles = { theory: "Теория", task: "Практика", quiz: "Проверка" };
const stepIcons = { theory: "📖", task: "💻", quiz: "🧩" };

const LEVELS = [
  { name: "Junior",    min: 0,   max: 49,   emoji: "🌱", color: "#22c55e" },
  { name: "Middle",    min: 50,  max: 149,  emoji: "🔵", color: "#3b82f6" },
  { name: "Senior",    min: 150, max: 349,  emoji: "⭐", color: "#8b5cf6" },
  { name: "Principal", min: 350, max: Infinity, emoji: "🏆", color: "#f59e0b" },
];

const TOPIC_LABELS = {
  "list": "List — срезы, sort, методы",
  "dict": "Dict — get, setdefault, comprehension",
  "set": "Set — операции, frozenset",
  "comprehensions": "Comprehensions",
  "strings": "Strings — split, strip, парсинг",
  "errors": "Errors — try/except, raise",
  "functions": "Functions — *args, **kwargs",
  "modules": "Modules — import, пакеты",
  "files": "Files — with open, pathlib",
  "oop": "ООП — классы, наследование",
  "pytest": "Pytest — fixtures, parametrize",
  "api_testing": "API Testing — requests, mock",
  "algorithms": "Algorithms — LeetCode",
  "generators": "Generators — yield",
  "python_internals": "Python Internals — GIL",
  "datetime": "Datetime — strftime, timedelta",
  "scope": "Scope — LEGB, global",
  "decorators": "Decorators — @wraps",
  "async": "Async/Await — asyncio",
  "collections": "Collections — Counter, deque",
  "functools": "Functools — lru_cache",
  "itertools": "Itertools — chain, groupby",
  "typing": "Typing — Optional, Union",
  "pattern_matching": "Pattern Matching",
  "patterns": "Design Patterns",
  "tuple": "Tuple — namedtuple",
  "playwright": "Playwright — locators",
};

// ─── State ────────────────────────────────────────────────────────────────────
let monacoEditor = null;

const state = {
  sections: [],
  lessons: [],
  topicCache: {},
  wikiCache: {},
  currentLessonIndex: 0,
  currentStepIndex: 0,
  completedSteps: {},
  globalSummary: null,
  theme: "auto",
  xp: 0,
  streak: 0,
  currentQuizByLesson: {},
};

// ─── LocalStorage ─────────────────────────────────────────────────────────────
function saveState() {
  localStorage.setItem("completedSteps", JSON.stringify(state.completedSteps));
  localStorage.setItem("theme", state.theme);
  localStorage.setItem("xp", String(state.xp));
  localStorage.setItem("streak", String(state.streak));
  localStorage.setItem("currentLessonIndex", String(state.currentLessonIndex));
  localStorage.setItem("currentStepIndex", String(state.currentStepIndex));
}

function loadState() {
  try {
    const saved = localStorage.getItem("completedSteps");
    if (saved) state.completedSteps = JSON.parse(saved);
  } catch (_) {
    state.completedSteps = {};
  }
  state.theme = localStorage.getItem("theme") || "auto";
  state.xp = parseInt(localStorage.getItem("xp") || "0", 10);
  state.streak = parseInt(localStorage.getItem("streak") || "0", 10);
  const savedIdx = parseInt(localStorage.getItem("currentLessonIndex") || "0", 10);
  if (!isNaN(savedIdx)) state.currentLessonIndex = savedIdx;
  const savedStep = parseInt(localStorage.getItem("currentStepIndex") || "0", 10);
  if (!isNaN(savedStep) && savedStep < stepTypes.length) state.currentStepIndex = savedStep;
}

function applyTheme() {
  const root = document.documentElement;
  if (state.theme === "dark") {
    root.setAttribute("data-theme", "dark");
  } else if (state.theme === "light") {
    root.setAttribute("data-theme", "light");
  } else {
    root.removeAttribute("data-theme");
  }
}

// ─── API ──────────────────────────────────────────────────────────────────────
async function api(path, options = {}) {
  const response = await fetch(path, options);
  if (!response.ok) {
    let message = `Ошибка API ${response.status}`;
    try {
      const body = await response.json();
      if (body && body.detail) message = String(body.detail);
    } catch (_) {}
    throw new Error(message);
  }
  return response.json();
}

// ─── DOM helpers ──────────────────────────────────────────────────────────────
function setText(selector, value) {
  const node = document.querySelector(selector);
  if (node) node.textContent = value;
}

function setBtn(btn, loading, text) {
  btn.disabled = loading;
  btn.textContent = loading ? "⏳ Загрузка..." : text;
}

// ─── XP / Level system ───────────────────────────────────────────────────────
function getLevel(xp) {
  return LEVELS.find((l) => xp >= l.min && xp <= l.max) || LEVELS[LEVELS.length - 1];
}

function addXp(amount, label = "") {
  const prevLevel = getLevel(state.xp);
  state.xp += amount;
  const newLevel = getLevel(state.xp);
  showXpToast(`+${amount} XP ${label}`);
  if (newLevel.name !== prevLevel.name) {
    setTimeout(() => showXpToast(`${newLevel.emoji} Уровень: ${newLevel.name}!`), 2400);
  }
  updateXpDisplay();
  saveState();
}

function showXpToast(message) {
  const toast = document.querySelector("#xp-toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => toast.classList.remove("visible"), 2200);
}

function updateXpDisplay() {
  const level = getLevel(state.xp);
  const el = document.querySelector("#xp-display");
  if (el) el.innerHTML = `${level.emoji} ${state.xp} XP · <span class="level-name">${level.name}</span>`;
  const streakEl = document.querySelector("#streak-display");
  if (streakEl) {
    streakEl.textContent = state.streak >= 1 ? `🔥 ${state.streak}` : "";
    streakEl.style.display = state.streak >= 1 ? "" : "none";
  }
}

// ─── Monaco Editor ────────────────────────────────────────────────────────────
async function ensureMonaco() {
  if (window.monaco) return window.monaco;
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src =
      "https://cdn.jsdelivr.net/npm/monaco-editor@0.45.0/min/vs/loader.js";
    script.onload = () => {
      window.require.config({
        paths: { vs: "https://cdn.jsdelivr.net/npm/monaco-editor@0.45.0/min/vs" },
      });
      window.require(["vs/editor/editor.main"], () => resolve(window.monaco));
    };
    script.onerror = () => reject(new Error("Monaco не загрузился"));
    document.head.appendChild(script);
  });
}

function disposeMonaco() {
  if (monacoEditor) {
    monacoEditor.dispose();
    monacoEditor = null;
  }
}

// ─── Pytest error formatter ───────────────────────────────────────────────────
function formatPytestError(message) {
  if (!message) return "❌ Тест не прошёл.";
  function esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  const lines = message.split("\n");
  const keyLines = [];
  const seen = new Set();
  for (let i = 0; i < lines.length; i++) {
    if (/FAILED|AssertionError|assert\s|Error:/.test(lines[i])) {
      for (let j = Math.max(0, i - 1); j < Math.min(lines.length, i + 3); j++) {
        if (!seen.has(j)) { keyLines.push(lines[j]); seen.add(j); }
      }
    }
  }
  const summary = (keyLines.length ? keyLines : lines.slice(0, 6)).join("\n");
  return `<pre style="font-size:12.5px;margin:0;overflow-x:auto">${esc(summary)}</pre>
<details style="margin-top:6px">
  <summary style="cursor:pointer;font-size:12px;color:var(--muted)">Полный вывод pytest</summary>
  <pre style="font-size:12px;max-height:200px;overflow:auto;margin-top:4px">${esc(message)}</pre>
</details>`;
}

// ─── Code extraction from Markdown ───────────────────────────────────────────
function extractCodeBlocks(markdown) {
  const blocks = [];
  const regex = /```(\w*)\n([\s\S]*?)```/g;
  let match;
  while ((match = regex.exec(markdown)) !== null) {
    const lang = match[1] || "python";
    const code = match[2].trim();
    if (code.length > 10) blocks.push({ lang, code });
  }
  return blocks;
}

// ─── Lesson / Step helpers ────────────────────────────────────────────────────
function flattenLessons(sections) {
  const output = [];
  sections.forEach((section) => {
    section.items.forEach((item) => {
      output.push({
        id: item.id,
        title: item.title,
        topic: item.topic,
        filepath: item.filepath,
        sectionTitle: section.title,
        sectionIcon: section.icon || "",
      });
    });
  });
  return output;
}

function getLesson() {
  return state.lessons[state.currentLessonIndex];
}

function getCompletion(lessonId) {
  if (!state.completedSteps[lessonId]) {
    state.completedSteps[lessonId] = { theory: false, task: false, quiz: false };
  }
  return state.completedSteps[lessonId];
}

function markCurrentStepDone() {
  const lesson = getLesson();
  const type = stepTypes[state.currentStepIndex];
  const wasNew = !getCompletion(lesson.id)[type];
  getCompletion(lesson.id)[type] = true;
  saveState();
  return wasNew;
}

function isLessonDone(lessonId) {
  const row = getCompletion(lessonId);
  return row.theory && row.task && row.quiz;
}

function getSectionProgress(section) {
  const total = section.items.length;
  const done = section.items.filter((item) => isLessonDone(item.id)).length;
  return { done, total };
}

// ─── Data loading ─────────────────────────────────────────────────────────────
async function loadTopicPayload(topic) {
  if (!state.topicCache[topic]) {
    state.topicCache[topic] = await api("/api/fundamentals/topic", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic }),
    });
  }
  return state.topicCache[topic];
}

async function loadWikiArticle(filepath) {
  if (!state.wikiCache[filepath]) {
    state.wikiCache[filepath] = await api(
      `/api/wiki/article?filepath=${encodeURIComponent(filepath)}`
    );
  }
  return state.wikiCache[filepath];
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────
function renderSidebar() {
  const container = document.querySelector("#course-tree");
  container.innerHTML = "";
  state.sections.forEach((section) => {
    const block = document.createElement("details");
    block.className = "tree-group";
    block.open = true;

    const { done, total } = getSectionProgress(section);
    const allDone = done === total && total > 0;

    const summary = document.createElement("summary");
    summary.innerHTML = `
      <span class="section-title-text">${section.icon || ""} ${section.title}</span>
      <span class="section-progress ${allDone ? "all-done" : ""}">${done}/${total}</span>
    `;
    block.appendChild(summary);

    section.items.forEach((item) => {
      const idx = state.lessons.findIndex((l) => l.id === item.id);
      const active = idx === state.currentLessonIndex;
      const isDone = isLessonDone(item.id);
      const btn = document.createElement("button");
      btn.className = `lesson-btn${active ? " active" : ""}${isDone ? " done" : ""}`;
      btn.type = "button";
      if (active) btn.setAttribute("aria-current", "page"); /* O6 */
      btn.innerHTML = `
        <span class="lesson-main"><span>${item.title}</span></span>
        <span class="lesson-status ${isDone ? "done" : "todo"}">${isDone ? "✔" : "○"}</span>
      `;
      btn.onclick = async () => {
        disposeMonaco();
        state.currentLessonIndex = idx;
        state.currentStepIndex = 0;
        saveState();
        await renderCurrentStep();
      };
      block.appendChild(btn);
      if (active) {
        requestAnimationFrame(() =>
          btn.scrollIntoView({ block: "nearest", behavior: "smooth" })
        );
      }
    });
    container.appendChild(block);
  });
}

// ─── Topbar ───────────────────────────────────────────────────────────────────
function renderTopbar() {
  const lesson = getLesson();
  const type = stepTypes[state.currentStepIndex];
  setText(
    "#breadcrumbs",
    `${lesson.sectionTitle} → ${lesson.title} → ${stepIcons[type]} ${stepTitles[type]}`
  );

  const dots = document.querySelector("#step-dots");
  dots.innerHTML = "";
  const done = getCompletion(lesson.id);
  stepTypes.forEach((t, i) => {
    const dot = document.createElement("button");
    dot.className = "step-dot";
    dot.title = stepTitles[t];
    const dotStatus = done[t] ? "пройдено" : i === state.currentStepIndex ? "текущий" : "не начат";
    dot.setAttribute("aria-label", `${stepTitles[t]}: ${dotStatus}`); /* O5 */
    if (i === state.currentStepIndex) dot.setAttribute("aria-current", "step");
    if (done[t]) dot.classList.add("done");
    if (i === state.currentStepIndex) dot.classList.add("active");
    dot.onclick = async () => {
      disposeMonaco();
      state.currentStepIndex = i;
      await renderCurrentStep();
    };
    dots.appendChild(dot);
  });
}

// ─── Progress bar ─────────────────────────────────────────────────────────────
function updateProgress() {
  const total = state.lessons.length * stepTypes.length;
  let done = 0;
  state.lessons.forEach((lesson) => {
    const row = getCompletion(lesson.id);
    stepTypes.forEach((t) => { if (row[t]) done += 1; });
  });
  setText("#progress-label", `${done} / ${total} шагов пройдено`);
  document.querySelector("#progress-fill").style.width = `${total ? (done / total) * 100 : 0}%`;
  updateXpDisplay();
  if (state.globalSummary) {
    const weak = state.globalSummary.weakest_topics.length
      ? state.globalSummary.weakest_topics.map((t) => TOPIC_LABELS[t] || t).join(", ")
      : "пока нет";
    setText(
      "#summary",
      `Попыток: ${state.globalSummary.total_attempts} | Точность: ${state.globalSummary.overall_accuracy}% | Слабые темы: ${weak}`
    );
  }
}

// ─── Tab switcher helper (WCAG 2.1 AA: role=tab, aria-selected, arrow keys) ───
function activateTab(container, tabs, target) {
  tabs.forEach((b) => {
    b.classList.remove("active");
    b.setAttribute("aria-selected", "false");
    b.setAttribute("tabindex", "-1");
  });
  container.querySelectorAll("[data-panel]").forEach((p) => {
    p.classList.remove("active");
    p.hidden = true;
  });
  target.classList.add("active");
  target.setAttribute("aria-selected", "true");
  target.setAttribute("tabindex", "0");
  const panel = container.querySelector(`[data-panel="${target.dataset.tab}"]`);
  if (panel) { panel.classList.add("active"); panel.hidden = false; }
}

function setupTabs(container) {
  const tabs = Array.from(container.querySelectorAll(".tab-btn"));
  tabs.forEach((btn, idx) => {
    btn.onclick = () => activateTab(container, tabs, btn);
    btn.onkeydown = (e) => {
      let next = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        next = tabs[(idx + 1) % tabs.length];
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        next = tabs[(idx - 1 + tabs.length) % tabs.length];
      } else if (e.key === "Home") {
        e.preventDefault();
        next = tabs[0];
      } else if (e.key === "End") {
        e.preventDefault();
        next = tabs[tabs.length - 1];
      }
      if (next) { activateTab(container, tabs, next); next.focus(); }
    };
  });
}

// ─── Theory step (3 tabs) ────────────────────────────────────────────────────
async function renderTheory(lesson, payload) {
  setText("#step-title", lesson.title);
  setText("#step-subtitle", "Изучи теорию, примеры кода и вопросы на собесе.");
  const content = document.querySelector("#step-content");

  content.innerHTML = '<div class="loading-spinner">⏳ Загрузка статьи...</div>';

  let rawMarkdown = "";
  let articleHtml = "";
  if (lesson.filepath) {
    try {
      const wikiData = await loadWikiArticle(lesson.filepath);
      rawMarkdown = wikiData.content || "";
      articleHtml = marked.parse(rawMarkdown);
    } catch (_) {
      articleHtml = "<p>Не удалось загрузить статью.</p>";
    }
  }

  const codeBlocks = extractCodeBlocks(rawMarkdown);
  const codeTabHtml = codeBlocks.length
    ? codeBlocks
        .map(
          (b, i) => `
          <div class="code-example-card">
            <div class="code-example-num">Пример ${i + 1}</div>
            <pre><code class="hljs language-python">${hljs.highlight(b.code, { language: "python" }).value}</code></pre>
          </div>`
        )
        .join("")
    : "<p class='no-code-msg'>Примеры кода встроены в статью — смотри вкладку Теория.</p>";

  const allCards = payload.theory || [];
  const qaHtml = allCards.length
    ? allCards
        .map(
          (card, i) => `
          <div class="qa-card">
            <div class="qa-question">Q${i + 1}: ${card.question}</div>
            <div class="qa-answer">${card.answer}</div>
            ${card.qa_context ? `<div class="qa-context-hint">💡 ${card.qa_context}</div>` : ""}
          </div>`
        )
        .join("")
    : "<p>Вопросов для этой темы пока нет.</p>";

  content.innerHTML = `
    <div class="tab-bar" role="tablist" aria-label="Разделы темы">
      <button class="tab-btn active" data-tab="0"
              role="tab" id="tab-0" aria-selected="true" aria-controls="panel-0" tabindex="0">
        <span aria-hidden="true">📖</span> Теория
      </button>
      <button class="tab-btn" data-tab="1"
              role="tab" id="tab-1" aria-selected="false" aria-controls="panel-1" tabindex="-1">
        <span aria-hidden="true">💻</span> Примеры кода (${codeBlocks.length})
      </button>
      <button class="tab-btn" data-tab="2"
              role="tab" id="tab-2" aria-selected="false" aria-controls="panel-2" tabindex="-1">
        <span aria-hidden="true">💬</span> На собесе (${allCards.length})
      </button>
    </div>
    <div class="tab-panels">
      <div class="tab-panel active" data-panel="0"
           role="tabpanel" id="panel-0" aria-labelledby="tab-0">
        <div class="markdown-body">${articleHtml || "<p>Статья пока не добавлена.</p>"}</div>
      </div>
      <div class="tab-panel" data-panel="1" hidden
           role="tabpanel" id="panel-1" aria-labelledby="tab-1">
        <div class="code-examples-grid">${codeTabHtml}</div>
      </div>
      <div class="tab-panel" data-panel="2" hidden
           role="tabpanel" id="panel-2" aria-labelledby="tab-2">
        <div class="qa-list">${qaHtml}</div>
      </div>
    </div>
  `;

  setupTabs(content);
}

// ─── Task step ────────────────────────────────────────────────────────────────
async function renderTask(lesson, payload) {
  const task = payload.coding[0];
  setText("#step-title", `${lesson.title}: практическое задание`);
  setText("#step-subtitle", "Реши задачу в редакторе ниже и запусти pytest-проверку.");
  const content = document.querySelector("#step-content");

  if (!task) {
    content.innerHTML = '<div class="task-panel">Для этой темы пока нет coding-задачи.</div>';
    return;
  }

  const hintsHtml =
    task.hints && task.hints.length
      ? `<details class="hints-panel">
          <summary>💡 Подсказки (${task.hints.length})</summary>
          <ol>${task.hints.map((h) => `<li>${h}</li>`).join("")}</ol>
         </details>`
      : "";

  content.innerHTML = `
    <div class="task-panel">
      <span class="task-difficulty difficulty-${task.difficulty || "medium"}">${task.difficulty || "medium"}</span>
      <h3>Условие</h3>
      <p class="task-description">${task.description}</p>
      ${hintsHtml}
      <div class="editor-label-row">
        <label class="editor-label" id="editor-label">Твоё решение:</label>
        <span class="editor-loading-hint" id="editor-loading-hint">⏳ Загрузка редактора...</span>
      </div>
      <div id="monaco-container" class="monaco-container"
           aria-label="Редактор кода Python — твоё решение"
           aria-labelledby="editor-label"></div>
      <div class="task-actions">
        <button id="emulate-check" class="check-btn">▶ Быстрая проверка</button>
        <button id="pytest-check" class="run-btn"><span aria-hidden="true">🧪</span> Запустить pytest</button>
      </div>
      <div id="task-result" class="result-box"
           aria-live="polite" aria-atomic="true">Жду запуска проверки.</div>
    </div>
  `;

  disposeMonaco();

  let editorValue = () => task.starter_code;

  try {
    const monacoApi = await ensureMonaco();
    const container = document.querySelector("#monaco-container");
    if (!container) return;

    const isDark =
      document.documentElement.getAttribute("data-theme") === "dark" ||
      (document.documentElement.getAttribute("data-theme") === null &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);

    monacoEditor = monacoApi.editor.create(container, {
      value: task.starter_code,
      language: "python",
      theme: isDark ? "vs-dark" : "vs",
      minimap: { enabled: false },
      fontSize: 14,
      lineNumbers: "on",
      scrollBeyondLastLine: false,
      automaticLayout: true,
      tabSize: 4,
      insertSpaces: true,
      wordWrap: "on",
      padding: { top: 12 },
    });

    editorValue = () => monacoEditor.getValue();
    const hint = document.querySelector("#editor-loading-hint");
    if (hint) hint.style.display = "none";
  } catch (err) {
    const hint = document.querySelector("#editor-loading-hint");
    if (hint) hint.textContent = "⚠️ Monaco не загрузился, используется textarea";
    const fallback = document.createElement("textarea");
    fallback.id = "task-editor-fallback";
    fallback.className = "code-editor";
    fallback.value = task.starter_code;
    fallback.spellcheck = false;
    fallback.setAttribute("aria-label", "Редактор кода Python — твоё решение"); /* O3 */
    fallback.setAttribute("aria-required", "true");
    const container = document.querySelector("#monaco-container");
    if (container) container.replaceWith(fallback);
    editorValue = () => fallback.value;
  }

  document.querySelector("#emulate-check").onclick = () => {
    const code = editorValue().trim();
    const starter = task.starter_code.trim();
    const result = document.querySelector("#task-result");
    const isUnchanged = code === starter;
    const onlyPass = /^def\s+\w+[^:]*:\s*\n?\s*pass\s*$/.test(code);
    const tooShort = code.replace(/\s/g, "").length < 25;

    if (isUnchanged || onlyPass || tooShort) {
      result.className = "result-box error";
      result.textContent = "❌ Похоже, решение не написано. Дополни логику и попробуй снова.";
      return;
    }
    result.className = "result-box warn";
    result.textContent = "✓ Код написан. Теперь запусти pytest для полной проверки.";
  };

  document.querySelector("#pytest-check").onclick = async () => {
    const userCode = editorValue();
    const btn = document.querySelector("#pytest-check");
    setBtn(btn, true, "");
    const result = document.querySelector("#task-result");
    try {
      const response = await api("/api/coding/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task_id: task.id, user_code: userCode }),
      });
      if (response.status === "passed") {
        result.className = "result-box ok";
        result.textContent = `✓ Все тесты прошли! ${response.passed}/${response.total} pytest.`;
        const isNew = markCurrentStepDone();
        if (isNew) addXp(XP_VALUES.task, "💻 Задача решена!");
        state.globalSummary = await api("/api/summary");
        updateProgress();
        renderSidebar();
        renderTopbar();
        const nextBtn = document.createElement("button");
        nextBtn.className = "primary-btn";
        nextBtn.style.cssText = "margin-top:12px;display:block;width:100%;";
        nextBtn.textContent = "К проверке знаний →";
        nextBtn.onclick = async () => {
          disposeMonaco();
          state.currentStepIndex = 2;
          saveState();
          await renderCurrentStep();
        };
        result.insertAdjacentElement("afterend", nextBtn);
      } else {
        result.className = "result-box error";
        result.innerHTML = `<strong>❌ Тест не прошёл:</strong><br>${formatPytestError(response.message)}`;
      }
    } catch (err) {
      result.className = "result-box error";
      result.textContent = `❌ Ошибка запроса: ${err.message}`;
    } finally {
      setBtn(btn, false, "🧪 Запустить pytest");
    }
  };
}

// ─── Quiz step ────────────────────────────────────────────────────────────────
function renderQuiz(lesson, payload) {
  const quizList = payload.quiz || [];
  if (!state.currentQuizByLesson[lesson.id] && quizList.length) {
    state.currentQuizByLesson[lesson.id] = quizList[Math.floor(Math.random() * quizList.length)];
  }
  const quiz = state.currentQuizByLesson[lesson.id] || null;

  setText("#step-title", `${lesson.title}: проверка знаний`);
  setText("#step-subtitle", "Выбери правильный ответ и нажми «Проверить».");
  const content = document.querySelector("#step-content");

  if (!quiz) {
    content.innerHTML = '<div class="quiz-panel">Для этой темы пока нет квиза.</div>';
    return;
  }

  const options = quiz.options
    .map(
      (opt, i) => `
      <label class="quiz-option" data-index="${i}">
        <input type="radio" name="quiz-answer" value="${i}" />
        <span>${opt}</span>
      </label>`
    )
    .join("");

  content.innerHTML = `
    <div class="quiz-panel">
      <span class="quiz-difficulty difficulty-${quiz.difficulty || "medium"}">${quiz.difficulty || "medium"}</span>
      <h3 class="quiz-question">${quiz.question}</h3>
      <div class="quiz-options">${options}</div>
      <button id="quiz-submit" class="primary-btn">Проверить ответ</button>
      <div id="quiz-result" class="result-box"
           aria-live="polite" aria-atomic="true">Выбери один вариант ответа.</div>
    </div>
  `;

  document.querySelector("#quiz-submit").onclick = async () => {
    const selected = document.querySelector('input[name="quiz-answer"]:checked');
    const btn = document.querySelector("#quiz-submit");
    if (!selected) {
      setText("#quiz-result", "⚠️ Нужно выбрать вариант.");
      return;
    }

    const selectedIdx = Number(selected.value);
    const isCorrect = selectedIdx === quiz.correct;

    document.querySelectorAll(".quiz-option").forEach((item) => {
      const idx = Number(item.dataset.index);
      item.classList.remove("correct", "wrong");
      if (idx === quiz.correct) item.classList.add("correct");
      else if (idx === selectedIdx && !isCorrect) item.classList.add("wrong");
    });

    btn.disabled = true;

    const qaContext = quiz.qa_context
      ? `<div class="qa-context"><strong>💡 Контекст QA:</strong> ${quiz.qa_context}</div>`
      : "";
    const result = document.querySelector("#quiz-result");

    if (isCorrect) {
      state.streak += 1;
      result.className = "result-box ok";
      result.innerHTML = `✓ Верно!${qaContext}`;
      try {
        await api("/api/progress/mark", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question_id: quiz.id, is_correct: true }),
        });
      } catch (_) {}
      const isNew = markCurrentStepDone();
      if (isNew) addXp(XP_VALUES.quiz, "🧩 Квиз пройден!");
      if (state.streak >= 3) showXpToast(`🔥 Серия ${state.streak} подряд!`);
      state.globalSummary = await api("/api/summary");
      updateProgress();
      renderSidebar();
      renderTopbar();
      saveState();
      const nextBtn = document.createElement("button");
      nextBtn.className = "primary-btn";
      nextBtn.style.cssText = "margin-top:12px;display:block;width:100%;";
      if (state.currentLessonIndex < state.lessons.length - 1) {
        nextBtn.textContent = "К следующей теме →";
        nextBtn.onclick = async () => {
          state.currentLessonIndex += 1;
          state.currentStepIndex = 0;
          saveState();
          await renderCurrentStep();
        };
      } else {
        nextBtn.textContent = "🏆 Курс завершён!";
        nextBtn.disabled = true;
      }
      result.insertAdjacentElement("afterend", nextBtn);
    } else {
      state.streak = 0;
      result.className = "result-box error";
      result.innerHTML = `❌ Неверно. Правильный ответ: <strong>${quiz.options[quiz.correct]}</strong>${qaContext}`;
      btn.disabled = false;
      saveState();
    }
  };
}

// ─── Bottom buttons ───────────────────────────────────────────────────────────
function setupBottomButtons() {
  const stepType = stepTypes[state.currentStepIndex];
  const checkBtn = document.querySelector("#action-check");
  checkBtn.style.display = stepType === "theory" ? "inline-flex" : "none";
  checkBtn.onclick = async () => {
    const isNew = markCurrentStepDone();
    if (isNew) addXp(XP_VALUES.theory, "📖 Теория прочитана!");
    state.currentStepIndex = 1;
    disposeMonaco();
    updateProgress();
    renderSidebar();
    await renderCurrentStep();
  };

  const nextTopicBtn = document.querySelector("#action-next-topic");
  let confirmPending = false;
  nextTopicBtn.onclick = async () => {
    if (!isLessonDone(getLesson().id) && !confirmPending) {
      confirmPending = true;
      const done = getCompletion(getLesson().id);
      const incomplete = stepTypes.filter((t) => !done[t]).map((t) => stepTitles[t]).join(", ");
      nextTopicBtn.textContent = `⚠ Не завершено (${incomplete}). Нажми ещё раз →`;
      nextTopicBtn.style.background = "var(--warn)";
      nextTopicBtn.style.borderColor = "var(--warn)";
      setTimeout(() => {
        if (confirmPending) {
          confirmPending = false;
          nextTopicBtn.textContent = "К следующей теме →";
          nextTopicBtn.style.background = "";
          nextTopicBtn.style.borderColor = "";
        }
      }, 3500);
      return;
    }
    if (state.currentLessonIndex < state.lessons.length - 1) {
      disposeMonaco();
      state.currentLessonIndex += 1;
      state.currentStepIndex = 0;
      saveState();
      await renderCurrentStep();
    }
  };
}

// ─── Main render ──────────────────────────────────────────────────────────────
async function renderCurrentStep() {
  const lesson = getLesson();
  const payload = await loadTopicPayload(lesson.topic);
  renderTopbar();
  renderSidebar();
  setupBottomButtons();
  const stepType = stepTypes[state.currentStepIndex];
  if (stepType === "theory") {
    await renderTheory(lesson, payload);
  } else if (stepType === "task") {
    await renderTask(lesson, payload);
  } else {
    renderQuiz(lesson, payload);
  }
  updateProgress();
}

// ─── Header controls ──────────────────────────────────────────────────────────
function setupHeaderControls() {
  document.querySelector("#prev-topic").onclick = async () => {
    if (state.currentLessonIndex > 0) {
      disposeMonaco();
      state.currentLessonIndex -= 1;
      state.currentStepIndex = 0;
      saveState();
      await renderCurrentStep();
    }
  };
  document.querySelector("#next-topic").onclick = async () => {
    if (state.currentLessonIndex < state.lessons.length - 1) {
      disposeMonaco();
      state.currentLessonIndex += 1;
      state.currentStepIndex = 0;
      saveState();
      await renderCurrentStep();
    }
  };
  document.querySelector("#theme-toggle").onclick = () => {
    state.theme =
      state.theme === "auto" ? "dark" : state.theme === "dark" ? "light" : "auto";
    applyTheme();
    if (monacoEditor && window.monaco) {
      window.monaco.editor.setTheme(
        state.theme === "dark" ||
          (state.theme === "auto" &&
            window.matchMedia("(prefers-color-scheme: dark)").matches)
          ? "vs-dark"
          : "vs"
      );
    }
    saveState();
  };
}

// ─── Bootstrap ────────────────────────────────────────────────────────────────
async function bootstrap() {
  loadState();
  applyTheme();

  const [tree, summary] = await Promise.all([
    api("/api/fundamentals/tree"),
    api("/api/summary"),
  ]);
  state.sections = tree.chapters;
  state.lessons = flattenLessons(tree.chapters);
  state.globalSummary = summary;

  if (state.currentLessonIndex >= state.lessons.length) {
    state.currentLessonIndex = 0;
  }

  setupHeaderControls();
  await renderCurrentStep();
}

bootstrap().catch((error) => {
  const summary = document.querySelector("#summary");
  if (summary) summary.textContent = `Ошибка загрузки: ${error.message}`;
  const content = document.querySelector("#step-content");
  if (content)
    content.innerHTML = `<div class="result-box error">❌ Не удалось подключиться к серверу: ${error.message}</div>`;
});
