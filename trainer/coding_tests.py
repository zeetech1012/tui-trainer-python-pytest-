from __future__ import annotations

import json
import re
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

DATA_DIR = Path(__file__).parent.parent / "data"
CODING_TESTS_FILE = DATA_DIR / "coding_tests.json"
FAILED_TEST_RE = re.compile(r"FAILED\s+[\w./:-]+\[(?P<name>[^\]]+)\]")
SUMMARY_RE = re.compile(r"(?P<passed>\d+)\s+passed|(?P<failed>\d+)\s+failed")


@dataclass(frozen=True)
class CodingTestCase:
    name: str
    args: list[Any]
    expected: Any
    kwargs: dict[str, Any]


@dataclass(frozen=True)
class CodingTaskTestSuite:
    task_id: str
    entrypoint: str
    timeout_sec: int
    tests: list[CodingTestCase]


@dataclass(frozen=True)
class CodingRunResult:
    status: str
    passed: int
    failed: int
    total: int
    failed_tests: list[str]
    output: str
    duration_ms: int
    message: str


def load_coding_test_suites() -> dict[str, CodingTaskTestSuite]:
    if not CODING_TESTS_FILE.exists():
        return {}
    with CODING_TESTS_FILE.open(encoding="utf-8") as file:
        raw = json.load(file)

    suites: dict[str, CodingTaskTestSuite] = {}
    for task_id, suite_data in raw.items():
        tests = [
            CodingTestCase(
                name=item["name"],
                args=item.get("args", []),
                expected=item.get("expected"),
                kwargs=item.get("kwargs", {}),
            )
            for item in suite_data.get("tests", [])
        ]
        suites[task_id] = CodingTaskTestSuite(
            task_id=task_id,
            entrypoint=suite_data["entrypoint"],
            timeout_sec=int(suite_data.get("timeout_sec", 3)),
            tests=tests,
        )
    return suites


def get_test_suite(task_id: str) -> CodingTaskTestSuite | None:
    return load_coding_test_suites().get(task_id)


def run_coding_tests(task_id: str, user_code: str) -> CodingRunResult:
    started_at = time.perf_counter()
    suite = get_test_suite(task_id)
    if not suite:
        return CodingRunResult(
            status="not_configured",
            passed=0,
            failed=0,
            total=0,
            failed_tests=[],
            output="",
            duration_ms=0,
            message="Для этой задачи пока не настроены автотесты.",
        )

    with tempfile.TemporaryDirectory(prefix=f"trainer_{task_id}_") as tmp:
        tmp_path = Path(tmp)
        solution_file = tmp_path / "solution.py"
        test_file = tmp_path / "test_solution.py"

        solution_file.write_text(user_code, encoding="utf-8")
        test_file.write_text(_build_pytest_content(suite), encoding="utf-8")

        try:
            completed = subprocess.run(
                [
                    sys.executable,
                    "-m",
                    "pytest",
                    "-q",
                    str(test_file),
                    "--disable-warnings",
                    "--maxfail=10",
                    "--color=no",
                ],
                cwd=str(tmp_path),
                capture_output=True,
                text=True,
                timeout=suite.timeout_sec,
            )
        except subprocess.TimeoutExpired:
            duration_ms = int((time.perf_counter() - started_at) * 1000)
            return CodingRunResult(
                status="timeout",
                passed=0,
                failed=len(suite.tests),
                total=len(suite.tests),
                failed_tests=[],
                output="Execution timed out.",
                duration_ms=duration_ms,
                message=f"Таймаут: код выполнялся дольше {suite.timeout_sec} сек.",
            )

    output = (completed.stdout or "") + ("\n" + completed.stderr if completed.stderr else "")
    passed, failed = _extract_pass_fail_counts(output)
    failed_tests = _extract_failed_tests(output)
    duration_ms = int((time.perf_counter() - started_at) * 1000)
    status = "passed" if completed.returncode == 0 else "failed"
    if status == "passed":
        message = "Все тесты пройдены."
    else:
        message = _build_failure_message(output, failed_tests, suite.entrypoint)
    return CodingRunResult(
        status=status,
        passed=passed,
        failed=failed,
        total=len(suite.tests),
        failed_tests=failed_tests,
        output=output.strip(),
        duration_ms=duration_ms,
        message=message,
    )


def _build_failure_message(output: str, failed_tests: list[str], entrypoint: str) -> str:
    lines = []

    # Check for import / syntax errors
    if "SyntaxError" in output:
        m = re.search(r"SyntaxError:\s*(.+)", output)
        hint = m.group(1).strip() if m else "синтаксическая ошибка"
        return f"Синтаксическая ошибка: {hint}"

    if "ImportError" in output or "ModuleNotFoundError" in output:
        return "Ошибка импорта: убедись, что используешь только стандартные модули Python."

    if "AttributeError" in output and entrypoint in output:
        return (
            f"Функция '{entrypoint}' не найдена. "
            "Проверь название функции — оно должно совпадать с условием задачи."
        )

    if "NameError" in output:
        m = re.search(r"NameError:\s*name '(.+?)' is not defined", output)
        name = m.group(1) if m else "?"
        return f"NameError: переменная или функция '{name}' не определена."

    if "TypeError" in output:
        m = re.search(r"TypeError:\s*(.+)", output)
        hint = m.group(1).strip() if m else "неверный тип аргумента"
        return f"TypeError: {hint}"

    if failed_tests:
        sample = failed_tests[:3]
        lines.append(f"Не прошли тесты: {', '.join(sample)}.")

        # Look for AssertionError details
        assert_matches = re.findall(
            r"AssertionError:\s*assert (.+?) ==\s*(.+?)(?:\n|$)", output
        )
        if assert_matches:
            got, expected = assert_matches[0]
            lines.append(f"Получено: {got.strip()}, ожидалось: {expected.strip()}.")
        else:
            lines.append("Проверь edge-кейсы и сигнатуру функции.")
        return " ".join(lines)

    return "Часть тестов не прошла. Проверь edge-кейсы и сигнатуру функции."


def _extract_failed_tests(output: str) -> list[str]:
    return [match.group("name") for match in FAILED_TEST_RE.finditer(output)]


def _extract_pass_fail_counts(output: str) -> tuple[int, int]:
    passed = 0
    failed = 0
    for match in SUMMARY_RE.finditer(output):
        if match.group("passed"):
            passed = int(match.group("passed"))
        if match.group("failed"):
            failed = int(match.group("failed"))
    return passed, failed


def _build_pytest_content(suite: CodingTaskTestSuite) -> str:
    tests_payload: list[dict[str, Any]] = []
    for test_case in suite.tests:
        tests_payload.append(
            {
                "name": test_case.name,
                "args": test_case.args,
                "kwargs": test_case.kwargs,
                "expected": test_case.expected,
            }
        )

    return f"""from __future__ import annotations

import pytest
import solution

ENTRYPOINT = {suite.entrypoint!r}
CASES = {tests_payload!r}


@pytest.mark.parametrize("case", CASES, ids=[case["name"] for case in CASES])
def test_user_solution(case):
    fn = getattr(solution, ENTRYPOINT)
    result = fn(*case["args"], **case["kwargs"])
    assert result == case["expected"]
"""
