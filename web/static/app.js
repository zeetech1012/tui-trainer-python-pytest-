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

// ─── State ────────────────────────────────────────────────────────────────────
let monacoEditor = null;
let monacoScriptLoading = false;
let monacoScriptLoaded = false;

const state = {
  sections: [],
  lessons: [],
  topicCache: {},
  wikiCache: {},
  currentLessonIndex: 0,
  currentStepIndex: 0,
  completedSteps: {},
  quizHistory: {},      // { lessonId: { questionId: correct|wrong } }
  globalSummary: null,
  theme: "auto",
  xp: 0,
  streak: 0,
};

// ─── LocalStorage ─────────────────────────────────────────────────────────────
function saveState() {
  localStorage.setItem("completedSteps", JSON.stringify(state.completedSteps));
  localStorage.setItem("quizHistory", JSON.stringify(state.quizHistory));
  localStorage.setItem("theme", state.theme);
  localStorage.setItem("xp", String(state.xp));
  localStorage.setItem("streak", String(state.streak));
  localStorage.setItem("currentLessonIndex", String(state.currentLessonIndex));
}

function loadState() {
  try {
    const saved = localStorage.getItem("completedSteps");
    if (saved) state.completedSteps = JSON.parse(saved);
  } catch (_) {
    state.completedSteps = {};
  }
  try {
    const savedHistory = localStorage.getItem("quizHistory");
    if (savedHistory) state.quizHistory = JSON.parse(savedHistory);
  } catch (_) {
    state.quizHistory = {};
  }
  state.theme = localStorage.getItem("theme") || "auto";
  state.xp = parseInt(localStorage.getItem("xp") || "0", 10);
  state.streak = parseInt(localStorage.getItem("streak") || "0", 10);
  const savedIdx = parseInt(localStorage.getItem("currentLessonIndex") || "0", 10);
  if (!isNaN(savedIdx)) state.currentLessonIndex = savedIdx;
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
    setTimeout(() => showXpToast(`${newLevel.emoji} Уровень: ${newLevel.name}!`), 4200);
  }
  updateXpDisplay();
  saveState();
}

function showXpToast(message) {
  const toast = document.querySelector("#xp-toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => toast.classList.remove("visible"), 4000);
}

function updateXpDisplay() {
  const level = getLevel(state.xp);
  const el = document.querySelector("#xp-display");
  if (el) el.innerHTML = `${level.emoji} ${state.xp} XP · <span class="level-name">${level.name}</span>`;
  const streakEl = document.querySelector("#streak-display");
  if (streakEl) {
    streakEl.textContent = state.streak > 1 ? `🔥 ${state.streak}` : "";
    streakEl.style.display = state.streak > 1 ? "" : "none";
  }
}

// ─── Monaco Editor ────────────────────────────────────────────────────────────
async function ensureMonaco() {
  if (window.monaco) return window.monaco;
  if (monacoScriptLoaded) return window.monaco;
  if (monacoScriptLoading) {
    // Wait until loaded
    return new Promise((resolve, reject) => {
      const interval = setInterval(() => {
        if (window.monaco) { clearInterval(interval); resolve(window.monaco); }
        if (!monacoScriptLoading) { clearInterval(interval); reject(new Error("Monaco не загрузился")); }
      }, 100);
      setTimeout(() => { clearInterval(interval); reject(new Error("Monaco timeout")); }, 15000);
    });
  }
  monacoScriptLoading = true;
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src =
      "https://cdn.jsdelivr.net/npm/monaco-editor@0.45.0/min/vs/loader.js";
    script.onload = () => {
      window.require.config({
        paths: { vs: "https://cdn.jsdelivr.net/npm/monaco-editor@0.45.0/min/vs" },
      });
      window.require(["vs/editor/editor.main"], () => {
        monacoScriptLoading = false;
        monacoScriptLoaded = true;
        resolve(window.monaco);
      });
    };
    script.onerror = () => {
      monacoScriptLoading = false;
      reject(new Error("Monaco не загрузился"));
    };
    document.head.appendChild(script);
  });
}

function disposeMonaco() {
  if (monacoEditor) {
    try { monacoEditor.dispose(); } catch (_) {}
    monacoEditor = null;
  }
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

// ─── Spaced repetition: pick quiz question ────────────────────────────────────
function pickQuizQuestion(quizList, lessonId) {
  if (!quizList.length) return null;
  const history = state.quizHistory[lessonId] || {};

  // Separate: unseen, seen-wrong, seen-correct
  const unseen = quizList.filter((q) => !(q.id in history));
  const wrong = quizList.filter((q) => history[q.id] === "wrong");
  const correct = quizList.filter((q) => history[q.id] === "correct");

  // Priority: unseen > wrong > correct
  const pool = unseen.length ? unseen : wrong.length ? wrong : correct;
  return pool[Math.floor(Math.random() * pool.length)];
}

function recordQuizAnswer(lessonId, questionId, isCorrect) {
  if (!state.quizHistory[lessonId]) state.quizHistory[lessonId] = {};
  state.quizHistory[lessonId][questionId] = isCorrect ? "correct" : "wrong";
  saveState();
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
      btn.dataset.title = item.title.toLowerCase();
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

  // Re-apply current search filter after re-render
  applySearch(document.querySelector("#topic-search")?.value || "");
}

// ─── Sidebar search ───────────────────────────────────────────────────────────
function applySearch(query) {
  const q = query.trim().toLowerCase();
  document.querySelectorAll(".tree-group").forEach((group) => {
    let anyVisible = false;
    group.querySelectorAll(".lesson-btn").forEach((btn) => {
      const match = !q || btn.dataset.title.includes(q);
      btn.classList.toggle("hidden", !match);
      if (match) anyVisible = true;
    });
    group.classList.toggle("all-hidden", !anyVisible);
  });
}

function setupSearch() {
  const input = document.querySelector("#topic-search");
  if (!input) return;
  input.addEventListener("input", (e) => applySearch(e.target.value));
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
    dot.setAttribute("aria-label", `Шаг: ${stepTitles[t]}`);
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
      ? state.globalSummary.weakest_topics.join(", ")
      : "пока нет";
    setText(
      "#summary",
      `Попыток: ${state.globalSummary.total_attempts} | Точность: ${state.globalSummary.overall_accuracy}% | Слабые темы: ${weak}`
    );
  }
}

// ─── Tab switcher helper ──────────────────────────────────────────────────────
function setupTabs(container) {
  container.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.onclick = () => {
      container.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      container.querySelectorAll("[data-panel]").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      container.querySelector(`[data-panel="${btn.dataset.tab}"]`).classList.add("active");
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
    <div class="tab-bar">
      <button class="tab-btn active" data-tab="0">📖 Теория</button>
      <button class="tab-btn" data-tab="1">💻 Примеры кода (${codeBlocks.length})</button>
      <button class="tab-btn" data-tab="2">💬 На собесе (${allCards.length})</button>
    </div>
    <div class="tab-panels">
      <div class="tab-panel active" data-panel="0">
        <div class="markdown-body">${articleHtml || "<p>Статья пока не добавлена.</p>"}</div>
      </div>
      <div class="tab-panel" data-panel="1">
        <div class="code-examples-grid">${codeTabHtml}</div>
      </div>
      <div class="tab-panel" data-panel="2">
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
        <label class="editor-label">Твоё решение:</label>
        <span class="editor-loading-hint" id="editor-loading-hint">⏳ Загрузка редактора...</span>
      </div>
      <div id="monaco-container" class="monaco-container"></div>
      <div class="task-actions">
        <button id="emulate-check" class="check-btn">▶ Быстрая проверка</button>
        <button id="pytest-check" class="run-btn">🧪 Запустить pytest</button>
      </div>
      <div id="task-result" class="result-box">Жду запуска проверки.</div>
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
    fallback.style.cssText = "width:100%;min-height:220px;font-family:monospace;font-size:13px;padding:10px;border-radius:8px;border:1px solid var(--border);background:var(--code-bg);color:#e2e8f0;resize:vertical;";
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
      } else {
        result.className = "result-box error";
        result.innerHTML = formatTestError(response);
      }
    } catch (err) {
      result.className = "result-box error";
      result.textContent = `❌ Ошибка запроса: ${err.message}`;
    } finally {
      setBtn(btn, false, "🧪 Запустить pytest");
    }
  };
}

function formatTestError(response) {
  const lines = [`❌ ${response.message}`];
  if (response.failed_tests && response.failed_tests.length) {
    lines.push(`\nПровальные тесты: ${response.failed_tests.slice(0, 5).join(", ")}`);
  }
  if (response.passed > 0) {
    lines.push(`\nПрошло: ${response.passed}/${response.total}`);
  }
  return lines.join("").replace(/\n/g, "<br>");
}

// ─── Quiz step ────────────────────────────────────────────────────────────────
function renderQuiz(lesson, payload) {
  const quizList = payload.quiz || [];
  const quiz = pickQuizQuestion(quizList, lesson.id);

  setText("#step-title", `${lesson.title}: проверка знаний`);
  setText("#step-subtitle", "Выбери правильный ответ и нажми «Проверить».");
  const content = document.querySelector("#step-content");

  if (!quiz) {
    content.innerHTML = '<div class="quiz-panel">Для этой темы пока нет квиза.</div>';
    return;
  }

  const streakWarn = state.streak >= 3
    ? `<div class="streak-warn">🔥 Серия ${state.streak}! Не ошибись — серия сбросится.</div>`
    : "";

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
      ${streakWarn}
      <span class="quiz-difficulty difficulty-${quiz.difficulty || "medium"}">${quiz.difficulty || "medium"}</span>
      <h3 class="quiz-question">${quiz.question}</h3>
      <div class="quiz-options">${options}</div>
      <button id="quiz-submit" class="primary-btn">Проверить ответ</button>
      <div id="quiz-result" class="result-box">Выбери один вариант ответа.</div>
    </div>
  `;

  const submitBtn = document.querySelector("#quiz-submit");
  let submitted = false;

  submitBtn.onclick = async () => {
    if (submitted) return;
    const selected = document.querySelector('input[name="quiz-answer"]:checked');
    if (!selected) {
      setText("#quiz-result", "⚠️ Нужно выбрать вариант.");
      return;
    }

    submitted = true;
    submitBtn.disabled = true;

    const selectedIdx = Number(selected.value);
    const isCorrect = selectedIdx === quiz.correct;

    document.querySelectorAll(".quiz-option").forEach((item) => {
      const idx = Number(item.dataset.index);
      item.classList.remove("correct", "wrong");
      if (idx === quiz.correct) item.classList.add("correct");
      else if (idx === selectedIdx && !isCorrect) item.classList.add("wrong");
    });

    const qaContext = quiz.qa_context
      ? `<div class="qa-context"><strong>💡 Контекст QA:</strong> ${quiz.qa_context}</div>`
      : "";
    const result = document.querySelector("#quiz-result");

    recordQuizAnswer(lesson.id, quiz.id, isCorrect);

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
    } else {
      state.streak = 0;
      result.className = "result-box error";
      result.innerHTML = `❌ Неверно. Правильный ответ: <strong>${quiz.options[quiz.correct]}</strong>${qaContext}`;
      submitBtn.disabled = false;
      submitted = false;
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

  document.querySelector("#action-next-topic").onclick = async () => {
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

// ─── Keyboard shortcuts ───────────────────────────────────────────────────────
function setupKeyboardShortcuts() {
  const hint = document.getElementById("keyboard-hint");

  document.addEventListener("keydown", async (e) => {
    // Skip if focus is in input/textarea/editor
    const tag = document.activeElement?.tagName;
    const inEditor = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    const inMonaco = document.activeElement?.closest(".monaco-editor");
    if (inEditor || inMonaco) return;

    switch (e.key) {
      case "j":
      case "ArrowRight":
        if (state.currentLessonIndex < state.lessons.length - 1) {
          e.preventDefault();
          disposeMonaco();
          state.currentLessonIndex += 1;
          state.currentStepIndex = 0;
          saveState();
          await renderCurrentStep();
        }
        break;
      case "k":
      case "ArrowLeft":
        if (state.currentLessonIndex > 0) {
          e.preventDefault();
          disposeMonaco();
          state.currentLessonIndex -= 1;
          state.currentStepIndex = 0;
          saveState();
          await renderCurrentStep();
        }
        break;
      case "1":
        e.preventDefault();
        disposeMonaco();
        state.currentStepIndex = 0;
        await renderCurrentStep();
        break;
      case "2":
        e.preventDefault();
        disposeMonaco();
        state.currentStepIndex = 1;
        await renderCurrentStep();
        break;
      case "3":
        e.preventDefault();
        disposeMonaco();
        state.currentStepIndex = 2;
        await renderCurrentStep();
        break;
      case "Enter": {
        const quizBtn = document.querySelector("#quiz-submit:not([disabled])");
        if (quizBtn) { e.preventDefault(); quizBtn.click(); }
        break;
      }
      case "/": {
        e.preventDefault();
        const searchInput = document.querySelector("#topic-search");
        if (searchInput) searchInput.focus();
        break;
      }
      case "?":
        if (hint) {
          hint.classList.toggle("visible");
          clearTimeout(hint._timer);
          if (hint.classList.contains("visible")) {
            hint._timer = setTimeout(() => hint.classList.remove("visible"), 5000);
          }
        }
        break;
    }
  });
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
  setupSearch();
  setupKeyboardShortcuts();
  await renderCurrentStep();
}

bootstrap().catch((error) => {
  const summary = document.querySelector("#summary");
  if (summary) summary.textContent = `Ошибка загрузки: ${error.message}`;
  const content = document.querySelector("#step-content");
  if (content)
    content.innerHTML = `<div class="result-box error">❌ Не удалось подключиться к серверу: ${error.message}</div>`;
});
