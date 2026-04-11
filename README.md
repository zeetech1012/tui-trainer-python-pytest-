# Python QA Interview Trainer

Интерактивный web-тренажёр для подготовки к live coding собеседованиям Python QA Automation (junior → middle).
Фокус: WB, Ozon, X5, Яндекс.

## Возможности

- 📖 **Wiki-статьи** по всем темам с Markdown-рендером и подсветкой Python-кода
- 🧩 **3 шага на каждую тему:** Теория (3 вкладки) → Практика (Monaco Editor) → Квиз
- ⚡ **XP и уровни:** Junior → Middle → Senior → Principal
- 🔥 **Streak** за серии правильных ответов
- 💾 Прогресс сохраняется между сессиями (localStorage + сервер)
- 🧪 Автопроверка coding-задач через `pytest`

## Структура

```
web/         FastAPI-сервер + статический фронтенд (HTML/CSS/JS)
trainer/     Ядро: модели, storage, сервисы, wiki-index, тест-раннер
data/        questions.json, coding_tests.json, progress.json
wiki/        Учебные статьи (Markdown)
  01_basics/         Синтаксис, функции, строки, управление потоком, ошибки
  02_collections/    list, dict, set, comprehensions, live coding
  03_oop/            Классы, наследование, инкапсуляция, полиморфизм, __magic__
  04_pytest/         Основы, фикстуры, параметризация, моки, маркеры
  05_api_testing/    requests, assertions, mock API
  06_playwright/     Основы, actions, assertions, locators, page objects
```

## Запуск

```bash
./run.sh
```

Скрипт сам создаст `.venv`, установит зависимости и откроет браузер.

Сервер: `http://127.0.0.1:8008`

## Основные API

| Endpoint | Метод | Описание |
|----------|-------|----------|
| `/api/fundamentals/tree` | GET | Дерево тем (навигация) |
| `/api/fundamentals/topic` | POST | Теория/квиз/задачи по теме |
| `/api/coding/run` | POST | Запуск pytest-проверки решения |
| `/api/wiki/article` | GET | Markdown-статья по filepath |
| `/api/summary` | GET | Статистика прогресса |
| `/api/skill-matrix` | GET | Матрица навыков по темам |
| `/api/interview/session` | POST | Сессия mock-интервью |
