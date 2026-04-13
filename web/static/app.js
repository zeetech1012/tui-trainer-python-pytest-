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
};

// ─── LocalStorage ─────────────────────────────────────────────────────────────
function saveState() {
  localStorage.setItem("completedSteps", JSON.stringify(state.completedSteps));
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
    streakEl.textContent = state.streak > 1 ? `🔥 ${state.streak}` : "";
    streakEl.style.display = state.streak > 1 ? "" : "none";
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
        result.textContent = `❌ Тест не прошёл:\n${response.message}`;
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
  const quiz = quizList.length
    ? quizList[Math.floor(Math.random() * quizList.length)]
    : null;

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
      <div id="quiz-result" class="result-box">Выбери один вариант ответа.</div>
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
  setupKeyboardShortcuts();
  setupSidebarSearch();
  setupModeButtons();
  addKbdHint();
  await renderCurrentStep();
}

// ─── Keyboard shortcuts ───────────────────────────────────────────────────────
function setupKeyboardShortcuts() {
  document.addEventListener("keydown", async (e) => {
    // Ignore if focus inside input/textarea/editor
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
      // Ctrl+K — open search even from input
      if (e.ctrlKey && e.key === "k") { e.preventDefault(); focusSidebarSearch(); }
      return;
    }
    if (document.activeElement?.closest(".monaco-editor")) return;

    if (e.ctrlKey && e.key === "k") { e.preventDefault(); focusSidebarSearch(); return; }
    if (e.key === "ArrowLeft" && !e.ctrlKey) {
      e.preventDefault();
      if (state.currentLessonIndex > 0) { disposeMonaco(); state.currentLessonIndex--; state.currentStepIndex = 0; saveState(); await renderCurrentStep(); }
      return;
    }
    if (e.key === "ArrowRight" && !e.ctrlKey) {
      e.preventDefault();
      if (state.currentLessonIndex < state.lessons.length - 1) { disposeMonaco(); state.currentLessonIndex++; state.currentStepIndex = 0; saveState(); await renderCurrentStep(); }
      return;
    }
    // 1/2/3 — switch tabs
    if (e.key === "1") { clickStepDot(0); return; }
    if (e.key === "2") { clickStepDot(1); return; }
    if (e.key === "3") { clickStepDot(2); return; }
    // Space/Enter — primary action
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      const checkBtn = document.querySelector("#action-check");
      if (checkBtn && checkBtn.style.display !== "none") { checkBtn.click(); return; }
      const submitBtn = document.querySelector("#quiz-submit");
      if (submitBtn && !submitBtn.disabled) { submitBtn.click(); return; }
      const runBtn = document.querySelector("#pytest-check");
      if (runBtn && !runBtn.disabled) { runBtn.click(); return; }
    }
  });
}

function clickStepDot(idx) {
  const dots = document.querySelectorAll(".step-dot");
  if (dots[idx]) dots[idx].click();
}

function focusSidebarSearch() {
  const input = document.querySelector("#sidebar-search");
  if (input) { input.focus(); input.select(); }
}

// ─── Sidebar search ───────────────────────────────────────────────────────────
function setupSidebarSearch() {
  const input = document.querySelector("#sidebar-search");
  if (!input) return;
  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    document.querySelectorAll(".lesson-btn").forEach((btn) => {
      const text = btn.textContent.toLowerCase();
      btn.style.display = !q || text.includes(q) ? "" : "none";
    });
    document.querySelectorAll(".tree-group").forEach((group) => {
      const visible = [...group.querySelectorAll(".lesson-btn")].some((b) => b.style.display !== "none");
      group.style.display = visible ? "" : "none";
    });
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { input.value = ""; input.dispatchEvent(new Event("input")); input.blur(); }
  });
}

// ─── Task timer ───────────────────────────────────────────────────────────────
let _taskTimerInterval = null;

function startTaskTimer(containerSelector) {
  clearInterval(_taskTimerInterval);
  const el = document.querySelector(containerSelector);
  if (!el) return;
  let seconds = 0;
  const update = () => {
    seconds++;
    let cls = "task-timer";
    if (seconds < 60) cls += " fast";
    else if (seconds < 180) cls += " medium";
    else cls += " slow";
    el.className = cls;
    el.textContent = `⏱ ${String(Math.floor(seconds/60)).padStart(2,"0")}:${String(seconds%60).padStart(2,"0")}`;
  };
  _taskTimerInterval = setInterval(update, 1000);
  update();
}

function stopTaskTimer() { clearInterval(_taskTimerInterval); _taskTimerInterval = null; }

// ─── Modal helpers ────────────────────────────────────────────────────────────
function openModal(html) {
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.innerHTML = `<div class="modal-box">${html}</div>`;
  overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);
  overlay.querySelector(".modal-close")?.addEventListener("click", () => overlay.remove());
  return overlay;
}

// ─── Flashcards mode ──────────────────────────────────────────────────────────
async function openFlashcards() {
  // Collect all quiz items from topicCache, pick weak or random
  let items = [];
  try {
    const data = await api("/api/modes/quiz");
    items = data.items || [];
  } catch (_) { return; }

  if (!items.length) { showXpToast("Нет вопросов для повтора!"); return; }

  // Shuffle and limit to 20
  const shuffled = [...items].sort(() => Math.random() - 0.5).slice(0, 20);
  let idx = 0;
  let known = 0;

  const renderCard = () => {
    if (idx >= shuffled.length) {
      return `
        <div style="text-align:center;padding:30px 0">
          <div style="font-size:48px;margin-bottom:12px">🎉</div>
          <h3 style="margin:0 0 8px">Повтор завершён!</h3>
          <p style="color:var(--muted)">Знаю: <strong>${known}</strong> / ${shuffled.length}</p>
          <button onclick="this.closest('.modal-overlay').remove()" class="primary-btn" style="margin-top:16px">Закрыть</button>
        </div>`;
    }
    const card = shuffled[idx];
    const correct = card.options ? card.options[card.correct] : card.answer || "";
    return `
      <div class="fc-progress">${idx + 1} / ${shuffled.length} &nbsp;·&nbsp; Знаю: ${known}</div>
      <div class="flashcard-wrap" id="fc-wrap">
        <div class="flashcard" id="fc-card">
          <div class="flashcard-face flashcard-front">
            <div class="flashcard-label">Вопрос</div>
            <div class="flashcard-q">${card.question}</div>
            <div class="flashcard-hint">👆 Нажми чтобы увидеть ответ</div>
          </div>
          <div class="flashcard-face flashcard-back">
            <div class="flashcard-label">Ответ</div>
            <div class="flashcard-a">${correct}</div>
            ${card.qa_context ? `<div class="flashcard-hint" style="margin-top:10px">💡 ${card.qa_context}</div>` : ""}
          </div>
        </div>
      </div>
      <div class="fc-actions">
        <button class="fc-btn-skip" id="fc-skip">✗ Не знаю</button>
        <button class="fc-btn-flip" id="fc-flip">Показать ответ</button>
        <button class="fc-btn-know" id="fc-know">✓ Знаю</button>
      </div>`;
  };

  const overlay = openModal(`
    <button class="modal-close">×</button>
    <div class="modal-title">🃏 Флеш-карточки</div>
    <div class="modal-subtitle">Быстрый повтор: нажми на карточку чтобы увидеть ответ</div>
    <div id="fc-body">${renderCard()}</div>
  `);

  const rebind = () => {
    overlay.querySelector("#fc-wrap")?.addEventListener("click", () => {
      overlay.querySelector("#fc-card")?.classList.toggle("flipped");
    });
    overlay.querySelector("#fc-flip")?.addEventListener("click", () => {
      overlay.querySelector("#fc-card")?.classList.add("flipped");
    });
    overlay.querySelector("#fc-know")?.addEventListener("click", () => {
      known++; idx++;
      overlay.querySelector("#fc-body").innerHTML = renderCard();
      rebind();
    });
    overlay.querySelector("#fc-skip")?.addEventListener("click", () => {
      idx++;
      overlay.querySelector("#fc-body").innerHTML = renderCard();
      rebind();
    });
  };
  rebind();
}

// ─── Interview simulation ─────────────────────────────────────────────────────
async function openSimulation() {
  const SIM_TIME = 45; // seconds per question
  let simItems = [];
  let simIdx = 0;
  let simCorrect = 0;
  let simResults = [];
  let simTimerInterval = null;
  let simTimeLeft = SIM_TIME;
  let simAnswered = false;

  const renderSetup = () => `
    <button class="modal-close">×</button>
    <div class="modal-title">🎯 Симуляция собеседования</div>
    <div class="modal-subtitle">Таймер 45 сек на вопрос — как на реальном собесе</div>
    <div class="sim-setup">
      <div>
        <label>Тематика</label>
        <select id="sim-topic">
          <option value="">Все темы</option>
          <option value="pytest">pytest</option>
          <option value="api_testing">API Testing</option>
          <option value="pytest,api_testing">pytest + API</option>
          <option value="list,dict,set,comprehensions">Python core</option>
          <option value="oop">OOP</option>
        </select>
      </div>
      <div>
        <label>Количество вопросов</label>
        <select id="sim-count">
          <option value="5">5 вопросов (~4 мин)</option>
          <option value="10" selected>10 вопросов (~8 мин)</option>
          <option value="20">20 вопросов (~15 мин)</option>
        </select>
      </div>
      <button id="sim-start" class="primary-btn" style="margin-top:4px">🚀 Начать симуляцию</button>
    </div>`;

  const renderQuestion = () => {
    const q = simItems[simIdx];
    const opts = q.options.map((opt, i) => `
      <label class="sim-option" data-index="${i}">
        <input type="radio" name="sim-ans" value="${i}" style="flex-shrink:0;margin-top:2px" />
        <span>${opt}</span>
      </label>`).join("");
    return `
      <div class="sim-counter">Вопрос ${simIdx + 1} / ${simItems.length} &nbsp;·&nbsp; ✓ ${simCorrect}</div>
      <div class="sim-timer-bar-wrap"><div class="sim-timer-bar" id="sim-bar" style="width:100%"></div></div>
      <div id="sim-time-label" style="font-size:11px;color:var(--muted);text-align:right;margin-bottom:10px">${SIM_TIME}s</div>
      <div class="sim-q">${q.question}</div>
      <div class="sim-options">${opts}</div>
      <button id="sim-submit" class="primary-btn">Ответить</button>
      <div id="sim-feedback" style="margin-top:10px"></div>`;
  };

  const renderResults = () => {
    const pct = Math.round((simCorrect / simItems.length) * 100);
    const cls = pct >= 70 ? "good" : pct >= 40 ? "ok" : "bad";
    const rows = simResults.map((r) => `
      <div class="sim-result-row ${r.ok ? "r-ok" : "r-fail"}">
        <span class="sim-result-icon">${r.ok ? "✅" : "❌"}</span>
        <span>${r.question}</span>
      </div>`).join("");
    const weak = simResults.filter(r => !r.ok).map(r => r.topic);
    const weakUniq = [...new Set(weak)];
    return `
      <div class="modal-title" style="text-align:center">Результат</div>
      <div class="sim-score ${cls}">${pct}%</div>
      <p style="text-align:center;color:var(--muted);margin:0 0 16px">${simCorrect} / ${simItems.length} правильно</p>
      ${weakUniq.length ? `<p style="font-size:13px;color:var(--warn);margin-bottom:10px">⚠️ Повтори темы: ${weakUniq.join(", ")}</p>` : ""}
      <div class="sim-results">${rows}</div>
      <div style="display:flex;gap:10px;margin-top:20px;justify-content:flex-end">
        <button id="sim-restart" class="ghost-btn">↺ Ещё раз</button>
        <button onclick="this.closest('.modal-overlay').remove()" class="primary-btn">Закрыть</button>
      </div>`;
  };

  const overlay = openModal(renderSetup());
  overlay.querySelector(".modal-close").addEventListener("click", () => { clearInterval(simTimerInterval); overlay.remove(); });

  const bindSetup = () => {
    overlay.querySelector("#sim-start")?.addEventListener("click", async () => {
      const topicVal = overlay.querySelector("#sim-topic").value;
      const count = parseInt(overlay.querySelector("#sim-count").value, 10);
      const url = topicVal ? `/api/modes/quiz?topics=${encodeURIComponent(topicVal)}` : "/api/modes/quiz";
      try {
        const data = await api(url);
        const all = (data.items || []).sort(() => Math.random() - 0.5).slice(0, count);
        if (!all.length) { showXpToast("Нет вопросов для выбранной темы"); return; }
        simItems = all;
        simIdx = 0; simCorrect = 0; simResults = [];
        overlay.querySelector(".modal-box").innerHTML = renderQuestion();
        startSimTimer();
        bindQuestion();
      } catch (e) { showXpToast("Ошибка загрузки: " + e.message); }
    });
  };

  const startSimTimer = () => {
    clearInterval(simTimerInterval);
    simTimeLeft = SIM_TIME;
    simAnswered = false;
    simTimerInterval = setInterval(() => {
      simTimeLeft--;
      const bar = overlay.querySelector("#sim-bar");
      const label = overlay.querySelector("#sim-time-label");
      const pct = (simTimeLeft / SIM_TIME) * 100;
      if (bar) {
        bar.style.width = pct + "%";
        bar.className = "sim-timer-bar" + (simTimeLeft <= 10 ? " danger" : simTimeLeft <= 20 ? " warn" : "");
      }
      if (label) label.textContent = simTimeLeft + "s";
      if (simTimeLeft <= 0 && !simAnswered) {
        simAnswered = true;
        clearInterval(simTimerInterval);
        submitSimAnswer(-1); // time out
      }
    }, 1000);
  };

  const submitSimAnswer = (selectedIdx) => {
    clearInterval(simTimerInterval);
    simAnswered = true;
    const q = simItems[simIdx];
    const isCorrect = selectedIdx === q.correct;
    if (isCorrect) simCorrect++;
    simResults.push({ ok: isCorrect, question: q.question, topic: q.topic });

    // Show feedback briefly then advance
    const feedback = overlay.querySelector("#sim-feedback");
    if (feedback) {
      if (selectedIdx === -1) {
        feedback.innerHTML = `<div class="result-box warn">⏱ Время вышло! Правильно: <strong>${q.options[q.correct]}</strong></div>`;
      } else if (isCorrect) {
        feedback.innerHTML = `<div class="result-box ok">✓ Верно!</div>`;
      } else {
        feedback.innerHTML = `<div class="result-box error">✗ Неверно. Правильно: <strong>${q.options[q.correct]}</strong></div>`;
      }
    }
    // Highlight options
    overlay.querySelectorAll(".sim-option").forEach((opt) => {
      const i = Number(opt.dataset.index);
      if (i === q.correct) opt.classList.add("correct");
      else if (i === selectedIdx && !isCorrect) opt.classList.add("wrong");
    });

    setTimeout(() => {
      simIdx++;
      if (simIdx >= simItems.length) {
        overlay.querySelector(".modal-box").innerHTML = renderResults();
        bindResults();
      } else {
        overlay.querySelector(".modal-box").innerHTML = renderQuestion();
        startSimTimer();
        bindQuestion();
      }
    }, 1500);
  };

  const bindQuestion = () => {
    const submitBtn = overlay.querySelector("#sim-submit");
    if (submitBtn) submitBtn.addEventListener("click", () => {
      if (simAnswered) return;
      const sel = overlay.querySelector('input[name="sim-ans"]:checked');
      submitSimAnswer(sel ? Number(sel.value) : -1);
    });
    overlay.querySelectorAll(".sim-option").forEach((opt) => {
      opt.addEventListener("click", () => {
        const radio = opt.querySelector("input[type=radio]");
        if (radio) radio.checked = true;
      });
    });
  };

  const bindResults = () => {
    overlay.querySelector("#sim-restart")?.addEventListener("click", () => {
      overlay.querySelector(".modal-box").innerHTML = renderSetup();
      bindSetup();
    });
  };

  bindSetup();
}

// ─── Skills dashboard ─────────────────────────────────────────────────────────
async function openSkills() {
  let skills = [];
  try {
    const data = await api("/api/skill-matrix");
    skills = data.skills || [];
  } catch (e) { showXpToast("Ошибка загрузки навыков"); return; }

  const tiles = skills.map((s) => {
    const hasSeen = s.seen > 0;
    const acc = hasSeen ? s.accuracy : null;
    const cls = !hasSeen ? "grey" : acc >= 80 ? "green" : acc >= 40 ? "yellow" : "red";
    return `
      <div class="skill-tile ${cls}">
        <div class="skill-name">${s.topic}</div>
        <div class="skill-acc ${cls}">${hasSeen ? acc + "%" : "—"}</div>
        <div class="skill-sub">${hasSeen ? `${s.seen} попыток` : "не изучено"}</div>
      </div>`;
  }).join("");

  const total = skills.length;
  const learned = skills.filter(s => s.seen > 0).length;
  const green = skills.filter(s => s.accuracy >= 80 && s.seen > 0).length;

  openModal(`
    <button class="modal-close">×</button>
    <div class="modal-title">📊 Карта навыков</div>
    <div class="modal-subtitle">${learned}/${total} тем изучено · ${green} хорошо усвоено (≥80%) · <span style="color:var(--warn)">жёлтый</span> — требует повтора · <span style="color:var(--error)">красный</span> — слабо</div>
    <div class="skills-grid">${tiles}</div>
  `);
}

// ─── Wire up mode buttons ─────────────────────────────────────────────────────
function setupModeButtons() {
  document.querySelector("#btn-flashcards")?.addEventListener("click", openFlashcards);
  document.querySelector("#btn-simulate")?.addEventListener("click", openSimulation);
  document.querySelector("#btn-skills")?.addEventListener("click", openSkills);
}

// ─── Add keyboard hint to page ────────────────────────────────────────────────
function addKbdHint() {
  const hint = document.createElement("div");
  hint.className = "kbd-hint";
  hint.innerHTML = `<span class="kbd">←</span><span class="kbd">→</span> темы &nbsp; <span class="kbd">1</span><span class="kbd">2</span><span class="kbd">3</span> шаги &nbsp; <span class="kbd">Space</span> действие &nbsp; <span class="kbd">Ctrl+K</span> поиск`;
  document.body.appendChild(hint);
}

// ─── Patch renderTask to show timer ──────────────────────────────────────────
const _origRenderTask = renderTask;
renderTask = async function(lesson, payload) {
  stopTaskTimer();
  await _origRenderTask(lesson, payload);
  // Inject timer row after editor-label-row
  const labelRow = document.querySelector(".editor-label-row");
  if (labelRow) {
    const timerSpan = document.createElement("span");
    timerSpan.id = "task-timer-display";
    timerSpan.className = "task-timer";
    timerSpan.textContent = "⏱ 00:00";
    labelRow.appendChild(timerSpan);
    startTaskTimer("#task-timer-display");
  }
  // Stop timer on solve
  const origOnClick = document.querySelector("#pytest-check")?.onclick;
  if (origOnClick) {
    document.querySelector("#pytest-check").onclick = async function() {
      await origOnClick.call(this);
      const result = document.querySelector("#task-result");
      if (result?.classList.contains("ok")) stopTaskTimer();
    };
  }
};

bootstrap().catch((error) => {
  const summary = document.querySelector("#summary");
  if (summary) summary.textContent = `Ошибка загрузки: ${error.message}`;
  const content = document.querySelector("#step-content");
  if (content)
    content.innerHTML = `<div class="result-box error">❌ Не удалось подключиться к серверу: ${error.message}</div>`;
});
