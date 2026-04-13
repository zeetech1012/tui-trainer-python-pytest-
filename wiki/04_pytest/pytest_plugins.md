# Плагины pytest

> **Зачем автотестеру:** Знание плагинов pytest — обязательный вопрос на собесе QA Python Middle/Senior. pytest-cov покажет coverage, pytest-xdist ускорит прогон в разы, pytest-mock упростит моки, pytest-html даст красивый отчёт.

---

## Установка плагинов

```bash
pip install pytest-cov pytest-xdist pytest-mock pytest-html pytest-timeout
# или через requirements-test.txt
pytest-cov>=4.1.0
pytest-xdist>=3.3.0
pytest-mock>=3.11.0
pytest-html>=4.0.0
pytest-timeout>=2.1.0
```

---

## pytest-cov — покрытие кода

Показывает, какой процент кода покрыт тестами.

```bash
# Базовый запуск с coverage
pytest --cov=src tests/

# С отчётом в терминале
pytest --cov=src --cov-report=term-missing tests/

# С HTML отчётом (открыть htmlcov/index.html)
pytest --cov=src --cov-report=html tests/

# Задать минимальный порог — тесты упадут если coverage < 80%
pytest --cov=src --cov-fail-under=80 tests/
```

**pyproject.toml / pytest.ini:**
```ini
[tool.pytest.ini_options]
addopts = "--cov=src --cov-report=term-missing --cov-fail-under=80"
```

```python
# Исключить файл из coverage
# mymodule.py
# pragma: no cover

def legacy_function():  # pragma: no cover
    """Старый код, тестировать не нужно."""
    pass
```

**На собесе:** "Какой coverage у вашего проекта?" — хороший ответ: 80%+ для бизнес-логики, 60%+ для утилит. 100% coverage не означает отсутствие багов.

---

## pytest-xdist — параллельный запуск тестов

Запускает тесты в нескольких процессах одновременно.

```bash
# Запуск на всех ядрах CPU
pytest -n auto tests/

# На 4 ядрах
pytest -n 4 tests/

# Распределение тестов: по файлам (default)
pytest -n auto --dist=loadfile tests/

# По группам (--dist=loadscope — по классам/модулям)
pytest -n auto --dist=loadscope tests/
```

**Важно:** тесты должны быть изолированы — нельзя использовать общее состояние между тестами.

```python
import pytest

# ❌ Неправильно — глобальное состояние сломает параллельный запуск
shared_data = []

def test_append():
    shared_data.append(1)
    assert len(shared_data) == 1  # упадёт при параллельном запуске!


# ✅ Правильно — каждый тест изолирован через фикстуру
@pytest.fixture
def fresh_data():
    return []

def test_append(fresh_data):
    fresh_data.append(1)
    assert len(fresh_data) == 1  # всегда проходит
```

---

## pytest-mock — удобные моки

Расширяет стандартный `unittest.mock`, добавляет `mocker` фикстуру.

```python
import pytest

# mocker — автоматически откатывает все моки после теста
def test_send_email(mocker):
    mock_smtp = mocker.patch("myapp.mail.smtplib.SMTP")
    from myapp.mail import send_email

    send_email("test@example.com", "Hello")

    mock_smtp.assert_called_once()


# mocker.spy — отслеживает вызовы без замены реализации
def test_calculate_discount(mocker):
    import myapp.pricing as pricing
    spy = mocker.spy(pricing, "calculate_discount")

    result = pricing.get_final_price(100, "SALE10")

    spy.assert_called_once_with(100, "SALE10")
    assert result == 90


# mocker.patch.object — мокаем метод объекта
def test_api_client(mocker):
    import requests
    mock_get = mocker.patch.object(requests.Session, "get")
    mock_get.return_value.status_code = 200
    mock_get.return_value.json.return_value = {"status": "ok"}

    session = requests.Session()
    response = session.get("https://api.example.com/health")

    assert response.status_code == 200
```

**Разница pytest-mock vs unittest.mock:**
- `mocker.patch(...)` — автооткат, не нужен `@patch` декоратор
- `mocker.MagicMock()` — то же что `unittest.mock.MagicMock()`
- `mocker.spy()` — нет аналога в unittest.mock без хаков

---

## pytest-html — HTML отчёты

```bash
# Создать HTML отчёт
pytest --html=reports/report.html tests/

# С дополнительными данными окружения
pytest --html=report.html --self-contained-html tests/
```

**Добавить мета-данные в отчёт (conftest.py):**
```python
import pytest

def pytest_configure(config):
    config._metadata["Project"] = "My API Tests"
    config._metadata["Environment"] = "staging"
    config._metadata["Base URL"] = "https://staging.api.com"


# Добавить скриншот/данные при падении теста
@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    outcome = yield
    report = outcome.get_result()
    if report.failed:
        # Можно добавить extra данные — request/response body
        extras = getattr(report, "extras", [])
        # from pytest_html import extras as html_extras
        # extras.append(html_extras.text(str(call.excinfo)))
        report.extras = extras
```

---

## pytest-timeout — таймаут тестов

```bash
pytest --timeout=30 tests/  # все тесты до 30 сек
```

```python
import pytest

# Таймаут для конкретного теста
@pytest.mark.timeout(10)
def test_slow_api():
    import time
    time.sleep(5)  # ОК — меньше 10 сек
    assert True


# Глобально в pytest.ini
# [pytest]
# timeout = 30
```

---

## Конфигурация в pyproject.toml

```toml
[tool.pytest.ini_options]
testpaths = ["tests"]
addopts = [
    "--cov=src",
    "--cov-report=term-missing",
    "--cov-fail-under=75",
    "--timeout=60",
    "-v",
]
markers = [
    "smoke: быстрые smoke-тесты",
    "regression: полная регрессия",
    "slow: медленные тесты (>10 сек)",
]
```

---

## Вопросы на собесе

**Q: Как ускорить медленный тест-сьюит?**
A: pytest-xdist (`-n auto`), разбить на smoke/regression через markers, убрать sleep() → использовать polling.

**Q: Как настроить CI чтобы тесты падали при низком coverage?**
A: `pytest --cov=src --cov-fail-under=80` — возвращает exit code 2 при недостаточном coverage.

**Q: В чём разница mocker.patch и unittest.mock.patch?**
A: `mocker.patch` автоматически откатывается после теста, не нужен `@patch` декоратор или `with patch(...)`. Меньше кода, нет риска забыть откатить мок.
