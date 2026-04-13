# conftest.py — продвинутое использование

> **Зачем автотестеру:** conftest.py — сердце любого pytest-проекта. Это первое, на что смотрит интервьюер в тест-проекте. Правильная иерархия conftest.py делает фикстуры переиспользуемыми и тесты независимыми.

---

## Иерархия conftest.py

pytest автоматически подхватывает conftest.py на каждом уровне директорий. Фикстуры доступны для тестов в той же директории и всех поддиректориях.

```
tests/
├── conftest.py          ← доступно ВСЕМ тестам
├── api/
│   ├── conftest.py      ← только для tests/api/ и ниже
│   ├── test_users.py
│   └── v2/
│       ├── conftest.py  ← только для tests/api/v2/
│       └── test_v2.py
└── ui/
    ├── conftest.py      ← только для tests/ui/
    └── test_login.py
```

```python
# tests/conftest.py — глобальные фикстуры
import pytest
import requests


@pytest.fixture(scope="session")
def base_url():
    return "https://api.staging.example.com"


@pytest.fixture(scope="session")
def auth_token(base_url):
    response = requests.post(f"{base_url}/auth/login", json={
        "username": "test_user",
        "password": "test_pass"
    })
    return response.json()["access_token"]


# tests/api/conftest.py — фикстуры только для API тестов
@pytest.fixture
def api_client(base_url, auth_token):
    session = requests.Session()
    session.headers.update({
        "Authorization": f"Bearer {auth_token}",
        "Content-Type": "application/json"
    })
    session.base_url = base_url
    return session
```

---

## Scope конфликты и правила

Фикстура с меньшим scope не может использовать фикстуру с большим scope.

```python
import pytest


# ✅ OK — function использует session
@pytest.fixture(scope="session")
def db_pool():
    return create_pool()

@pytest.fixture(scope="function")
def db_conn(db_pool):  # function может использовать session ✅
    conn = db_pool.get_connection()
    yield conn
    conn.release()


# ❌ ОШИБКА — session пытается использовать function
@pytest.fixture(scope="function")
def temp_user():
    return {"id": 1, "name": "Alice"}

@pytest.fixture(scope="session")
def admin_session(temp_user):  # ScopeMismatch! session не может использовать function ❌
    pass
```

**Правило приоритета scope (от большего к меньшему):**
`session` > `package` > `module` > `class` > `function`

---

## Фикстуры с параметрами (indirect)

```python
import pytest


@pytest.fixture
def user_role(request):
    """Фикстура, получающая параметр через request.param."""
    roles = {
        "admin": {"permissions": ["read", "write", "delete"]},
        "viewer": {"permissions": ["read"]},
        "editor": {"permissions": ["read", "write"]},
    }
    return roles[request.param]


# indirect=True — параметр передаётся в фикстуру, не в тест
@pytest.mark.parametrize("user_role", ["admin", "viewer", "editor"], indirect=True)
def test_user_has_permissions(user_role):
    assert "read" in user_role["permissions"]


# Комбинация indirect и прямых параметров
@pytest.mark.parametrize("user_role,expected_count", [
    ("admin", 3),
    ("viewer", 1),
    ("editor", 2),
], indirect=["user_role"])  # только user_role — indirect
def test_permission_count(user_role, expected_count):
    assert len(user_role["permissions"]) == expected_count
```

---

## autouse — автоматические фикстуры

```python
import pytest
import logging


# autouse=True — применяется ко ВСЕМ тестам в scope без явного указания
@pytest.fixture(autouse=True)
def reset_logging():
    """Сбрасывает уровень логирования перед каждым тестом."""
    logging.root.setLevel(logging.WARNING)
    yield
    logging.root.setLevel(logging.WARNING)


@pytest.fixture(scope="module", autouse=True)
def module_banner(request):
    """Логирует начало/конец каждого модуля тестов."""
    print(f"\n=== Starting {request.module.__name__} ===")
    yield
    print(f"\n=== Finished {request.module.__name__} ===")
```

---

## Переопределение фикстур (override)

Фикстура в более глубоком conftest.py переопределяет фикстуру с тем же именем.

```python
# tests/conftest.py
@pytest.fixture
def base_url():
    return "https://api.staging.example.com"


# tests/smoke/conftest.py — переопределяем для smoke тестов
@pytest.fixture
def base_url():
    return "https://api.prod.example.com"  # smoke тесты на проде


# tests/smoke/test_health.py
def test_health(base_url):
    # base_url = "https://api.prod.example.com" — взята из ближайшего conftest
    assert "prod" in base_url
```

---

## pytest hooks в conftest.py

```python
# conftest.py

def pytest_configure(config):
    """Вызывается при старте pytest — регистрация маркеров."""
    config.addinivalue_line("markers", "smoke: быстрые smoke тесты")
    config.addinivalue_line("markers", "regression: полная регрессия")


def pytest_collection_modifyitems(config, items):
    """Вызывается после сбора тестов — можно фильтровать/сортировать."""
    # Добавить маркер slow тестам в папке integration/
    for item in items:
        if "integration" in str(item.fspath):
            item.add_marker(pytest.mark.slow)


def pytest_runtest_logreport(report):
    """Вызывается после каждого теста — логирование результатов."""
    if report.failed:
        print(f"\n❌ FAILED: {report.nodeid}")


def pytest_sessionfinish(session, exitstatus):
    """Вызывается после завершения всех тестов."""
    print(f"\n{'='*50}")
    print(f"Tests finished with exit code: {exitstatus}")
```

---

## Фикстуры для работы с БД

```python
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker


@pytest.fixture(scope="session")
def engine():
    """SQLAlchemy engine — создаётся один раз для всей сессии."""
    engine = create_engine("postgresql://test:test@localhost/testdb")
    yield engine
    engine.dispose()


@pytest.fixture(scope="function")
def db_session(engine):
    """Каждый тест получает транзакцию, которая откатывается после."""
    connection = engine.connect()
    transaction = connection.begin()
    Session = sessionmaker(bind=connection)
    session = Session()

    yield session

    session.close()
    transaction.rollback()  # откат — тест не меняет данные в БД!
    connection.close()
```

---

## Вопросы на собесе

**Q: Зачем conftest.py а не обычный файл с фикстурами?**
A: pytest автоматически находит conftest.py и загружает фикстуры без импорта. Обычный файл нужно импортировать в каждый тест-файл — это менее удобно и может нарушить изоляцию.

**Q: Как передать параметр в фикстуру из parametrize?**
A: Через `indirect=True` в `@pytest.mark.parametrize`. Фикстура читает параметр через `request.param`.

**Q: Если одинаковая фикстура в tests/conftest.py и tests/api/conftest.py — какая выберется?**
A: Ближайшая к тесту — из `tests/api/conftest.py`. pytest ищет снизу вверх по дереву директорий.
