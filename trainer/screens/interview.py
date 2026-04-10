from __future__ import annotations

import random

from textual.app import ComposeResult
from textual.screen import Screen
from textual.widgets import Button, Footer, Header, Label, Markdown, Static

from trainer.domain import compute_skill_metrics, filtered_or_all
from trainer.topics import SKILL_MATRIX_TOPICS


class InterviewModeScreen(Screen):
    """Mock interview mode with timer guidance and skill matrix snapshot."""

    BINDINGS = [
        ("g", "generate", "Новая сессия"),
        ("escape", "back", "Назад"),
    ]

    def __init__(self, topics: list[str] | None = None) -> None:
        super().__init__()
        self._topics = topics

    def compose(self) -> ComposeResult:
        yield Header(show_clock=True)
        yield Footer()
        with Static(id="flashcard-screen"):
            with Static(id="flashcard-container"):
                yield Label("🎤 Mock Interview Mode (45 минут)", classes="card-title")
                yield Markdown("", id="interview-plan")
                yield Label("Skill Matrix:", classes="card-title")
                yield Markdown("", id="skill-matrix")
                with Static(id="flashcard-controls"):
                    yield Button("🔁 Новая сессия [G]", id="btn-generate", variant="primary")
                    yield Button("← Назад", id="btn-back", variant="default")

    def on_mount(self) -> None:
        self._render_session()

    def _render_session(self) -> None:
        coding = filtered_or_all(self.app.questions["coding"], self._topics)
        quiz = filtered_or_all(self.app.questions["quiz"], self._topics)
        random.shuffle(coding)
        random.shuffle(quiz)

        coding_items = coding[:3]
        quiz_items = quiz[:5]
        plan_lines = [
            "1) 5 мин — уточнение требований и edge-кейсов.",
            "2) 25 мин — 3 coding задачи (по 8-9 минут).",
            "3) 10 мин — quiz и разбор ошибок.",
            "4) 5 мин — complexity review + ретроспектива.",
            "",
            "Coding set:",
        ]
        for item in coding_items:
            plan_lines.append(f"- `{item.id}` [{item.topic}] {item.description}")
        plan_lines.append("")
        plan_lines.append("Quiz warmup:")
        for item in quiz_items:
            plan_lines.append(f"- `{item.id}` [{item.topic}] {item.question}")

        skill_items = compute_skill_metrics(
            self.app.questions,
            self.app.progress,
            SKILL_MATRIX_TOPICS,
        )
        skill_lines = [
            f"- **{item.skill}**: {item.score}% ({item.level}), attempts={item.attempts}"
            for item in skill_items
        ]
        self.query_one("#interview-plan", Markdown).update("\n".join(plan_lines))
        self.query_one("#skill-matrix", Markdown).update("\n".join(skill_lines))

    def action_generate(self) -> None:
        self._render_session()

    def action_back(self) -> None:
        self.app.pop_screen()

    def on_button_pressed(self, event: Button.Pressed) -> None:
        if event.button.id == "btn-generate":
            self.action_generate()
        elif event.button.id == "btn-back":
            self.action_back()
