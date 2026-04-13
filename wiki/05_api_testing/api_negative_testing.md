# Негативное тестирование API

> **Зачем автотестеру:** Большинство джунов пишут только happy-path тесты. QA Middle обязан покрывать негативные сценарии — именно здесь прячутся реальные баги. На собесе: "как ты тестируешь ошибки API?" — ключевой вопрос.

---

## Что такое негативное тестирование

**Позитивный тест (happy path):** корректные данные → ожидаемый результат (200 OK).

**Негативный тест:** некорректные данные или состояние → ожидаемая ошибка (4xx/5xx).

```python
import pytest
import requests


BASE_URL = "https://api.example.com"


# ✅ Позитивный тест
def test_create_user_success():
    response = requests.post(f"{BASE_URL}/users", json={
        "name": "Alice",
        "email": "alice@example.com",
        "age": 25
    })
    assert response.status_code == 201
    assert response.json()["name"] == "Alice"


# ✅ Негативный тест — невалидные данные
def test_create_user_invalid_email():
    response = requests.post(f"{BASE_URL}/users", json={
        "name": "Alice",
        "email": "not-an-email",  # невалидный email
        "age": 25
    })
    assert response.status_code == 422  # Unprocessable Entity
    body = response.json()
    assert "email" in str(body).lower()  # ошибка указывает на поле email
```

---

## HTTP статус коды — шпаргалка

```python
# Что проверять в негативных тестах:

# 400 Bad Request — невалидный формат запроса, отсутствующие поля
# 401 Unauthorized — нет токена / неверный токен
# 403 Forbidden — токен валидный, но нет прав
# 404 Not Found — ресурс не существует
# 405 Method Not Allowed — POST вместо GET
# 409 Conflict — дубликат (email уже занят)
# 410 Gone — ресурс удалён безвозвратно
# 422 Unprocessable Entity — невалидные данные (FastAPI default)
# 429 Too Many Requests — rate limit
# 500 Internal Server Error — баг на сервере
# 503 Service Unavailable — сервис недоступен

STATUS_CODES = {
    "bad_request": 400,
    "unauthorized": 401,
    "forbidden": 403,
    "not_found": 404,
    "conflict": 409,
    "unprocessable": 422,
    "too_many_requests": 429,
    "server_error": 500,
}
```

---

## Параметризованные негативные тесты

```python
import pytest
import requests


@pytest.mark.parametrize("payload,expected_status,error_field", [
    # Отсутствующие обязательные поля
    ({"email": "alice@example.com"}, 422, "name"),          # нет name
    ({"name": "Alice"}, 422, "email"),                       # нет email
    ({}, 422, None),                                         # пустое тело

    # Невалидные значения
    ({"name": "", "email": "alice@example.com"}, 422, "name"),        # пустая строка
    ({"name": "Alice", "email": "not-email"}, 422, "email"),          # невалидный email
    ({"name": "Alice", "email": "alice@example.com", "age": -1}, 422, "age"),  # отрицательный возраст
    ({"name": "A" * 256, "email": "alice@example.com"}, 422, "name"), # слишком длинное имя

    # Неверный тип
    ({"name": 123, "email": "alice@example.com"}, 422, "name"),       # число вместо строки
])
def test_create_user_validation(payload, expected_status, error_field):
    response = requests.post("https://api.example.com/users", json=payload)

    assert response.status_code == expected_status

    if error_field:
        error_body = str(response.json()).lower()
        assert error_field.lower() in error_body, \
            f"Expected error about '{error_field}' in response: {response.json()}"
```

---

## Тестирование 401 и 403

```python
import pytest
import requests


BASE_URL = "https://api.example.com"


def test_get_protected_resource_without_auth():
    """401 — без токена."""
    response = requests.get(f"{BASE_URL}/protected")
    assert response.status_code == 401
    body = response.json()
    assert "error" in body or "detail" in body


def test_get_protected_resource_with_invalid_token():
    """401 — с невалидным токеном."""
    response = requests.get(
        f"{BASE_URL}/protected",
        headers={"Authorization": "Bearer invalid_token_xyz"}
    )
    assert response.status_code == 401


def test_get_admin_resource_with_user_token(auth_token_user):
    """403 — валидный токен, но нет прав."""
    response = requests.get(
        f"{BASE_URL}/admin/users",
        headers={"Authorization": f"Bearer {auth_token_user}"}
    )
    assert response.status_code == 403
    body = response.json()
    # Хороший API указывает причину отказа
    assert "permission" in str(body).lower() or "forbidden" in str(body).lower()
```

---

## Тестирование 404

```python
import pytest
import requests


@pytest.mark.parametrize("user_id", [
    99999,          # несуществующий ID
    0,              # нулевой ID
    -1,             # отрицательный ID
])
def test_get_nonexistent_user(user_id):
    response = requests.get(f"https://api.example.com/users/{user_id}")
    assert response.status_code == 404
    body = response.json()
    # Хороший API возвращает понятное сообщение об ошибке
    assert "not found" in str(body).lower() or "detail" in body


def test_get_deleted_user(api_client, created_user):
    """Создаём → удаляем → проверяем 404."""
    user_id = created_user["id"]

    # Удаляем
    delete_response = api_client.delete(f"/users/{user_id}")
    assert delete_response.status_code == 204

    # Проверяем 404
    get_response = api_client.get(f"/users/{user_id}")
    assert get_response.status_code == 404
```

---

## Граничные значения (Boundary Value Analysis)

```python
import pytest
import requests


@pytest.mark.parametrize("age,expected_status", [
    (0, 422),     # ниже минимума
    (1, 201),     # минимально допустимый
    (17, 201),    # внутри диапазона
    (120, 201),   # максимально допустимый
    (121, 422),   # выше максимума
    (None, 422),  # null
])
def test_user_age_boundary(age, expected_status):
    payload = {"name": "Test User", "email": "test@example.com"}
    if age is not None:
        payload["age"] = age

    response = requests.post("https://api.example.com/users", json=payload)
    assert response.status_code == expected_status, \
        f"age={age}: expected {expected_status}, got {response.status_code}. Body: {response.json()}"
```

---

## SQL Injection и Security тесты

```python
import pytest
import requests


INJECTION_PAYLOADS = [
    "' OR '1'='1",
    "'; DROP TABLE users; --",
    "<script>alert('xss')</script>",
    "../../../../etc/passwd",
    "\x00null_byte",
    "A" * 10000,  # очень длинная строка
]


@pytest.mark.parametrize("malicious_input", INJECTION_PAYLOADS)
def test_search_handles_malicious_input(malicious_input):
    """API должен вернуть 400/422, а не 500."""
    response = requests.get(
        "https://api.example.com/users/search",
        params={"query": malicious_input}
    )
    # Главное: НЕ 500 (сервер не должен падать от инъекций)
    assert response.status_code != 500, \
        f"Server error on malicious input: {malicious_input!r}"
    # Ожидаем либо 400/422 (валидация), либо 200 с пустым результатом
    assert response.status_code in (200, 400, 422)
```

---

## Структура error response

```python
def test_error_response_structure():
    """Проверяем что ошибка содержит нужные поля."""
    response = requests.post("https://api.example.com/users", json={
        "email": "invalid"  # нет обязательного name
    })

    assert response.status_code == 422
    body = response.json()

    # Стандартный формат ошибок (RFC 7807 Problem Details)
    # или внутренний формат команды
    assert "detail" in body or "errors" in body or "message" in body

    # Хороший API: ошибка указывает КОНКРЕТНОЕ поле
    errors_str = str(body).lower()
    assert "name" in errors_str or "field" in errors_str
```

---

## Вопросы на собесе

**Q: Чем 401 отличается от 403?**
A: 401 — не аутентифицирован (нет токена или токен неверный). 403 — аутентифицирован, но нет прав доступа (токен валидный, но роль недостаточная).

**Q: Что такое граничные значения (boundary values)?**
A: Тестирование значений на краях допустимого диапазона: минимум, максимум, min-1, max+1. Большинство ошибок валидации именно там.

**Q: Почему важно проверять 500 при инъекциях?**
A: Если сервер возвращает 500 на инъекцию — это либо потенциальная уязвимость, либо необработанное исключение. Хорошее API всегда должно возвращать 400/422 при невалидных данных, а не падать с 500.
