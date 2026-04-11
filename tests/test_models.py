"""Tests for trainer.models module."""
from __future__ import annotations

import pytest

from trainer.models import QuestionProgress, TheoryCard, QuizQuestion, CodingTask


class TestQuestionProgress:
    def test_initial_state(self):
        p = QuestionProgress()
        assert p.seen == 0
        assert p.correct == 0
        assert p.last_seen is None

    def test_accuracy_zero_when_no_attempts(self):
        p = QuestionProgress()
        assert p.accuracy == 0.0

    def test_mark_seen_correct_increments_both(self):
        p = QuestionProgress()
        p.mark_seen(is_correct=True)
        assert p.seen == 1
        assert p.correct == 1

    def test_mark_seen_incorrect_increments_only_seen(self):
        p = QuestionProgress()
        p.mark_seen(is_correct=False)
        assert p.seen == 1
        assert p.correct == 0

    def test_mark_seen_sets_last_seen(self):
        p = QuestionProgress()
        p.mark_seen(is_correct=True)
        assert p.last_seen is not None
        assert "T" in p.last_seen

    def test_accuracy_100_when_all_correct(self):
        p = QuestionProgress()
        p.mark_seen(True)
        p.mark_seen(True)
        assert p.accuracy == 100.0

    def test_accuracy_50_when_half_correct(self):
        p = QuestionProgress()
        p.mark_seen(True)
        p.mark_seen(False)
        assert p.accuracy == 50.0

    def test_accuracy_rounded_to_one_decimal(self):
        p = QuestionProgress()
        for _ in range(2):
            p.mark_seen(True)
        p.mark_seen(False)
        assert p.accuracy == 66.7

    @pytest.mark.parametrize("is_correct", [True, False])
    def test_multiple_marks_accumulate(self, is_correct: bool):
        p = QuestionProgress()
        for _ in range(5):
            p.mark_seen(is_correct)
        assert p.seen == 5


class TestTheoryCard:
    def test_defaults_applied(self):
        card = TheoryCard(id="t1", topic="list", question="Q?", answer="A.")
        assert card.difficulty == "medium"
        assert card.priority == 2
        assert card.qa_context == ""

    def test_custom_values_stored(self):
        card = TheoryCard(
            id="t2", topic="dict", question="Q?", answer="A.",
            difficulty="hard", priority=1, qa_context="ctx"
        )
        assert card.difficulty == "hard"
        assert card.priority == 1
        assert card.qa_context == "ctx"


class TestQuizQuestion:
    def test_stores_options_and_correct_index(self):
        q = QuizQuestion(
            id="q1", topic="list",
            question="What?", options=["A", "B", "C"], correct=1
        )
        assert q.options == ["A", "B", "C"]
        assert q.correct == 1


class TestCodingTask:
    def test_hints_default_empty(self):
        task = CodingTask(
            id="c1", topic="list",
            description="Do it", starter_code="pass", solution="return []"
        )
        assert task.hints == []

    def test_hints_stored_correctly(self):
        task = CodingTask(
            id="c2", topic="dict",
            description="Do it", starter_code="pass", solution="return {}",
            hints=["hint1", "hint2"]
        )
        assert task.hints == ["hint1", "hint2"]
