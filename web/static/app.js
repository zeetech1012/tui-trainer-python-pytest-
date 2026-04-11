async function api(path, options = {}) {
  const response = await fetch(path, options);
  if (!response.ok) {
    let message = `Ошибка API ${response.status}`;
    try {
      const body = await response.json();
      if (body && body.detail) {
        message = String(body.detail);
      }
    } catch (_) {
      // ignore
    }
    throw new Error(message);
  }
  return response.json();
}

function setText(selector, value) {
  const node = document.querySelector(selector);
  if (node) {
    node.textContent = value;
  }
}

const stepTypes = ["theory", "task", "quiz"];
const stepTitles = {
  theory: "Теория",
  task: "Практика",
  quiz: "Проверка",
};

const state = {
  sections: [],
  lessons: [],
  topicCache: {},
  currentLessonIndex: 0,
  currentStepIndex: 0,
  completedSteps: {},
  globalSummary: null,
  theme: "auto",
};

function flattenLessons(sections) {
  const output = [];
  sections.forEach((section) => {
    section.items.forEach((item) => {
      output.push({
        id: item.id,
        title: item.title,
        topic: item.topic,
        sectionTitle: section.title,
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
  getCompletion(lesson.id)[stepTypes[state.currentStepIndex]] = true;
}

function isLessonDone(lessonId) {
  const row = getCompletion(lessonId);
  return row.theory && row.task && row.quiz;
}

function renderSidebar() {
  const container = document.querySelector("#course-tree");
  container.innerHTML = "";
  state.sections.forEach((section) => {
    const block = document.createElement("details");
    block.className = "tree-group";
    block.open = true;
    const summary = document.createElement("summary");
    summary.textContent = section.title;
    block.appendChild(summary);

    section.items.forEach((item) => {
      const idx = state.lessons.findIndex((lesson) => lesson.id === item.id);
      const active = idx === state.currentLessonIndex;
      const done = isLessonDone(item.id);
      const button = document.createElement("button");
      button.className = `lesson-btn${active ? " active" : ""}`;
      button.type = "button";
      button.innerHTML = `
        <span class="lesson-main"><span>📖💻</span><span>${item.title}</span></span>
        <span class="lesson-status ${done ? "done" : "todo"}">${done ? "✔" : "○"}</span>
      `;
      button.onclick = async () => {
        state.currentLessonIndex = idx;
        state.currentStepIndex = 0;
        await renderCurrentStep();
      };
      block.appendChild(button);
    });
    container.appendChild(block);
  });
}

function renderTopbar() {
  const lesson = getLesson();
  const currentStepType = stepTypes[state.currentStepIndex];
  setText("#breadcrumbs", `${lesson.sectionTitle} → ${lesson.title} → ${stepTitles[currentStepType]}`);

  const dots = document.querySelector("#step-dots");
  dots.innerHTML = "";
  const done = getCompletion(lesson.id);
  stepTypes.forEach((type, index) => {
    const dot = document.createElement("button");
    dot.className = "step-dot";
    dot.title = stepTitles[type];
    if (done[type]) {
      dot.classList.add("done");
    }
    if (index === state.currentStepIndex) {
      dot.classList.add("active");
    }
    dot.onclick = async () => {
      state.currentStepIndex = index;
      await renderCurrentStep();
    };
    dots.appendChild(dot);
  });
}

function updateProgress() {
  const total = state.lessons.length * stepTypes.length;
  let done = 0;
  state.lessons.forEach((lesson) => {
    const row = getCompletion(lesson.id);
    stepTypes.forEach((type) => {
      if (row[type]) {
        done += 1;
      }
    });
  });
  setText("#progress-label", `${done} / ${total} шагов пройдено`);
  document.querySelector("#progress-fill").style.width = `${total ? (done / total) * 100 : 0}%`;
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

function renderTheory(lesson, payload) {
  const card = payload.theory[0];
  setText("#step-title", lesson.title);
  setText("#step-subtitle", "Сначала теория. Затем закрепи тему через практику.");
  const content = document.querySelector("#step-content");
  if (!card) {
    content.innerHTML = '<div class="theory-body">Теоретический блок пока пустой.</div>';
    return;
  }
  content.innerHTML = `
    <div class="theory-body">${card.answer}</div>
    <div class="rule-good">✅ Правильно: сначала понять идею, потом писать код.</div>
    <div class="rule-bad">❌ Неправильно: пропускать edge-кейсы (пустые данные, None, границы).</div>
  `;
}

function renderTask(lesson, payload) {
  const task = payload.coding[0];
  setText("#step-title", `${lesson.title}: практическое задание`);
  setText("#step-subtitle", "Реши задачу в редакторе ниже и проверь результат.");
  const content = document.querySelector("#step-content");
  if (!task) {
    content.innerHTML = '<div class="task-panel">Для этой темы пока нет coding-задачи.</div>';
    return;
  }

  const hint = task.hints && task.hints.length ? task.hints[0] : "Сначала опиши edge-кейсы";
  content.innerHTML = `
    <div class="task-panel">
      <h3>Условие</h3>
      <p>${task.description}</p>
      <div class="examples-grid">
        <div class="example-box"><strong>Ввод</strong><br/>Пример из условия или свой кейс</div>
        <div class="example-box"><strong>Вывод</strong><br/>Ожидаемый корректный результат</div>
      </div>
      <label for="task-editor">Решение:</label>
      <textarea id="task-editor" class="code-editor">${task.starter_code}</textarea>
      <p>${hint}</p>
      <div class="task-actions">
        <button id="emulate-check" class="check-btn">▶ Проверить (эмуляция)</button>
        <button id="pytest-check" class="run-btn">Проверить pytest</button>
      </div>
      <div id="task-result" class="result-box">Жду запуска проверки.</div>
    </div>
  `;

  document.querySelector("#emulate-check").onclick = () => {
    const code = document.querySelector("#task-editor").value.trim();
    const result = document.querySelector("#task-result");
    if (code.length < 40 || code.includes("pass")) {
      result.className = "result-box error";
      result.textContent = "❌ Эмуляция: решение выглядит сырым. Дополни логику.";
      return;
    }
    result.className = "result-box ok";
    result.textContent = "✓ Эмуляция успешна. Теперь запусти pytest.";
  };

  document.querySelector("#pytest-check").onclick = async () => {
    const userCode = document.querySelector("#task-editor").value;
    const response = await api("/api/coding/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task_id: task.id, user_code: userCode }),
    });
    const result = document.querySelector("#task-result");
    if (response.status === "passed") {
      result.className = "result-box ok";
      result.textContent = `✓ Верно! Пройдено ${response.passed}/${response.total}.`;
      markCurrentStepDone();
      state.globalSummary = await api("/api/summary");
      updateProgress();
      renderSidebar();
      renderTopbar();
    } else {
      result.className = "result-box error";
      result.textContent = `❌ Ошибка:\n${response.message}`;
    }
  };
}

function renderQuiz(lesson, payload) {
  const quiz = payload.quiz[0];
  setText("#step-title", `${lesson.title}: проверка знаний`);
  setText("#step-subtitle", "Ответь на вопрос и проверь себя.");
  const content = document.querySelector("#step-content");
  if (!quiz) {
    content.innerHTML = '<div class="quiz-panel">Для этой темы пока нет вопроса квиза.</div>';
    return;
  }

  const options = quiz.options
    .map(
      (option, index) => `
      <label class="quiz-option" data-index="${index}">
        <input type="radio" name="quiz-answer" value="${index}" />
        ${option}
      </label>
    `
    )
    .join("");

  content.innerHTML = `
    <div class="quiz-panel">
      <h3>${quiz.question}</h3>
      <div>${options}</div>
      <button id="quiz-submit" class="primary-btn">Проверить</button>
      <div id="quiz-result" class="result-box">Выбери один вариант ответа.</div>
    </div>
  `;

  document.querySelector("#quiz-submit").onclick = async () => {
    const selected = document.querySelector('input[name="quiz-answer"]:checked');
    if (!selected) {
      setText("#quiz-result", "Нужно выбрать вариант.");
      return;
    }

    const selectedIndex = Number(selected.value);
    const isCorrect = selectedIndex === quiz.correct;
    document.querySelectorAll(".quiz-option").forEach((item) => {
      const idx = Number(item.dataset.index);
      item.classList.remove("correct", "wrong");
      if (idx === quiz.correct) {
        item.classList.add("correct");
      } else if (idx === selectedIndex && !isCorrect) {
        item.classList.add("wrong");
      }
    });

    const result = document.querySelector("#quiz-result");
    if (isCorrect) {
      result.className = "result-box ok";
      result.textContent = "✓ Верно! Тема закреплена.";
      await api("/api/progress/mark", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question_id: quiz.id, is_correct: true }),
      });
      markCurrentStepDone();
      state.globalSummary = await api("/api/summary");
      updateProgress();
      renderSidebar();
      renderTopbar();
    } else {
      result.className = "result-box error";
      result.textContent = "❌ Неверно. Попробуй еще раз.";
    }
  };
}

function setupBottomButtons() {
  const stepType = stepTypes[state.currentStepIndex];
  const checkBtn = document.querySelector("#action-check");
  checkBtn.style.display = stepType === "theory" ? "inline-flex" : "none";
  checkBtn.onclick = async () => {
    markCurrentStepDone();
    state.currentStepIndex = 1;
    updateProgress();
    renderSidebar();
    await renderCurrentStep();
  };

  document.querySelector("#action-next-topic").onclick = async () => {
    if (state.currentLessonIndex < state.lessons.length - 1) {
      state.currentLessonIndex += 1;
      state.currentStepIndex = 0;
      await renderCurrentStep();
    }
  };
}

async function renderCurrentStep() {
  const lesson = getLesson();
  const payload = await loadTopicPayload(lesson.topic);
  renderTopbar();
  renderSidebar();
  setupBottomButtons();
  const stepType = stepTypes[state.currentStepIndex];
  if (stepType === "theory") {
    renderTheory(lesson, payload);
  } else if (stepType === "task") {
    renderTask(lesson, payload);
  } else {
    renderQuiz(lesson, payload);
  }
  updateProgress();
}

function setupHeaderControls() {
  document.querySelector("#prev-topic").onclick = async () => {
    if (state.currentLessonIndex > 0) {
      state.currentLessonIndex -= 1;
      state.currentStepIndex = 0;
      await renderCurrentStep();
    }
  };
  document.querySelector("#next-topic").onclick = async () => {
    if (state.currentLessonIndex < state.lessons.length - 1) {
      state.currentLessonIndex += 1;
      state.currentStepIndex = 0;
      await renderCurrentStep();
    }
  };
  document.querySelector("#theme-toggle").onclick = () => {
    const root = document.documentElement;
    if (state.theme === "auto") {
      state.theme = "dark";
      root.setAttribute("data-theme", "dark");
    } else if (state.theme === "dark") {
      state.theme = "light";
      root.setAttribute("data-theme", "light");
    } else {
      state.theme = "auto";
      root.removeAttribute("data-theme");
    }
  };
}

async function bootstrap() {
  const [tree, summary] = await Promise.all([
    api("/api/fundamentals/tree"),
    api("/api/summary"),
  ]);
  state.sections = tree.chapters;
  state.lessons = flattenLessons(tree.chapters);
  state.globalSummary = summary;
  setupHeaderControls();
  await renderCurrentStep();
}

bootstrap().catch((error) => {
  setText("#summary", `Ошибка загрузки: ${error.message}`);
});
