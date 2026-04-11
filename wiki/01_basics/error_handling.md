# Обработка ошибок в Python

> **Зачем автотестеру:** Тесты — это код, который **ожидает** ошибок. Умение правильно обработать исключение, написать собственный exception и проверить его через `pytest.raises` — базовый навык QA-инженера.

---

## Концепция

Исключение (`Exception`) — сигнал о том, что программа столкнулась с ситуацией, которую не может обработать в обычном режиме. Python использует механизм **try/except/else/finally** для управления этими ситуациями.

```python
try:
    result = 10 / 0          # может упасть
except ZeroDivisionError:
    result = 0               # обработка
else:
    print("Успех!")          # если НЕ упало
finally:
    print("Всегда выполняется")  # всегда
```

---

## Иерархия исключений Python

```
BaseException
├── SystemExit
├── KeyboardInterrupt
└── Exception
    ├── ArithmeticError
    │   └── ZeroDivisionError
    ├── LookupError
    │   ├── IndexError
    │   └── KeyError
    ├── TypeError
    ├── ValueError
    ├── AttributeError
    ├── NameError
    ├── OSError
    │   └── FileNotFoundError
    └── RuntimeError
```

> **Правило:** всегда перехватывай **конкретные** исключения. Голый `except:` — антипаттерн.

---

## Полный синтаксис try/except

```python
def parse_user_id(raw: str) -> int:
    """Парсит строку в ID пользователя."""
    try:
        user_id = int(raw.strip())
        if user_id <= 0:
            raise ValueError(f"ID должен быть > 0, получено: {user_id}")
        return user_id
    except ValueError as e:
        print(f"Ошибка: {e}")
        return -1
    except TypeError:
        print("Передан не строковый тип")
        return -1
    else:
        # блок else выполняется, если исключений не было
        print("Парсинг успешен")
    finally:
        print("parse_user_id завершила работу")
```

---

## Несколько исключений в одном except

```python
def safe_divide(a: float, b: float) -> float:
    try:
        return a / b
    except (ZeroDivisionError, TypeError) as e:
        raise ValueError(f"Невозможно разделить {a} на {b}: {e}") from e
```

---

## Кастомные исключения

Для читаемости и точности тестов — создавай собственные исключения:

```python
class APIError(Exception):
    """Базовое исключение для API-ошибок."""

    def __init__(self, message: str, status_code: int = 500) -> None:
        super().__init__(message)
        self.status_code = status_code


class NotFoundError(APIError):
    """Ресурс не найден."""

    def __init__(self, resource: str) -> None:
        super().__init__(f"{resource} не найден", status_code=404)


class ValidationError(APIError):
    """Ошибка валидации данных."""

    def __init__(self, field: str, reason: str) -> None:
        super().__init__(f"Поле '{field}': {reason}", status_code=422)
        self.field = field
```

### Использование

```python
def get_order(order_id: int) -> dict:
    if order_id <= 0:
        raise ValidationError("order_id", "должен быть положительным числом")
    if order_id > 1000:
        raise NotFoundError(f"Заказ #{order_id}")
    return {"id": order_id, "status": "pending"}
```

---

## raise, raise from, reraise

```python
# Простое перебрасывание текущего исключения
try:
    risky_operation()
except Exception:
    log_error()
    raise           # перебросить то же исключение

# Цепочка исключений (chaining)
try:
    data = json.loads(raw_text)
except json.JSONDecodeError as e:
    raise ValueError(f"Неверный формат JSON: {raw_text[:50]}") from e

# Подавление цепочки
try:
    ...
except SomeError:
    raise NewError("чистая ошибка") from None
```

---

## contextlib — утилиты для работы с исключениями

```python
from contextlib import suppress, contextmanager

# suppress — игнорировать конкретное исключение
with suppress(FileNotFoundError):
    os.remove("temp_file.txt")   # не упадёт, если файл отсутствует

# contextmanager — создать context manager через генератор
@contextmanager
def managed_connection(url: str):
    conn = connect(url)
    try:
        yield conn
    except Exception as e:
        conn.rollback()
        raise
    finally:
        conn.close()
```

---

## Как это выглядит в pytest

### pytest.raises — проверка исключений

```python
import pytest


def divide(a: int, b: int) -> float:
    if b == 0:
        raise ValueError("Деление на ноль")
    return a / b


def test_divide_by_zero_raises():
    with pytest.raises(ValueError, match="Деление на ноль"):
        divide(10, 0)


def test_divide_by_zero_message():
    with pytest.raises(ValueError) as exc_info:
        divide(5, 0)
    assert "ноль" in str(exc_info.value).lower()


def test_divide_ok():
    assert divide(10, 2) == 5.0
```

### Кастомные исключения в тестах

```python
import pytest


def test_get_order_not_found_raises():
    with pytest.raises(NotFoundError) as exc_info:
        get_order(order_id=9999)
    assert exc_info.value.status_code == 404


def test_get_order_invalid_id_raises():
    with pytest.raises(ValidationError) as exc_info:
        get_order(order_id=-1)
    assert exc_info.value.field == "order_id"
    assert exc_info.value.status_code == 422


@pytest.mark.parametrize("bad_id", [-1, 0, -100])
def test_get_order_negative_id(bad_id: int):
    with pytest.raises(ValidationError):
        get_order(bad_id)
```

### Проверка HTTP-ошибок через requests

```python
import pytest
import responses
import requests


@responses.activate
def test_api_returns_404():
    responses.add(
        responses.GET,
        "https://api.example.com/orders/999",
        json={"detail": "Not found"},
        status=404,
    )
    response = requests.get("https://api.example.com/orders/999")
    assert response.status_code == 404
    assert "Not found" in response.json()["detail"]
```

---

## Edge-кейсы

| Ситуация | Проблема | Решение |
|----------|----------|---------|
| `except Exception:` | Перехватывает слишком широко | Указывай конкретный тип |
| `except:` (голый) | Перехватывает `SystemExit`, `KeyboardInterrupt` | Никогда не используй |
| `raise` в `finally` | Заглушает исходное исключение | Используй только для cleanup |
| `except A, B:` | Синтаксис Python 2, в Python 3 ошибка | Пиши `except (A, B):` |
| `str(e)` vs `repr(e)` | `str(e)` — текст сообщения, `repr(e)` — с типом | Для логов предпочитай `repr(e)` |
| Исключение без `message` | `raise ValueError()` без текста — сложно дебажить | Всегда добавляй сообщение |

---

## Вопрос на собесе

**Q: В чём разница между `except Exception` и `except BaseException`?**

> `Exception` — базовый класс для «прикладных» исключений (ошибки в коде). `BaseException` включает ещё `SystemExit`, `KeyboardInterrupt` и `GeneratorExit`. Перехватывать `BaseException` — антипаттерн, так как это заглушает возможность корректно завершить процесс.

**Q: Что делает `raise ... from e`?**

> Создаёт цепочку исключений (exception chaining). `exc_info.__cause__` будет указывать на `e`. При `from None` цепочка подавляется — полезно, когда хочешь скрыть детали реализации, но показать новую чистую ошибку.

**Q: Когда использовать кастомные исключения?**

> Когда библиотечные исключения не несут нужного контекста. Например, `requests.HTTPError` не знает ничего о твоей бизнес-логике, а `OrderNotFoundError(order_id=123)` — знает. Плюс в тестах можно точно проверить `status_code` и другие поля.
