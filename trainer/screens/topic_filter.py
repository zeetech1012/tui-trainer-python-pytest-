from __future__ import annotations

from textual.app import ComposeResult
from textual.screen import Screen
from textual.widgets import Button, Checkbox, Footer, Header, Label, Static

from trainer.topics import TOPIC_LABELS


class TopicFilterScreen(Screen):
    """Topic selection screen — filter questions by topic."""

    BINDINGS = [
        ("a", "select_all", "Все темы"),
        ("c", "clear_all", "Очистить"),
        ("enter", "confirm", "Подтвердить"),
        ("escape", "back", "Назад"),
    ]

    def __init__(self, mode: str, callback) -> None:
        super().__init__()
        self._mode = mode
        self._callback = callback

    def compose(self) -> ComposeResult:
        yield Header(show_clock=True)
        yield Footer()
        with Static(id="flashcard-screen"):
            with Static(id="flashcard-container"):
                yield Label(f"Выбери темы для режима: {self._mode.upper()}", classes="card-title")
                yield Label("(пробел — переключить, A — все, C — очистить, Enter — начать)", id="flashcard-meta")
                with Static(id="question-box", classes="card"):
                    for topic_id, topic_label in TOPIC_LABELS.items():
                        yield Checkbox(topic_label, value=True, id=f"topic-{topic_id}")
                with Static(id="flashcard-controls"):
                    yield Button("▶  Начать [Enter]", id="btn-confirm", variant="primary", classes="fc-btn")
                    yield Button("Все темы [A]", id="btn-all", variant="default", classes="fc-btn")
                    yield Button("← Назад", id="btn-back", variant="default", classes="fc-btn")

    def _get_selected_topics(self) -> list[str]:
        selected = []
        for topic_id in TOPIC_LABELS:
            cb = self.query_one(f"#topic-{topic_id}", Checkbox)
            if cb.value:
                selected.append(topic_id)
        return selected

    def action_select_all(self) -> None:
        for topic_id in TOPIC_LABELS:
            self.query_one(f"#topic-{topic_id}", Checkbox).value = True

    def action_clear_all(self) -> None:
        for topic_id in TOPIC_LABELS:
            self.query_one(f"#topic-{topic_id}", Checkbox).value = False

    def action_confirm(self) -> None:
        selected = self._get_selected_topics()
        if not selected:
            selected = list(TOPIC_LABELS.keys())
        self.app.pop_screen()
        self._callback(selected)

    def action_back(self) -> None:
        self.app.pop_screen()

    def on_button_pressed(self, event: Button.Pressed) -> None:
        if event.button.id == "btn-confirm":
            self.action_confirm()
        elif event.button.id == "btn-all":
            self.action_select_all()
        elif event.button.id == "btn-back":
            self.action_back()
