from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, Literal, Protocol, TypeVar

from trainer.models import QuestionProgress

ModeName = Literal["theory", "quiz", "coding"]
T = TypeVar("T")


class HasIdAndTopic(Protocol):
    id: str
    topic: str


@dataclass(frozen=True)
class SectionMetrics:
    total_items: int
    seen_items: int
    total_attempts: int
    correct_attempts: int
    accuracy: float


@dataclass(frozen=True)
class TopicMetrics:
    topic: str
    total_items: int
    attempts: int
    correct_attempts: int
    accuracy: float


@dataclass(frozen=True)
class SkillMetrics:
    skill: str
    attempts: int
    correct_attempts: int
    score: float
    level: str
    topics: list[str]


def filter_by_topics(items: Iterable[T], topics: list[str] | None) -> list[T]:
    if not topics:
        return list(items)
    return [item for item in items if getattr(item, "topic", None) in topics]


def filtered_or_all(items: Iterable[T], topics: list[str] | None) -> list[T]:
    all_items = list(items)
    filtered = filter_by_topics(all_items, topics)
    return filtered if filtered else all_items


def compute_section_metrics(
    items: Iterable[HasIdAndTopic],
    progress: dict[str, QuestionProgress],
) -> SectionMetrics:
    data = list(items)
    total_items = len(data)
    seen_items = 0
    total_attempts = 0
    correct_attempts = 0
    for item in data:
        p = progress.get(item.id)
        if p is not None:
            if p.seen > 0:
                seen_items += 1
            total_attempts += p.seen
            correct_attempts += p.correct
    accuracy = round(correct_attempts / total_attempts * 100, 1) if total_attempts else 0.0
    return SectionMetrics(
        total_items=total_items,
        seen_items=seen_items,
        total_attempts=total_attempts,
        correct_attempts=correct_attempts,
        accuracy=accuracy,
    )


def compute_topic_metrics(
    questions: dict[str, list[HasIdAndTopic]],
    progress: dict[str, QuestionProgress],
) -> list[TopicMetrics]:
    by_topic: dict[str, list[HasIdAndTopic]] = {}
    for items in questions.values():
        for item in items:
            by_topic.setdefault(item.topic, []).append(item)

    result: list[TopicMetrics] = []
    for topic, items in by_topic.items():
        attempts = sum(progress.get(item.id, QuestionProgress()).seen for item in items)
        correct_attempts = sum(progress.get(item.id, QuestionProgress()).correct for item in items)
        accuracy = round(correct_attempts / attempts * 100, 1) if attempts else 0.0
        result.append(
            TopicMetrics(
                topic=topic,
                total_items=len(items),
                attempts=attempts,
                correct_attempts=correct_attempts,
                accuracy=accuracy,
            )
        )
    return sorted(result, key=lambda metric: metric.accuracy)


def compute_skill_metrics(
    questions: dict[str, list[HasIdAndTopic]],
    progress: dict[str, QuestionProgress],
    skill_topics: dict[str, list[str]],
) -> list[SkillMetrics]:
    topic_scores: dict[str, tuple[int, int]] = {}
    for mode_items in questions.values():
        for item in mode_items:
            p = progress.get(item.id)
            if not p:
                continue
            attempts, correct = topic_scores.get(item.topic, (0, 0))
            topic_scores[item.topic] = (attempts + p.seen, correct + p.correct)

    result: list[SkillMetrics] = []
    for skill, topics in skill_topics.items():
        attempts = sum(topic_scores.get(topic, (0, 0))[0] for topic in topics)
        correct = sum(topic_scores.get(topic, (0, 0))[1] for topic in topics)
        score = round(correct / attempts * 100, 1) if attempts else 0.0
        level = "strong" if score >= 80 else "growing" if score >= 50 else "weak"
        result.append(
            SkillMetrics(
                skill=skill,
                attempts=attempts,
                correct_attempts=correct,
                score=score,
                level=level,
                topics=topics,
            )
        )
    return result
