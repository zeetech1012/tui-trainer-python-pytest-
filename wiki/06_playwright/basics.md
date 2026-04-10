# Playwright — основы

> **Зачем автотестеру:** Playwright — современный стандарт для UI-автоматизации в Python. Используется в WB, Ozon, X5. Знание Playwright значительно выделяет кандидата на собеседовании. В отличие от Selenium, Playwright имеет встроенные auto-wait, изоляцию контекстов и нативную поддержку async.

---

## Установка

```bash
pip install pytest-playwright

# Установка браузеров (Chromium, Firefox, WebKit)
playwright install

# Только Chromium (быстрее)
playwright install chromium
```

### Структура проекта

```
project/
├── conftest.py              ← фикстуры playwright (browser, page, context)
├── pages/
│   ├── __init__.py
│   ├── login_page.py        ← Page Object
│   └── catalog_page.py
├── tests/
│   ├── conftest.py
│   ├── test_login.py
│   └── test_catalog.py
└── pytest.ini
```

---

## Первый тест

```python
# tests/test_example.py
from playwright.sync_api import Page


def test_page_title(page: Page) -> None:
    page.goto("https://playwright.dev")
    assert page.title() == "Fast and reliable end-to-end testing for modern web apps | Playwright"


def test_search_on_google(page: Page) -> None:
    page.goto("https://www.google.com")
    page.get_by_label("Поиск").fill("playwright python")
    page.get_by_label("Поиск").press("Enter")
    page.wait_for_url("**/search**")
    assert "playwright" in page.title().lower()
```

---

## Запуск

```bash
# Запуск всех тестов (headless по умолчанию)
pytest

# Запуск с открытым браузером (headed)
pytest --headed

# Замедлить для отладки
pytest --headed --slowmo 1000

# Конкретный браузер
pytest --browser chromium
pytest --browser firefox
pytest --browser webkit

# Все три браузера одновременно
pytest --browser chromium --browser firefox --browser webkit

# Видеозапись тестов
pytest --video on

# Скриншот при падении
pytest --screenshot on

# Трейс для отладки
pytest --tracing on
```

---

## pytest.ini для Playwright

```ini
# pytest.ini
[pytest]
addopts = --browser chromium --headed
testpaths = tests
```

```toml
# pyproject.toml
[tool.pytest.ini_options]
addopts = "--browser chromium"
testpaths = ["tests"]
```

---

## Встроенные фикстуры pytest-playwright

pytest-playwright автоматически предоставляет фикстуры без `conftest.py`:

```python
from playwright.sync_api import Page, BrowserContext, Browser, Playwright


# page — новая страница для каждого теста (scope="function")
def test_example(page: Page) -> None:
    page.goto("https://example.com")


# context — изолированный контекст браузера (scope="function")
def test_with_context(context: BrowserContext) -> None:
    page = context.new_page()
    page.goto("https://example.com")


# browser — браузер (scope="session")
def test_with_browser(browser: Browser) -> None:
    context = browser.new_context()
    page = context.new_page()
    page.goto("https://example.com")
    context.close()
```

---

## Конфигурация через conftest.py

```python
# conftest.py
import pytest
from playwright.sync_api import Browser, BrowserContext, Page


@pytest.fixture(scope="session")
def browser_context_args(browser_context_args: dict) -> dict:
    """Глобальные настройки контекста браузера."""
    return {
        **browser_context_args,
        "viewport": {"width": 1920, "height": 1080},
        "locale": "ru-RU",
        "timezone_id": "Europe/Moscow",
        "ignore_https_errors": True,
    }


@pytest.fixture(scope="session")
def base_url() -> str:
    return "https://your-app.example.com"


@pytest.fixture
def logged_in_page(page: Page, base_url: str) -> Page:
    """Страница с уже выполненным входом."""
    page.goto(f"{base_url}/login")
    page.get_by_label("Email").fill("qa@example.com")
    page.get_by_label("Пароль").fill("secret123")
    page.get_by_role("button", name="Войти").click()
    page.wait_for_url(f"{base_url}/dashboard")
    return page
```

---

## Headless vs Headed

| Режим | Команда | Когда использовать |
|-------|---------|-------------------|
| headless (по умолчанию) | `pytest` | CI/CD, быстрый прогон |
| headed | `pytest --headed` | Отладка, разработка теста |
| slowmo | `pytest --headed --slowmo 500` | Пошаговая отладка |

---

## Трейс и отладка

```bash
# Записать трейс
pytest --tracing on

# Открыть трейс в UI
playwright show-trace trace.zip

# Запустить Playwright Inspector (пошаговое выполнение)
PWDEBUG=1 pytest
```

```python
# Запись трейса программно
def test_with_trace(page: Page, context: BrowserContext) -> None:
    context.tracing.start(screenshots=True, snapshots=True)
    page.goto("https://example.com")
    # ... тест ...
    context.tracing.stop(path="trace.zip")
```

---

## Кодогенерация (Codegen)

```bash
# Playwright записывает твои действия и генерирует код
playwright codegen https://example.com

# Сохранить в файл
playwright codegen --target python -o test_generated.py https://example.com
```

---

## Edge-кейсы

| Ситуация | Проблема | Решение |
|----------|----------|---------|
| Тест падает только в CI | Разные viewport / DPI | Фиксировать viewport в `conftest.py` |
| `TimeoutError` на ожидание элемента | Элемент появляется медленно | Увеличить `timeout`, использовать `wait_for` |
| Тест нестабилен (flaky) | Race condition | `page.wait_for_load_state("networkidle")` |
| Разные данные в браузерах | Несовместимость CSS/JS | Тестировать на всех браузерах через `--browser` |

---

## Вопрос на собесе

**Q: Чем Playwright лучше Selenium?**

> Playwright имеет встроенный auto-wait (не нужны явные `time.sleep`), изолированные контексты браузера, нативную поддержку Shadow DOM, перехват сети из коробки, и гораздо быстрее выполняется. API более современный и выразительный.

**Q: Что такое headless-режим?**

> Браузер запускается без графического интерфейса. Используется в CI/CD — быстрее и не требует дисплея. Для отладки переключаются в `--headed` режим.
