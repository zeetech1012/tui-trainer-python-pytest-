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
      // ignore parse errors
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

const state = {
  allCodingTasks: [],
  roadmap: [],
  skills: [],
  activeButton: null,
};

function setActiveButton(button) {
  if (state.activeButton) {
    state.activeButton.classList.remove("active");
  }
  state.activeButton = button;
  if (state.activeButton) {
    state.activeButton.classList.add("active");
  }
}

async function loadTopStats() {
  const summary = await api("/api/summary");
  const weak = summary.weakest_topics.length ? summary.weakest_topics.join(", ") : "пока нет";
  setText(
    "#summary",
    `Прогресс: ${summary.total_attempts} попыток | Точность: ${summary.overall_accuracy}% | Слабые темы: ${weak}`
  );
  return summary;
}

async function loadMetaPanels() {
  const [roadmap, skills] = await Promise.all([api("/api/roadmap"), api("/api/skill-matrix")]);
  state.roadmap = roadmap.weeks;
  state.skills = skills.skills;
}

function renderMiniStats(topic) {
  const bestSkill = state.skills
    .slice()
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map((item) => `${item.skill}: ${item.score}%`)
    .join("\n");
  const week = state.roadmap.find((item) => item.topics.includes(topic));
  const weekText = week ? `Неделя ${week.week}: ${week.title}` : "Неделя: в общем режиме";
  setText("#mini-stats", `${weekText}\n${bestSkill || "Навыки обновятся после попыток"}`);
}

function renderCodingTasks(tasks) {
  const select = document.querySelector("#coding-task");
  const editor = document.querySelector("#coding-editor");
  if (!tasks.length) {
    select.innerHTML = '<option value="">Нет задач для этой темы</option>';
    editor.value = "# Здесь пока нет задачи для текущей темы.";
    return;
  }
  select.innerHTML = tasks
    .map((item) => `<option value="${item.id}">${item.id} | ${item.topic} | ${item.description}</option>`)
    .join("");
  editor.value = tasks[0].starter_code;

  select.onchange = () => {
    const current = tasks.find((item) => item.id === select.value);
    if (current) {
      editor.value = current.starter_code;
      setText("#coding-hint", `Подсказка: ${current.hints && current.hints.length ? current.hints[0] : "Сначала опиши edge-кейсы."}`);
    }
  };
}

async function showWikiArticle(item, button) {
  setActiveButton(button);
  const article = await api(`/api/wiki/article?filepath=${encodeURIComponent(item.filepath)}`);
  setText("#topic-title", item.title);
  setText("#topic-subtitle", `${item.section} | Тема: ${item.topic}`);
  setText("#topic-content", article.content);
  renderMiniStats(item.topic);
  const topicTasks = state.allCodingTasks.filter((task) => task.topic === item.topic);
  renderCodingTasks(topicTasks.length ? topicTasks : state.allCodingTasks.slice(0, 8));
  setText("#coding-output", "Готово к запуску. Запусти pytest-проверку после решения.");
}

function buildFundamentalsTheory(topicData) {
  const lines = [];
  lines.push(`Тема тренажера: ${topicData.topic}`);
  lines.push("");
  lines.push("Краткий план:");
  lines.push("1) Прочитай теорию.");
  lines.push("2) Ответь на 2-3 вопроса квиза мысленно.");
  lines.push("3) Реши задачу в консоли ниже и проверь pytest.");
  lines.push("");
  if (topicData.theory.length) {
    const card = topicData.theory[0];
    lines.push(`Вопрос: ${card.question}`);
    lines.push("");
    lines.push(`Объяснение: ${card.answer}`);
  }
  if (topicData.quiz.length) {
    lines.push("");
    lines.push("Вопросы для самопроверки:");
    topicData.quiz.slice(0, 3).forEach((item, idx) => {
      lines.push(`${idx + 1}. ${item.question}`);
    });
  }
  return lines.join("\n");
}

async function showFundamentalsTopic(item, button) {
  setActiveButton(button);
  const topicData = await api("/api/fundamentals/topic", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic: item.topic }),
  });
  setText("#topic-title", item.title);
  setText("#topic-subtitle", "Тренажер по основам Python (ориентир: Metanit)");
  setText("#topic-content", buildFundamentalsTheory(topicData));
  renderMiniStats(item.topic);
  renderCodingTasks(topicData.coding.length ? topicData.coding : state.allCodingTasks.slice(0, 8));
  setText(
    "#coding-output",
    "Режим основ: сначала реши задачу, потом проверь edge-кейсы (пустой ввод, None, дубликаты)."
  );
}

function createTreeSection(title, items, onClick) {
  const details = document.createElement("details");
  details.className = "tree-section";
  details.open = true;

  const summary = document.createElement("summary");
  summary.textContent = title;
  details.appendChild(summary);

  items.forEach((item) => {
    const btn = document.createElement("button");
    btn.className = "tree-item";
    btn.type = "button";
    btn.textContent = item.title;
    btn.onclick = () => onClick(item, btn);
    details.appendChild(btn);
  });

  return details;
}

function groupWikiBySection(items) {
  const groups = {};
  items.forEach((item) => {
    if (!groups[item.section]) {
      groups[item.section] = [];
    }
    groups[item.section].push(item);
  });
  return groups;
}

async function buildTreeMenu() {
  const container = document.querySelector("#tree-menu");
  const [fundamentals, wiki] = await Promise.all([
    api("/api/fundamentals/tree"),
    api("/api/wiki/articles"),
  ]);

  container.innerHTML = "";
  fundamentals.chapters.forEach((chapter) => {
    container.appendChild(
      createTreeSection(`📘 ${chapter.title}`, chapter.items, showFundamentalsTopic)
    );
  });

  const wikiGroups = groupWikiBySection(wiki.items);
  Object.keys(wikiGroups).forEach((section) => {
    container.appendChild(
      createTreeSection(`📖 ${section}`, wikiGroups[section], showWikiArticle)
    );
  });
}

async function runCoding() {
  const taskId = document.querySelector("#coding-task").value;
  const userCode = document.querySelector("#coding-editor").value;
  if (!taskId) {
    setText("#coding-output", "Сначала выбери задачу.");
    return;
  }
  const result = await api("/api/coding/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ task_id: taskId, user_code: userCode }),
  });
  setText(
    "#coding-output",
    `${result.message}\nСтатус: ${result.status}\nПройдено: ${result.passed}/${result.total}\n\n${result.output}`
  );
  await loadTopStats();
  await loadMetaPanels();
}

async function bootstrap() {
  const coding = await api("/api/modes/coding");
  state.allCodingTasks = coding.items;
  await Promise.all([loadTopStats(), loadMetaPanels()]);
  await buildTreeMenu();
  renderCodingTasks(state.allCodingTasks.slice(0, 8));
  setText(
    "#topic-content",
    "Слева выбери тему из древовидного меню. Внизу сразу доступна консоль для практики."
  );
}

document.querySelector("#run-coding").addEventListener("click", () => {
  runCoding().catch((error) => setText("#coding-output", `Ошибка: ${error.message}`));
});

bootstrap().catch((error) => {
  setText("#summary", `Ошибка загрузки: ${error.message}`);
});
