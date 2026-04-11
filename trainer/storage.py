from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path
from typing import Any

from trainer.models import (
    CodingTask,
    QuestionProgress,
    QuizQuestion,
    TheoryCard,
)

DATA_DIR = Path(__file__).parent.parent / "data"
QUESTIONS_FILE = DATA_DIR / "questions.json"
PROGRESS_FILE = DATA_DIR / "progress.json"


def load_questions() -> dict[str, list[Any]]:
    if not QUESTIONS_FILE.exists():
        raise FileNotFoundError(
            f"Файл с вопросами не найден: {QUESTIONS_FILE}\n"
            "Убедитесь, что файл data/questions.json присутствует в репозитории."
        )
    try:
        with QUESTIONS_FILE.open(encoding="utf-8") as f:
            raw = json.load(f)
    except json.JSONDecodeError as exc:
        raise ValueError(f"Файл {QUESTIONS_FILE} содержит невалидный JSON: {exc}") from exc

    try:
        theory = [TheoryCard(**item) for item in raw.get("theory", [])]
        coding = [CodingTask(**item) for item in raw.get("coding", [])]
        quiz = [QuizQuestion(**item) for item in raw.get("quiz", [])]
    except TypeError as exc:
        raise ValueError(f"Некорректная структура данных в {QUESTIONS_FILE}: {exc}") from exc

    return {"theory": theory, "coding": coding, "quiz": quiz}


def load_progress() -> dict[str, QuestionProgress]:
    if not PROGRESS_FILE.exists():
        return {}
    try:
        with PROGRESS_FILE.open(encoding="utf-8") as f:
            raw = json.load(f)
    except json.JSONDecodeError:
        return {}

    result: dict[str, QuestionProgress] = {}
    for qid, data in raw.items():
        try:
            result[qid] = QuestionProgress(**data)
        except TypeError:
            continue
    return result


def save_progress(progress: dict[str, QuestionProgress]) -> None:
    DATA_DIR.mkdir(exist_ok=True)
    data = {
        qid: {
            "seen": p.seen,
            "correct": p.correct,
            "last_seen": p.last_seen,
        }
        for qid, p in progress.items()
    }
    serialized = json.dumps(data, ensure_ascii=False, indent=2)

    fd, tmp_path = tempfile.mkstemp(dir=DATA_DIR, prefix=".progress_", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as tmp_file:
            tmp_file.write(serialized)
        os.replace(tmp_path, PROGRESS_FILE)
    except Exception:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass
        raise


def get_or_create_progress(
    progress: dict[str, QuestionProgress], qid: str
) -> QuestionProgress:
    if qid not in progress:
        progress[qid] = QuestionProgress()
    return progress[qid]
