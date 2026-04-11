"""Tests for trainer.domain module."""
from __future__ import annotations

import pytest

from trainer.domain import (
    compute_section_metrics,
    compute_skill_metrics,
    compute_topic_metrics,
    filter_by_topics,
    filtered_or_all,
)
from trainer.models import QuestionProgress, TheoryCard


def make_card(id: str, topic: str) -> TheoryCard:
    return TheoryCard(id=id, topic=topic, question="Q?", answer="A.")


def make_progress(seen: int, correct: int) -> QuestionProgress:
    p = QuestionProgress()
    for i in range(seen):
        p.mark_seen(is_correct=(i < correct))
    return p


class TestFilterByTopics:
    def test_no_filter_returns_all(self):
        items = [make_card("1", "list"), make_card("2", "dict")]
        assert filter_by_topics(items, None) == items

    def test_empty_filter_returns_all(self):
        items = [make_card("1", "list"), make_card("2", "dict")]
        assert filter_by_topics(items, []) == items

    def test_filters_by_single_topic(self):
        items = [make_card("1", "list"), make_card("2", "dict"), make_card("3", "list")]
        result = filter_by_topics(items, ["list"])
        assert len(result) == 2
        assert all(c.topic == "list" for c in result)

    def test_filters_by_multiple_topics(self):
        items = [make_card("1", "list"), make_card("2", "dict"), make_card("3", "set")]
        result = filter_by_topics(items, ["list", "dict"])
        assert len(result) == 2

    def test_unknown_topic_returns_empty(self):
        items = [make_card("1", "list")]
        assert filter_by_topics(items, ["unknown"]) == []


class TestFilteredOrAll:
    def test_returns_filtered_when_matches_exist(self):
        items = [make_card("1", "list"), make_card("2", "dict")]
        result = filtered_or_all(items, ["list"])
        assert len(result) == 1

    def test_returns_all_when_filter_matches_nothing(self):
        items = [make_card("1", "list"), make_card("2", "dict")]
        result = filtered_or_all(items, ["unknown"])
        assert result == items

    def test_returns_all_when_no_filter(self):
        items = [make_card("1", "list"), make_card("2", "dict")]
        assert filtered_or_all(items, None) == items


class TestComputeSectionMetrics:
    def test_empty_items(self):
        m = compute_section_metrics([], {})
        assert m.total_items == 0
        assert m.seen_items == 0
        assert m.accuracy == 0.0

    def test_no_progress(self):
        items = [make_card("1", "list"), make_card("2", "dict")]
        m = compute_section_metrics(items, {})
        assert m.total_items == 2
        assert m.seen_items == 0
        assert m.total_attempts == 0
        assert m.accuracy == 0.0

    def test_all_seen_and_correct(self):
        items = [make_card("1", "list"), make_card("2", "dict")]
        progress = {
            "1": make_progress(seen=3, correct=3),
            "2": make_progress(seen=2, correct=2),
        }
        m = compute_section_metrics(items, progress)
        assert m.seen_items == 2
        assert m.total_attempts == 5
        assert m.correct_attempts == 5
        assert m.accuracy == 100.0

    def test_partial_progress(self):
        items = [make_card("1", "list"), make_card("2", "dict")]
        progress = {"1": make_progress(seen=2, correct=1)}
        m = compute_section_metrics(items, progress)
        assert m.seen_items == 1
        assert m.accuracy == 50.0

    def test_accuracy_calculated_correctly(self):
        items = [make_card("1", "list")]
        progress = {"1": make_progress(seen=4, correct=1)}
        m = compute_section_metrics(items, progress)
        assert m.accuracy == 25.0


class TestComputeTopicMetrics:
    def test_groups_by_topic(self):
        questions = {
            "theory": [make_card("1", "list"), make_card("2", "list"), make_card("3", "dict")]
        }
        progress = {
            "1": make_progress(2, 2),
            "2": make_progress(2, 1),
        }
        result = compute_topic_metrics(questions, progress)
        topics = {m.topic: m for m in result}
        assert "list" in topics
        assert topics["list"].total_items == 2
        assert topics["list"].attempts == 4
        assert topics["list"].correct_attempts == 3

    def test_sorted_by_accuracy_ascending(self):
        questions = {
            "theory": [make_card("1", "list"), make_card("2", "dict")]
        }
        progress = {
            "1": make_progress(2, 0),
            "2": make_progress(2, 2),
        }
        result = compute_topic_metrics(questions, progress)
        accuracies = [m.accuracy for m in result]
        assert accuracies == sorted(accuracies)

    def test_empty_questions(self):
        assert compute_topic_metrics({}, {}) == []


class TestComputeSkillMetrics:
    def test_returns_skill_with_level_weak(self):
        questions = {"theory": [make_card("1", "list")]}
        progress = {"1": make_progress(10, 3)}
        skill_topics = {"collections": ["list"]}
        result = compute_skill_metrics(questions, progress, skill_topics)
        assert len(result) == 1
        assert result[0].skill == "collections"
        assert result[0].level == "weak"

    def test_level_growing_when_50_to_79_percent(self):
        questions = {"theory": [make_card("1", "list")]}
        progress = {"1": make_progress(10, 6)}
        skill_topics = {"collections": ["list"]}
        result = compute_skill_metrics(questions, progress, skill_topics)
        assert result[0].level == "growing"

    def test_level_strong_when_80_percent_or_more(self):
        questions = {"theory": [make_card("1", "list")]}
        progress = {"1": make_progress(10, 9)}
        skill_topics = {"collections": ["list"]}
        result = compute_skill_metrics(questions, progress, skill_topics)
        assert result[0].level == "strong"

    def test_zero_attempts_gives_zero_score(self):
        questions = {"theory": [make_card("1", "list")]}
        skill_topics = {"collections": ["list"]}
        result = compute_skill_metrics(questions, {}, skill_topics)
        assert result[0].score == 0.0

    def test_empty_skill_topics(self):
        questions = {"theory": [make_card("1", "list")]}
        assert compute_skill_metrics(questions, {}, {}) == []
