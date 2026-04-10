from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from trainer.domain import compute_section_metrics, compute_topic_metrics, filtered_or_all
from trainer.models import CodingTask, QuestionProgress, QuizQuestion, TheoryCard
from trainer.storage import (
    get_or_create_progress,
    load_progress,
    load_questions,
    save_progress,
)

ModeName = Literal["theory", "quiz", "coding"]


@dataclass
class CourseSnapshot:
    theory_count: int
    quiz_count: int
    coding_count: int
    total_attempts: int
    overall_accuracy: float
    weakest_topics: list[str]


class CourseService:
    """Reusable domain service for both TUI and web API."""

    def __init__(self) -> None:
        self.questions: dict[str, list[TheoryCard | QuizQuestion | CodingTask]] = load_questions()
        self.progress: dict[str, QuestionProgress] = load_progress()

    def reload(self) -> None:
        self.questions = load_questions()
        self.progress = load_progress()

    def list_mode_items(
        self,
        mode: ModeName,
        topics: list[str] | None = None,
    ) -> list[TheoryCard | QuizQuestion | CodingTask]:
        return filtered_or_all(self.questions.get(mode, []), topics)

    def get_coding_task(self, task_id: str) -> CodingTask | None:
        for task in self.questions.get("coding", []):
            if isinstance(task, CodingTask) and task.id == task_id:
                return task
        return None

    def mark_progress(self, qid: str, is_correct: bool) -> QuestionProgress:
        item = get_or_create_progress(self.progress, qid)
        item.mark_seen(is_correct)
        save_progress(self.progress)
        return item

    def reset_progress(self) -> None:
        self.progress = {}
        save_progress(self.progress)

    def snapshot(self) -> CourseSnapshot:
        theory = compute_section_metrics(self.questions.get("theory", []), self.progress)
        quiz = compute_section_metrics(self.questions.get("quiz", []), self.progress)
        coding = compute_section_metrics(self.questions.get("coding", []), self.progress)
        total_attempts = sum(p.seen for p in self.progress.values())
        total_correct = sum(p.correct for p in self.progress.values())
        overall_accuracy = round(total_correct / total_attempts * 100, 1) if total_attempts else 0.0
        weakest_topics = [
            topic.topic
            for topic in compute_topic_metrics(self.questions, self.progress)
            if topic.attempts > 0
        ][:5]
        return CourseSnapshot(
            theory_count=theory.total_items,
            quiz_count=quiz.total_items,
            coding_count=coding.total_items,
            total_attempts=total_attempts,
            overall_accuracy=overall_accuracy,
            weakest_topics=weakest_topics,
        )
