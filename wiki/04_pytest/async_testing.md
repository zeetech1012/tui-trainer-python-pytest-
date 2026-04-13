# Тестирование async кода (pytest-asyncio)

> **Зачем автотестеру:** Всё больше Python-проектов используют async — FastAPI, aiohttp, SQLAlchemy async. pytest не умеет запускать async тесты нативно, нужен pytest-asyncio. Часто спрашивают на собесе для middle+.

---

## Установка

```bash
pip install pytest-asyncio httpx  # httpx — async HTTP клиент для тестов FastAPI
```

---

## Базовый async тест

```python
import pytest
import asyncio


# ❌ Без pytest-asyncio — coroutine не выполнится!
def test_async_bad():
    async def coro():
        return 42
    result = coro()  # Возвращает coroutine object, не 42!
    assert result == 42  # Упадёт: coroutine != 42


# ✅ Правильно — декоратор @pytest.mark.asyncio
@pytest.mark.asyncio
async def test_async_function():
    async def fetch_data():
        await asyncio.sleep(0.01)  # симуляция async операции
        return {"status": "ok"}

    result = await fetch_data()
    assert result["status"] == "ok"
```

---

## Конфигурация asyncio_mode

```ini
# pytest.ini или pyproject.toml
[tool.pytest.ini_options]
asyncio_mode = "auto"  # все async def test_ запускаются как asyncio автоматически
```

```python
# При asyncio_mode = "auto" не нужен @pytest.mark.asyncio
async def test_without_decorator():
    result = await some_async_function()
    assert result is not None
```

---

## Async фикстуры

```python
import pytest
import httpx


# Async фикстура — тоже async def
@pytest.fixture
async def async_client():
    """Async HTTP клиент для тестов FastAPI."""
    async with httpx.AsyncClient(base_url="http://localhost:8000") as client:
        yield client  # setup → тест → teardown


@pytest.mark.asyncio
async def test_get_users(async_client):
    response = await async_client.get("/api/users")
    assert response.status_code == 200
    assert isinstance(response.json(), list)
```

---

## Тестирование FastAPI с httpx

```python
import pytest
from httpx import AsyncClient
from fastapi.testclient import TestClient
from myapp.main import app


# Синхронный TestClient (проще, для большинства случаев)
@pytest.fixture
def client():
    return TestClient(app)


def test_health_sync(client):
    response = client.get("/health")
    assert response.status_code == 200


# Async клиент (для async endpoints с реальными await)
@pytest.fixture
async def async_client():
    async with AsyncClient(app=app, base_url="http://test") as client:
        yield client


@pytest.mark.asyncio
async def test_health_async(async_client):
    response = await async_client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
```

---

## Мокирование async функций

```python
import pytest
from unittest.mock import AsyncMock, patch


# AsyncMock — для async функций
@pytest.mark.asyncio
async def test_fetch_user(mocker):
    # mocker.patch для async функции → автоматически создаёт AsyncMock
    mock_db = mocker.patch("myapp.db.get_user", new_callable=AsyncMock)
    mock_db.return_value = {"id": 1, "name": "Alice"}

    from myapp.services import get_user_profile
    result = await get_user_profile(user_id=1)

    mock_db.assert_awaited_once_with(1)  # await был вызван
    assert result["name"] == "Alice"


# patch + AsyncMock напрямую
@pytest.mark.asyncio
async def test_send_notification():
    with patch("myapp.notifications.send_email", new_callable=AsyncMock) as mock_email:
        mock_email.return_value = True

        from myapp.users import create_user
        await create_user(email="test@example.com")

        mock_email.assert_awaited_once()
```

---

## event_loop scope (pytest-asyncio >= 0.21)

```python
import pytest


# По умолчанию каждый тест получает свой event loop (scope="function")
# Для session-level фикстур нужен scope="session"

@pytest.fixture(scope="session")
def event_loop_policy():
    """Используется для session-scoped async фикстур."""
    import asyncio
    return asyncio.DefaultEventLoopPolicy()


# Создание session-scoped async фикстуры
@pytest.fixture(scope="session")
async def db_connection():
    """Одно подключение к БД на всю сессию тестов."""
    conn = await create_db_connection()
    yield conn
    await conn.close()
```

---

## Тестирование async генераторов

```python
import pytest


async def async_paginator(items, page_size=2):
    """Async генератор — отдаёт items постранично."""
    for i in range(0, len(items), page_size):
        yield items[i:i + page_size]
        await asyncio.sleep(0)  # имитация async IO


@pytest.mark.asyncio
async def test_async_paginator():
    items = [1, 2, 3, 4, 5]
    pages = []

    async for page in async_paginator(items, page_size=2):
        pages.append(page)

    assert len(pages) == 3
    assert pages[0] == [1, 2]
    assert pages[2] == [5]
```

---

## Timeout для async тестов

```python
import pytest
import asyncio


@pytest.mark.asyncio
@pytest.mark.timeout(5)  # упадёт через 5 секунд
async def test_async_with_timeout():
    await asyncio.sleep(1)  # OK — меньше 5 сек
    assert True


# Или через asyncio.wait_for внутри теста
@pytest.mark.asyncio
async def test_with_asyncio_timeout():
    with pytest.raises(asyncio.TimeoutError):
        await asyncio.wait_for(asyncio.sleep(10), timeout=0.1)
```

---

## Вопросы на собесе

**Q: Почему async def test нужен pytest-asyncio?**
A: Python's `pytest` по умолчанию вызывает функцию синхронно. Async тест-функция возвращает coroutine object, а не выполняется. pytest-asyncio запускает coroutine в event loop.

**Q: В чём разница MagicMock и AsyncMock?**
A: `MagicMock()` при await бросает TypeError. `AsyncMock()` возвращает awaitable — его можно await. Начиная с Python 3.8 `AsyncMock` в стандартной библиотеке.

**Q: Когда использовать AsyncClient vs TestClient для FastAPI?**
A: `TestClient` (синхронный) — для большинства тестов, проще. `AsyncClient` — когда тестируешь реальные async операции (background tasks, WebSocket, SSE) или когда фикстура сама async.
