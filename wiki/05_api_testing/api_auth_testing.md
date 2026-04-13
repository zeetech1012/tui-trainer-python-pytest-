# Тестирование API с аутентификацией

> **Зачем автотестеру:** Практически каждый production API защищён аутентификацией. JWT, Bearer-токены, OAuth, API Keys — всё это нужно уметь тестировать. Частый вопрос на собесе для middle QA.

---

## Типы аутентификации

```
API Key          — статический ключ в заголовке (X-API-Key: abc123)
Basic Auth       — base64(login:password) в Authorization
Bearer Token     — JWT или opaque токен (Authorization: Bearer eyJ...)
OAuth 2.0        — получение токена через отдельный запрос
Session Cookie   — cookie-based аутентификация
```

---

## Bearer Token (JWT)

```python
import pytest
import requests


BASE_URL = "https://api.example.com"


@pytest.fixture(scope="session")
def auth_token():
    """Получаем токен один раз для всей сессии тестов."""
    response = requests.post(f"{BASE_URL}/auth/login", json={
        "username": "test_qa@example.com",
        "password": "test_password_123"
    })
    assert response.status_code == 200, f"Login failed: {response.text}"
    data = response.json()
    assert "access_token" in data, f"No access_token in response: {data}"
    return data["access_token"]


@pytest.fixture
def auth_headers(auth_token):
    """Готовые заголовки для авторизованных запросов."""
    return {"Authorization": f"Bearer {auth_token}"}


def test_get_profile(auth_headers):
    response = requests.get(f"{BASE_URL}/users/me", headers=auth_headers)
    assert response.status_code == 200
    assert "email" in response.json()
```

---

## Session-based аутентификация

```python
import pytest
import requests


@pytest.fixture
def authenticated_session():
    """requests.Session с авторизацией — cookie сохраняются автоматически."""
    session = requests.Session()

    # Логин — cookie сохранится в session автоматически
    login_response = session.post("https://api.example.com/auth/login", json={
        "email": "test@example.com",
        "password": "password123"
    })
    assert login_response.status_code == 200

    yield session

    # Logout после теста
    session.post("https://api.example.com/auth/logout")
    session.close()


def test_get_dashboard(authenticated_session):
    response = authenticated_session.get("https://api.example.com/dashboard")
    assert response.status_code == 200
```

---

## OAuth 2.0 Client Credentials

```python
import pytest
import requests


@pytest.fixture(scope="session")
def oauth_token():
    """OAuth 2.0 Client Credentials Flow — для machine-to-machine."""
    response = requests.post(
        "https://auth.example.com/oauth/token",
        data={
            "grant_type": "client_credentials",
            "client_id": "test_client_id",
            "client_secret": "test_client_secret",
            "scope": "read write",
        },
        headers={"Content-Type": "application/x-www-form-urlencoded"}
    )
    assert response.status_code == 200
    token_data = response.json()
    assert "access_token" in token_data
    return token_data["access_token"]


def test_api_with_oauth(oauth_token):
    response = requests.get(
        "https://api.example.com/data",
        headers={"Authorization": f"Bearer {oauth_token}"}
    )
    assert response.status_code == 200
```

---

## API Key

```python
import pytest
import requests
import os


@pytest.fixture
def api_key():
    """API ключ из переменной окружения — не хардкодим в тестах!"""
    key = os.environ.get("TEST_API_KEY")
    assert key, "TEST_API_KEY environment variable not set"
    return key


def test_get_data_with_api_key(api_key):
    # В заголовке
    response = requests.get(
        "https://api.example.com/data",
        headers={"X-API-Key": api_key}
    )
    assert response.status_code == 200


def test_get_data_api_key_in_params(api_key):
    # В параметрах URL (менее безопасно, но встречается)
    response = requests.get(
        "https://api.example.com/data",
        params={"api_key": api_key}
    )
    assert response.status_code == 200
```

---

## Тестирование срока действия токена

```python
import pytest
import requests
import time


def test_expired_token_returns_401():
    """Использование истёкшего токена должно вернуть 401."""
    # В реальных тестах: создаём токен с коротким TTL через test endpoint
    # или используем заведомо истёкший токен для теста
    expired_token = "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJleHAiOjF9.EXPIRED"

    response = requests.get(
        "https://api.example.com/protected",
        headers={"Authorization": f"Bearer {expired_token}"}
    )
    assert response.status_code == 401
    body = response.json()
    error_msg = str(body).lower()
    assert "expired" in error_msg or "invalid" in error_msg or "token" in error_msg


def test_token_refresh():
    """Тестирование обновления токена через refresh_token."""
    # 1. Логин — получаем access_token + refresh_token
    login_response = requests.post("https://api.example.com/auth/login", json={
        "username": "test@example.com",
        "password": "password"
    })
    tokens = login_response.json()
    refresh_token = tokens["refresh_token"]

    # 2. Используем refresh_token для получения нового access_token
    refresh_response = requests.post("https://api.example.com/auth/refresh", json={
        "refresh_token": refresh_token
    })
    assert refresh_response.status_code == 200
    new_tokens = refresh_response.json()
    assert "access_token" in new_tokens
    assert new_tokens["access_token"] != tokens["access_token"]  # токен обновился
```

---

## Тестирование разных ролей

```python
import pytest
import requests


@pytest.fixture(params=["admin", "manager", "user"])
def user_by_role(request):
    """Параметризованная фикстура для разных ролей."""
    credentials = {
        "admin": {"email": "admin@example.com", "password": "admin_pass"},
        "manager": {"email": "manager@example.com", "password": "manager_pass"},
        "user": {"email": "user@example.com", "password": "user_pass"},
    }
    creds = credentials[request.param]
    response = requests.post("https://api.example.com/auth/login", json=creds)
    token = response.json()["access_token"]
    return {"role": request.param, "token": token}


def test_read_users_permissions(user_by_role):
    """Все роли могут читать список пользователей."""
    response = requests.get(
        "https://api.example.com/users",
        headers={"Authorization": f"Bearer {user_by_role['token']}"}
    )
    assert response.status_code == 200


@pytest.mark.parametrize("role,expected_status", [
    ("admin", 200),
    ("manager", 403),
    ("user", 403),
])
def test_delete_user_by_role(role, expected_status, get_token_for_role):
    """Только admin может удалять пользователей."""
    token = get_token_for_role(role)
    response = requests.delete(
        "https://api.example.com/users/123",
        headers={"Authorization": f"Bearer {token}"}
    )
    assert response.status_code == expected_status
```

---

## Безопасное хранение credentials в тестах

```python
# ❌ Никогда не хардкодить credentials в коде!
AUTH_TOKEN = "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9..."  # ПЛОХО

# ✅ Из переменных окружения
import os
AUTH_TOKEN = os.environ["TEST_AUTH_TOKEN"]

# ✅ Из .env файла через python-dotenv (не коммитить .env!)
from dotenv import load_dotenv
load_dotenv()
AUTH_TOKEN = os.environ["TEST_AUTH_TOKEN"]

# ✅ Из pytest конфига (conftest.py)
@pytest.fixture(scope="session")
def auth_token():
    # Логинимся с тестовыми данными из env
    return get_fresh_token(
        email=os.environ["TEST_USER_EMAIL"],
        password=os.environ["TEST_USER_PASSWORD"]
    )

# .gitignore должен содержать:
# .env
# *.token
# credentials.json
```

---

## Мокирование аутентификации в unit-тестах

```python
import pytest
from unittest.mock import patch


def test_protected_endpoint_unit(mocker):
    """Unit тест — мокируем проверку токена."""
    # Мокируем функцию декодирования JWT
    mocker.patch(
        "myapp.auth.decode_token",
        return_value={"user_id": 1, "role": "admin"}
    )

    from myapp.views import get_admin_data
    result = get_admin_data(token="any_token_will_work")

    assert result["status"] == "ok"
```

---

## Вопросы на собесе

**Q: Почему нельзя хардкодить токены в тестах?**
A: Токены попадут в git-историю → утечка секретов. Использовать переменные окружения или CI/CD secrets.

**Q: Как тестировать endpoint с разными уровнями доступа?**
A: `@pytest.mark.parametrize` с разными ролями и ожидаемыми статус-кодами. Фикстура получает токен для каждой роли.

**Q: Зачем использовать `scope="session"` для токена?**
A: Чтобы логиниться один раз для всех тестов, а не делать запрос авторизации перед каждым тестом. Ускоряет прогон, снижает нагрузку на API.
