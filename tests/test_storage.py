"""Tests for trainer.storage module."""
from __future__ import annotations

import json
import pytest
from pathlib import Path
from unittest.mock import patch

from trainer.models import QuestionProgress
from trainer.storage import (
    get_or_create_progress,
    load_progress,
    load_questions,
    save_progress,
)


class TestLoadProgress:
    def test_returns_empty_dict_when_file_missing(self, tmp_path: Path):
        missing = tmp_path / "progress.json"
        with patch("trainer.storage.PROGRESS_FILE", missing):
            result = load_progress()
        assert result == {}

    def test_loads_valid_progress(self, tmp_path: Path):
        progress_file = tmp_path / "progress.json"
        progress_file.write_text(
            json.dumps({"q1": {"seen": 3, "correct": 2, "last_seen": "2026-01-01T10:00:00"}}),
            encoding="utf-8",
        )
        with patch("trainer.storage.PROGRESS_FILE", progress_file):
            result = load_progress()
        assert "q1" in result
        assert result["q1"].seen == 3
        assert result["q1"].correct == 2

    def test_returns_empty_on_corrupted_json(self, tmp_path: Path):
        progress_file = tmp_path / "progress.json"
        progress_file.write_text("{invalid json", encoding="utf-8")
        with patch("trainer.storage.PROGRESS_FILE", progress_file):
            result = load_progress()
        assert result == {}

    def test_skips_malformed_entries(self, tmp_path: Path):
        progress_file = tmp_path / "progress.json"
        progress_file.write_text(
            json.dumps({
                "q1": {"seen": 1, "correct": 0, "last_seen": None},
                "q2": {"bad_field": 999},
            }),
            encoding="utf-8",
        )
        with patch("trainer.storage.PROGRESS_FILE", progress_file):
            result = load_progress()
        assert "q1" in result
        assert "q2" not in result


class TestSaveProgress:
    def test_writes_file_correctly(self, tmp_path: Path):
        progress_file = tmp_path / "progress.json"
        with patch("trainer.storage.PROGRESS_FILE", progress_file), \
             patch("trainer.storage.DATA_DIR", tmp_path):
            p = QuestionProgress(seen=2, correct=1, last_seen="2026-01-01T10:00:00")
            save_progress({"q1": p})

        content = json.loads(progress_file.read_text(encoding="utf-8"))
        assert content["q1"]["seen"] == 2
        assert content["q1"]["correct"] == 1

    def test_saves_empty_progress(self, tmp_path: Path):
        progress_file = tmp_path / "progress.json"
        with patch("trainer.storage.PROGRESS_FILE", progress_file), \
             patch("trainer.storage.DATA_DIR", tmp_path):
            save_progress({})
        assert json.loads(progress_file.read_text()) == {}

    def test_atomic_write_replaces_existing_file(self, tmp_path: Path):
        progress_file = tmp_path / "progress.json"
        progress_file.write_text('{"old": "data"}', encoding="utf-8")
        with patch("trainer.storage.PROGRESS_FILE", progress_file), \
             patch("trainer.storage.DATA_DIR", tmp_path):
            p = QuestionProgress(seen=5, correct=5)
            save_progress({"new_q": p})
        content = json.loads(progress_file.read_text())
        assert "new_q" in content
        assert "old" not in content


class TestLoadQuestions:
    def test_raises_on_missing_file(self, tmp_path: Path):
        missing = tmp_path / "questions.json"
        with patch("trainer.storage.QUESTIONS_FILE", missing):
            with pytest.raises(FileNotFoundError, match="questions.json"):
                load_questions()

    def test_raises_on_invalid_json(self, tmp_path: Path):
        questions_file = tmp_path / "questions.json"
        questions_file.write_text("{bad json}", encoding="utf-8")
        with patch("trainer.storage.QUESTIONS_FILE", questions_file):
            with pytest.raises(ValueError, match="невалидный JSON"):
                load_questions()

    def test_loads_minimal_valid_structure(self, tmp_path: Path):
        questions_file = tmp_path / "questions.json"
        questions_file.write_text(
            json.dumps({"theory": [], "quiz": [], "coding": []}),
            encoding="utf-8",
        )
        with patch("trainer.storage.QUESTIONS_FILE", questions_file):
            result = load_questions()
        assert result == {"theory": [], "coding": [], "quiz": []}

    def test_loads_theory_card(self, tmp_path: Path):
        questions_file = tmp_path / "questions.json"
        questions_file.write_text(
            json.dumps({
                "theory": [{"id": "t1", "topic": "list", "question": "Q?", "answer": "A."}],
                "quiz": [],
                "coding": [],
            }),
            encoding="utf-8",
        )
        with patch("trainer.storage.QUESTIONS_FILE", questions_file):
            result = load_questions()
        assert len(result["theory"]) == 1
        assert result["theory"][0].id == "t1"


class TestGetOrCreateProgress:
    def test_creates_new_entry_when_missing(self):
        progress: dict[str, QuestionProgress] = {}
        item = get_or_create_progress(progress, "q1")
        assert "q1" in progress
        assert item.seen == 0

    def test_returns_existing_entry(self):
        existing = QuestionProgress(seen=3, correct=2)
        progress = {"q1": existing}
        item = get_or_create_progress(progress, "q1")
        assert item is existing

    def test_does_not_overwrite_existing(self):
        p = QuestionProgress(seen=5, correct=5)
        progress = {"q1": p}
        get_or_create_progress(progress, "q1")
        assert progress["q1"].seen == 5
