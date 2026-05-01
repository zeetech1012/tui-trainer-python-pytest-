from __future__ import annotations

from pathlib import Path

WIKI_ROOT = Path(__file__).parent.parent / "wiki"

# (section_id, title, icon, [(article_id, filepath, title, topic)])
WIKI_STRUCTURE: list[tuple[str, str, str, list[tuple[str, str, str, str]]]] = [
    (
        "basics",
        "Основы Python",
        "🐍",
        [
            ("python_syntax", "01_basics/python_syntax_guide.md", "Python с нуля: синтаксис и символы", "strings"),
            ("builtins", "01_basics/builtins.md", "Встроенные функции (Built-ins)", "strings"),
            ("functions", "01_basics/functions.md", "Функции", "functions"),
            ("strings", "01_basics/strings.md", "Строки", "strings"),
            ("control_flow", "01_basics/control_flow.md", "Управление потоком", "errors"),
            ("error_handling", "01_basics/error_handling.md", "Обработка ошибок и исключений", "errors"),
        ],
    ),
    (
        "collections",
        "Коллекции",
        "📦",
        [
            ("lists", "02_collections/lists.md", "Списки (list)", "list"),
            ("dicts", "02_collections/dicts.md", "Словари (dict)", "dict"),
            ("sets_tuples", "02_collections/sets_tuples.md", "Множества и кортежи", "set"),
            ("comprehensions", "02_collections/comprehensions.md", "Comprehensions", "comprehensions"),
            ("live_coding_arrays", "02_collections/live_coding_arrays.md", "Live coding по массивам", "algorithms"),
        ],
    ),
    (
        "oop",
        "ООП",
        "🏗️",
        [
            ("classes", "03_oop/classes.md", "Классы", "oop"),
            ("inheritance", "03_oop/inheritance.md", "Наследование", "oop"),
            ("encapsulation", "03_oop/encapsulation.md", "Инкапсуляция", "oop"),
            ("polymorphism", "03_oop/polymorphism.md", "Полиморфизм", "oop"),
            ("magic_methods", "03_oop/magic_methods.md", "Магические методы", "oop"),
        ],
    ),
    (
        "pytest_section",
        "Pytest",
        "🧪",
        [
            ("pytest_basics", "04_pytest/basics.md", "Основы pytest", "pytest"),
            ("pytest_best_practices", "04_pytest/qa_best_practices.md", "Best practices для QA", "pytest"),
            ("fixtures", "04_pytest/fixtures.md", "Фикстуры", "pytest"),
            ("parametrize", "04_pytest/parametrize.md", "Параметризация", "pytest"),
            ("mocking", "04_pytest/mocking.md", "Моки", "pytest"),
            ("markers", "04_pytest/markers.md", "Маркеры", "pytest"),
        ],
    ),
    (
        "api_testing",
        "API-тестирование",
        "🌐",
        [
            ("requests_basics", "05_api_testing/requests_basics.md", "Requests — основы", "api_testing"),
            ("assertions", "05_api_testing/assertions.md", "Assertions для API", "api_testing"),
            ("mock_api", "05_api_testing/mock_api.md", "Моки для API", "api_testing"),
        ],
    ),
    (
        "playwright",
        "Playwright",
        "🎭",
        [
            ("pw_basics", "06_playwright/basics.md", "Основы Playwright", "playwright"),
            ("pw_actions", "06_playwright/actions.md", "Actions", "playwright"),
            ("pw_assertions", "06_playwright/assertions.md", "Assertions", "playwright"),
            ("pw_locators", "06_playwright/locators.md", "Locators", "playwright"),
            ("pw_fixtures", "06_playwright/fixtures_and_pages.md", "Fixtures и Page Objects", "playwright"),
        ],
    ),
]

ALL_ARTICLES: list[tuple[str, str, str, str, str]] = [
    (article_id, filepath, title, section_title, topic)
    for _sec_id, section_title, _icon, articles in WIKI_STRUCTURE
    for article_id, filepath, title, topic in articles
]


def load_wiki_article(filepath: str) -> str:
    path = WIKI_ROOT / filepath
    if path.exists():
        return path.read_text(encoding="utf-8")
    return f"# Статья не найдена\n\nФайл `{path}` не существует."
