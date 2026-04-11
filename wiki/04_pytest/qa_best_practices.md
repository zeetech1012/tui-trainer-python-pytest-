# Pytest best practices для junior QA

## Зачем знать

На собеседовании middle уровня часто проверяют не "знаешь ли ты pytest", а умеешь ли:
- писать поддерживаемые тесты;
- не плодить flaky;
- правильно организовывать фикстуры и параметризацию.

---

## 1) Базовая структура теста

Используй шаблон Arrange → Act → Assert.

```python
def test_total_price_with_discount():
    # Arrange
    items = [100, 200]
    discount = 0.1

    # Act
    total = calc_total(items, discount)

    # Assert
    assert total == 270
```

---

## 2) Фикстуры и scope

```python
import pytest
import sqlite3

@pytest.fixture
def db(tmp_path):
    conn = sqlite3.connect(tmp_path / "test.db")
    yield conn
    conn.close()
```

- `function` scope — безопасно для изоляции;
- `session` scope — для дорогих ресурсов (например, токен, клиент).

---

## 3) Параметризация вместо копипаста

```python
import pytest

@pytest.mark.parametrize("raw, expected", [
    ("1,2,3", [1, 2, 3]),
    ("", []),
    ("10, x, 20", [10, 20]),
])
def test_parse_numbers(raw, expected):
    assert parse_numbers(raw) == expected
```

---

## 4) Проверка исключений

```python
import pytest

def test_divide_by_zero_raises():
    with pytest.raises(ZeroDivisionError):
        divide(10, 0)
```

---

## 5) monkeypatch для изоляции среды

```python
from pathlib import Path

def get_home_ssh() -> Path:
    return Path.home() / ".ssh"

def test_get_home_ssh(monkeypatch):
    monkeypatch.setattr(Path, "home", lambda: Path("/tmp/test-home"))
    assert get_home_ssh() == Path("/tmp/test-home/.ssh")
```

---

## 6) Naming и discovery

- Файлы: `test_*.py`
- Функции: `test_<что_делаем>_<сценарий>`
- Один тест — одна причина падения

---

## 7) Что спрашивают на собеседовании

1. Разница между fixture scopes  
2. Когда нужен `yield` в fixture  
3. Почему параметризация лучше копипаста  
4. Как тестировать исключения  
5. Как стабилизировать flaky тесты

---

## Чек-лист перед PR

- Тесты читаются без комментариев?
- Есть happy path + edge + negative?
- Нет hidden dependency между тестами?
- Фикстуры вынесены в `conftest.py`, если переиспользуются?
- Ошибки в assert сообщениях понятны?
