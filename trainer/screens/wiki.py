from __future__ import annotations

from textual.app import ComposeResult
from textual.screen import Screen
from textual.widgets import Button, Footer, Header, Label, Markdown, Static
from textual.containers import ScrollableContainer

from trainer.wiki_index import ALL_ARTICLES, WIKI_STRUCTURE, load_wiki_article


class WikiMenuScreen(Screen):
    """Оглавление ВИКИ — выбор раздела и статьи."""

    BINDINGS = [
        ("escape", "back", "← Назад"),
        ("j", "scroll_down", "↓"),
        ("k", "scroll_up", "↑"),
    ]

    def compose(self) -> ComposeResult:
        yield Header(show_clock=True)
        yield Footer()
        with ScrollableContainer(id="wiki-menu-container"):
            yield Label("📖  Python Wiki для QA-автотестера", id="wiki-menu-title")
            yield Label(
                "Выбери статью нажав на кнопку. Клавиша [Esc] — назад в меню.",
                id="wiki-menu-subtitle",
            )
            for sec_id, section_title, icon, articles in WIKI_STRUCTURE:
                yield Label(f"{icon}  {section_title}", classes="wiki-section-header")
                with Static(classes="wiki-section-list"):
                    for article_id, _filepath, title, _topic in articles:
                        yield Button(
                            f"  {title}",
                            id=f"wiki-article-{article_id}",
                            classes="wiki-article-btn",
                            variant="default",
                        )
            yield Static(id="wiki-menu-spacer")

    def on_button_pressed(self, event: Button.Pressed) -> None:
        btn_id = event.button.id or ""
        if btn_id.startswith("wiki-article-"):
            article_id = btn_id.removeprefix("wiki-article-")
            for aid, filepath, title, section_title, topic in ALL_ARTICLES:
                if aid == article_id:
                    self.app.push_screen(WikiArticleScreen(filepath, title, section_title, topic))
                    return

    def action_back(self) -> None:
        self.app.pop_screen()

    def action_scroll_down(self) -> None:
        self.query_one("#wiki-menu-container", ScrollableContainer).scroll_down()

    def action_scroll_up(self) -> None:
        self.query_one("#wiki-menu-container", ScrollableContainer).scroll_up()


class WikiArticleScreen(Screen):
    """Экран чтения статьи ВИКИ."""

    BINDINGS = [
        ("escape", "back", "← Назад"),
        ("j", "scroll_down", "↓ Вниз"),
        ("k", "scroll_up", "↑ Вверх"),
        ("n", "next_article", "→ След статья"),
        ("p", "prev_article", "← Пред статья"),
        ("m", "wiki_menu", "📖 Меню"),
    ]

    def __init__(self, filepath: str, title: str, section: str, topic: str) -> None:
        super().__init__()
        self._filepath = filepath
        self._title = title
        self._section = section
        self._topic = topic
        self._article_index = self._find_index()

    def _find_index(self) -> int:
        for i, (_, fp, _, _, _) in enumerate(ALL_ARTICLES):
            if fp == self._filepath:
                return i
        return 0

    def _load_content(self) -> str:
        return load_wiki_article(self._filepath)

    def compose(self) -> ComposeResult:
        yield Header(show_clock=True)
        yield Footer()
        with Static(id="wiki-article-layout"):
            # Навигационная строка сверху
            with Static(id="wiki-article-nav"):
                yield Label(
                    f"📖 Wiki  ›  {self._section}  ›  {self._title}",
                    id="wiki-breadcrumb",
                )
                idx = self._article_index
                total = len(ALL_ARTICLES)
                yield Label(
                    f"[{idx + 1}/{total}]  [P] Пред  [N] След  [M] Меню  [Esc] Назад",
                    id="wiki-nav-hint",
                )
            # Основное содержимое
            with ScrollableContainer(id="wiki-article-scroll"):
                yield Markdown(self._load_content(), id="wiki-article-content")
                with Static(id="wiki-practice-controls"):
                    yield Label("Готов проверить знания по этой теме?", classes="card-title")
                    yield Button("📚 Тренировать теорию", id="btn-practice-theory", variant="primary")
                    yield Button("💻 Решать задачи", id="btn-practice-coding", variant="warning")
                    yield Button("✅ Пройти квиз", id="btn-practice-quiz", variant="success")

    def on_button_pressed(self, event: Button.Pressed) -> None:
        btn_id = event.button.id
        if btn_id == "btn-practice-theory":
            from trainer.screens.flashcards import FlashcardScreen
            self.app.push_screen(FlashcardScreen(topic_filter=[self._topic]))
        elif btn_id == "btn-practice-coding":
            from trainer.screens.coding import CodingScreen
            self.app.push_screen(CodingScreen(topic_filter=[self._topic]))
        elif btn_id == "btn-practice-quiz":
            from trainer.screens.quiz import QuizScreen
            self.app.push_screen(QuizScreen(topic_filter=[self._topic]))

    def action_back(self) -> None:
        self.app.pop_screen()

    def action_wiki_menu(self) -> None:
        self.app.pop_screen()

    def action_scroll_down(self) -> None:
        self.query_one("#wiki-article-scroll", ScrollableContainer).scroll_down(animate=False)

    def action_scroll_up(self) -> None:
        self.query_one("#wiki-article-scroll", ScrollableContainer).scroll_up(animate=False)

    def action_next_article(self) -> None:
        next_idx = (self._article_index + 1) % len(ALL_ARTICLES)
        aid, fp, title, section, topic = ALL_ARTICLES[next_idx]
        self.app.switch_screen(WikiArticleScreen(fp, title, section, topic))

    def action_prev_article(self) -> None:
        prev_idx = (self._article_index - 1) % len(ALL_ARTICLES)
        aid, fp, title, section, topic = ALL_ARTICLES[prev_idx]
        self.app.switch_screen(WikiArticleScreen(fp, title, section, topic))
