from __future__ import annotations

from textual.app import ComposeResult
from textual.screen import Screen
from textual.widgets import Button, DataTable, Footer, Header, Label, Static

from trainer.domain import compute_section_metrics, compute_topic_metrics


class StatsScreen(Screen):
    """Progress statistics screen — shows per-topic and per-mode stats."""

    BINDINGS = [
        ("r", "reset_progress", "Сбросить прогресс"),
        ("escape", "back", "Назад"),
    ]

    def compose(self) -> ComposeResult:
        yield Header(show_clock=True)
        yield Footer()
        with Static(id="flashcard-screen"):
            with Static(id="stats-container"):
                yield Label("Статистика прогресса", classes="card-title")
                yield Label("", id="stats-summary")
                yield DataTable(id="stats-table")
                with Static(id="flashcard-controls"):
                    yield Button("🗑  Сбросить прогресс [R]", id="btn-reset", variant="error")
                    yield Button("← Назад", id="btn-back", variant="default")

    def on_mount(self) -> None:
        self._build_table()

    def _build_table(self) -> None:
        progress = self.app.progress
        questions = self.app.questions

        table = self.query_one("#stats-table", DataTable)
        table.clear(columns=True)
        table.add_columns("Раздел", "Всего", "Просмотрено", "Правильно", "Точность %")

        sections = {
            "📚 Теория": questions.get("theory", []),
            "✅ Квиз": questions.get("quiz", []),
            "💻 Кодинг": questions.get("coding", []),
        }

        total_all = 0
        seen_all = 0

        for section_name, items in sections.items():
            section = compute_section_metrics(items, progress)

            table.add_row(
                section_name,
                str(section.total_items),
                str(section.seen_items),
                str(section.correct_attempts),
                f"{section.accuracy}%",
            )

            total_all += section.total_items
            seen_all += section.seen_items

        table.add_row("─" * 12, "─" * 6, "─" * 12, "─" * 10, "─" * 10)

        total_attempts_all = sum(p.seen for p in progress.values())
        correct_attempts_all = sum(p.correct for p in progress.values())
        overall_accuracy = (
            round(correct_attempts_all / total_attempts_all * 100, 1)
            if total_attempts_all > 0
            else 0.0
        )
        table.add_row(
            "ИТОГО",
            str(total_all),
            str(seen_all),
            str(correct_attempts_all),
            f"{overall_accuracy}%",
        )

        weakest = [m for m in compute_topic_metrics(questions, progress) if m.attempts > 0][:3]
        weak_str = " | ".join(
            f"{m.topic} ({m.correct_attempts}/{m.attempts})" for m in weakest
        )
        summary = f"Всего карточек: {total_all} | Активных сессий: {total_attempts_all}"
        if weak_str:
            summary += f"\nСлабые темы: {weak_str}"
        self.query_one("#stats-summary", Label).update(summary)

    def action_reset_progress(self) -> None:
        self.app.progress.clear()
        from trainer.storage import save_progress
        save_progress(self.app.progress)
        self._build_table()

    def action_back(self) -> None:
        self.app.pop_screen()

    def on_button_pressed(self, event: Button.Pressed) -> None:
        if event.button.id == "btn-reset":
            self.action_reset_progress()
        elif event.button.id == "btn-back":
            self.action_back()
