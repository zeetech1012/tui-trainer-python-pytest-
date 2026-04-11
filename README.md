# Python QA Interview Trainer (Web-only)

Интерактивный web-тренажер для подготовки к собеседованиям Python QA Automation (junior → middle).

## Что внутри

- Теория Python, pytest, API testing, Playwright в `wiki/`
- Банк задач и вопросов в `data/questions.json`
- Автопроверка coding-задач через `pytest` (`data/coding_tests.json`)
- Веб-интерфейс с учебными шагами: теория → практика → проверка
- Прогресс по шагам и темам

## Архитектура

- `web/` — FastAPI + статический фронтенд (`HTML/CSS/JS`)
- `trainer/` — ядро домена (модели, storage, сервисы, тест-раннер, wiki index)
- `data/` — вопросы, задачи, прогресс, тесты для coding
- `wiki/` — учебные материалы

## Запуск

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# основной запуск
./run.sh

# альтернатива
./run_web.sh
```

Открой: `http://127.0.0.1:8008`

## Основные API endpoints

- `GET /api/summary` — общая статистика
- `GET /api/fundamentals/tree` — дерево тем для учебного маршрута
- `POST /api/fundamentals/topic` — теория/квиз/задачи по теме
- `POST /api/coding/run` — запуск проверок решения через pytest
- `GET /api/wiki/articles` и `GET /api/wiki/article` — wiki-материалы

## Примечание

TUI-клиент удален из реализации. Проект поддерживает только web-версию.
