from __future__ import annotations

from dataclasses import asdict
from pathlib import Path
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from trainer.coding_tests import run_coding_tests
from trainer.course_service import CourseService
from trainer.domain import compute_skill_metrics
from trainer.topics import SKILL_MATRIX_TOPICS, TOPIC_LABELS
from trainer.wiki_index import ALL_ARTICLES, load_wiki_article

BASE_DIR = Path(__file__).parent
STATIC_DIR = BASE_DIR / "static"

app = FastAPI(title="Python Interview Trainer API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.mount("/assets", StaticFiles(directory=STATIC_DIR), name="assets")

course_service = CourseService()

METANIT_PYTHON_TREE: list[dict[str, object]] = [
    {
        "id": "chapter_basics",
        "title": "Глава 2. Основы Python",
        "items": [
            {"id": "integers", "title": "Целые числа и арифметика", "topic": "list"},
            {"id": "conditions", "title": "Условные выражения и if", "topic": "errors"},
            {"id": "loops", "title": "Циклы for/while", "topic": "functions"},
            {"id": "functions", "title": "Функции и параметры", "topic": "functions"},
            {"id": "closures", "title": "Замыкания и области видимости", "topic": "scope"},
            {"id": "decorators", "title": "Декораторы", "topic": "decorators"},
        ],
    },
    {
        "id": "chapter_collections",
        "title": "Глава 5. Списки, кортежи, словари",
        "items": [
            {"id": "lists", "title": "Списки", "topic": "list"},
            {"id": "dicts", "title": "Словари", "topic": "dict"},
            {"id": "sets", "title": "Множества", "topic": "set"},
            {"id": "comprehensions", "title": "List/Dict/Set comprehensions", "topic": "comprehensions"},
        ],
    },
    {
        "id": "chapter_oop",
        "title": "Глава 3. ООП",
        "items": [
            {"id": "classes", "title": "Классы и объекты", "topic": "oop"},
            {"id": "inheritance", "title": "Наследование", "topic": "oop"},
            {"id": "magic_methods", "title": "Магические методы", "topic": "oop"},
        ],
    },
    {
        "id": "chapter_errors",
        "title": "Глава 4. Ошибки и исключения",
        "items": [
            {"id": "try_except", "title": "try/except/finally", "topic": "errors"},
            {"id": "custom_errors", "title": "Собственные исключения", "topic": "errors"},
        ],
    },
]


class ProgressMarkRequest(BaseModel):
    question_id: str
    is_correct: bool


class CodingRunRequest(BaseModel):
    task_id: str
    user_code: str


class InterviewSessionRequest(BaseModel):
    topics: Optional[list[str]] = None
    coding_limit: int = 3
    quiz_limit: int = 10


class FundamentalsTopicRequest(BaseModel):
    topic: str


@app.get("/")
def home() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/topics")
def topics() -> dict[str, dict[str, str]]:
    return {"topics": TOPIC_LABELS}


@app.get("/api/summary")
def summary() -> dict[str, object]:
    snapshot = course_service.snapshot()
    return asdict(snapshot)


@app.get("/api/modes/{mode}")
def list_mode_items(
    mode: Literal["theory", "quiz", "coding"],
    topics: Optional[str] = None,
) -> dict[str, object]:
    selected_topics = [item.strip() for item in topics.split(",")] if topics else None
    items = course_service.list_mode_items(mode=mode, topics=selected_topics)
    return {"items": [asdict(item) for item in items], "count": len(items)}


@app.post("/api/progress/mark")
def mark_progress(payload: ProgressMarkRequest) -> dict[str, object]:
    progress = course_service.mark_progress(payload.question_id, payload.is_correct)
    return {"question_id": payload.question_id, "seen": progress.seen, "accuracy": progress.accuracy}


@app.get("/api/wiki/articles")
def list_wiki_articles() -> dict[str, object]:
    data = [
        {
            "article_id": article_id,
            "filepath": filepath,
            "title": title,
            "section": section,
            "topic": topic,
        }
        for article_id, filepath, title, section, topic in ALL_ARTICLES
    ]
    return {"items": data}


@app.get("/api/wiki/article")
def get_wiki_article(filepath: str) -> dict[str, str]:
    return {"filepath": filepath, "content": load_wiki_article(filepath)}


@app.get("/api/fundamentals/tree")
def fundamentals_tree() -> dict[str, object]:
    return {"chapters": METANIT_PYTHON_TREE}


@app.post("/api/fundamentals/topic")
def fundamentals_topic(payload: FundamentalsTopicRequest) -> dict[str, object]:
    topic = payload.topic
    theory = course_service.list_mode_items("theory", [topic])[:5]
    quiz = course_service.list_mode_items("quiz", [topic])[:8]
    coding = course_service.list_mode_items("coding", [topic])[:5]
    if not theory and not quiz and not coding:
        raise HTTPException(status_code=404, detail="Тема не найдена в тренажере.")
    return {
        "topic": topic,
        "theory": [asdict(item) for item in theory],
        "quiz": [asdict(item) for item in quiz],
        "coding": [asdict(item) for item in coding],
    }


@app.post("/api/coding/run")
def run_coding(payload: CodingRunRequest) -> dict[str, object]:
    task = course_service.get_coding_task(payload.task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    result = run_coding_tests(payload.task_id, payload.user_code)
    if result.status == "passed":
        course_service.mark_progress(payload.task_id, True)
    return asdict(result)


@app.get("/api/roadmap")
def roadmap() -> dict[str, object]:
    weeks = [
        {
            "week": 1,
            "title": "Python core и collections",
            "topics": ["list", "dict", "set", "strings", "comprehensions", "functions", "errors"],
            "goal": "Уверенно решать easy/medium задачи и объяснять решения вслух.",
        },
        {
            "week": 2,
            "title": "pytest + API testing",
            "topics": ["pytest", "api_testing", "typing", "datetime", "scope"],
            "goal": "Писать стабильные API-тесты с фикстурами, параметризацией и негативными кейсами.",
        },
        {
            "week": 3,
            "title": "Middle+ темы",
            "topics": ["oop", "decorators", "async", "algorithms", "playwright"],
            "goal": "Проходить mock интервью с таймером и аргументировать архитектурные решения.",
        },
    ]
    return {"weeks": weeks}


@app.get("/api/skill-matrix")
def skill_matrix() -> dict[str, object]:
    skills = compute_skill_metrics(
        course_service.questions,
        course_service.progress,
        SKILL_MATRIX_TOPICS,
    )
    return {"skills": [asdict(item) for item in skills]}


@app.post("/api/interview/session")
def interview_session(payload: InterviewSessionRequest) -> dict[str, object]:
    topics = payload.topics
    coding = course_service.list_mode_items("coding", topics)[: payload.coding_limit]
    quiz = course_service.list_mode_items("quiz", topics)[: payload.quiz_limit]
    checklist = [
        "Проговаривай план решения вслух 30-60 секунд до кода.",
        "Покрой happy path + edge + negative + boundary кейсы.",
        "Используй type hints и читаемые имена переменных.",
        "После решения дай quick complexity review (time/space).",
    ]
    return {
        "timer_minutes": 45,
        "coding_tasks": [asdict(item) for item in coding],
        "quiz_questions": [asdict(item) for item in quiz],
        "checklist": checklist,
    }
