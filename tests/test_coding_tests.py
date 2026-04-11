"""Tests for trainer.coding_tests module."""
from __future__ import annotations

import pytest

from trainer.coding_tests import (
    CodingRunResult,
    CodingTaskTestSuite,
    CodingTestCase,
    _build_pytest_content,
    _extract_failed_tests,
    _extract_pass_fail_counts,
)


@pytest.fixture
def simple_suite() -> CodingTaskTestSuite:
    return CodingTaskTestSuite(
        task_id="c001",
        entrypoint="remove_duplicates",
        timeout_sec=3,
        tests=[
            CodingTestCase(name="happy_path", args=[[1, 2, 1]], expected=[1, 2], kwargs={}),
            CodingTestCase(name="empty_list", args=[[]], expected=[], kwargs={}),
        ],
    )


class TestExtractPassFailCounts:
    def test_parses_all_passed(self):
        output = "2 passed in 0.05s"
        passed, failed = _extract_pass_fail_counts(output)
        assert passed == 2
        assert failed == 0

    def test_parses_all_failed(self):
        output = "3 failed in 0.10s"
        passed, failed = _extract_pass_fail_counts(output)
        assert passed == 0
        assert failed == 3

    def test_parses_mixed_results(self):
        output = "1 passed, 2 failed in 0.08s"
        passed, failed = _extract_pass_fail_counts(output)
        assert passed == 1
        assert failed == 2

    def test_empty_output_returns_zeros(self):
        passed, failed = _extract_pass_fail_counts("")
        assert passed == 0
        assert failed == 0


class TestExtractFailedTests:
    def test_extracts_single_failed_test(self):
        output = "FAILED test_solution.py::test_user_solution[happy_path]"
        result = _extract_failed_tests(output)
        assert result == ["happy_path"]

    def test_extracts_multiple_failed_tests(self):
        output = (
            "FAILED test_solution.py::test_user_solution[case1]\n"
            "FAILED test_solution.py::test_user_solution[case2]"
        )
        result = _extract_failed_tests(output)
        assert result == ["case1", "case2"]

    def test_returns_empty_when_no_failures(self):
        output = "2 passed in 0.05s"
        assert _extract_failed_tests(output) == []


class TestBuildPytestContent:
    def test_contains_entrypoint(self, simple_suite: CodingTaskTestSuite):
        content = _build_pytest_content(simple_suite)
        assert "remove_duplicates" in content

    def test_contains_import_solution(self, simple_suite: CodingTaskTestSuite):
        content = _build_pytest_content(simple_suite)
        assert "import solution" in content

    def test_contains_parametrize_decorator(self, simple_suite: CodingTaskTestSuite):
        content = _build_pytest_content(simple_suite)
        assert "pytest.mark.parametrize" in content

    def test_contains_test_case_names(self, simple_suite: CodingTaskTestSuite):
        content = _build_pytest_content(simple_suite)
        assert "happy_path" in content
        assert "empty_list" in content

    def test_generated_content_is_valid_python(self, simple_suite: CodingTaskTestSuite):
        content = _build_pytest_content(simple_suite)
        compile(content, "<string>", "exec")


class TestRunCodingTests:
    def test_returns_not_configured_for_unknown_task(self):
        from trainer.coding_tests import run_coding_tests
        result = run_coding_tests("nonexistent_task_id", "pass")
        assert result.status == "not_configured"
        assert result.passed == 0

    def test_passing_solution_returns_passed_status(self):
        from trainer.coding_tests import run_coding_tests
        code = "def remove_duplicates(lst):\n    seen = set()\n    return [x for x in lst if not (x in seen or seen.add(x))]\n"
        result = run_coding_tests("c001", code)
        assert result.status == "passed"
        assert result.passed > 0
        assert result.failed == 0

    def test_broken_solution_returns_failed_status(self):
        from trainer.coding_tests import run_coding_tests
        code = "def remove_duplicates(lst):\n    return lst\n"
        result = run_coding_tests("c001", code)
        assert result.status == "failed"

    def test_result_contains_duration(self):
        from trainer.coding_tests import run_coding_tests
        result = run_coding_tests("c001", "def remove_duplicates(lst): return list(dict.fromkeys(lst))")
        assert result.duration_ms >= 0
