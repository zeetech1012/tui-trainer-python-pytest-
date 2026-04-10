# 🚀 Шпаргалка для техсобеса: Middle QA Engineer (Python) в X5Tech

В этой шпаргалке мы опираемся на **твой реальный опыт** из проекта `afat` (тестирование X5Integration). Это позволит тебе отвечать на теоретические вопросы примерами из твоей же практики.

---

## 1. 📢 Как продавать свой опыт (Твои козыри)

Когда на собеседовании спросят: *"Расскажи про свой опыт автоматизации API?"*, отвечай примерно так:

> "Я выстраивал тестирование SOAP/XML и REST API с нуля. В проекте тестирования интеграций (X5Integration) я активно использовал паттерн Data-Driven Testing через `@pytest.mark.parametrize` для перебора различных XML-шаблонов и негативных сценариев.
> 
> Мои проверки не ограничиваются статус-кодами. Например, отправляя XML-запрос (`Balance` или `Calculate`), я проверяю не только HTTP ответ, но и иду напрямую в базу данных PostgreSQL (`sfd_cl`), чтобы с помощью polling-механизма дождаться появления записи в таблице `afd_events` с нужным `operation_id`. Это гарантирует, что бизнес-логика отработала корректно (end-to-end).
> 
> Для отчетности я активно использую Allure: разбиваю тесты на шаги (`@allure.step`), автоматически прикрепляю `XML payloads` и ответы через кастомные логгеры, проставляю severity (CRITICAL, NORMAL)."

---

## 2. 🧪 Pytest (Спросят 100% — отвечай своими примерами)

### Фикстуры (Fixtures) и их Scope
В твоем коде `afat` есть отличный пример фикстуры со `scope="session"`:
```python
@pytest.fixture(scope="session")
def x5integration_api_client():
    """Создает клиент для отправки SOAP/XML запросов один раз за сессию."""
    url = BASE_CONFIG.environment.x5integration_api.base_url
    
    class X5IntegrationAPIClient:
        def send_request(self, xml_body):
            # Отправка запроса...
            return response
            
    return X5IntegrationAPIClient(url)
```
**Как отвечать на собесе:** "Чтобы не пересоздавать классы и не читать конфиги перед каждым тестом, я делаю фикстуру `x5integration_api_client` со `scope='session'`. Она инициализируется один раз, получает `base_url` из конфига, и все тесты переиспользуют этот HTTP-клиент."

### Параметризация (`@pytest.mark.parametrize`)
Приведи пример, как ты тестировал негативные кейсы или разные типы запросов:
```python
@pytest.mark.parametrize("invalid_data, description", [
    ({"operation_id": "", "device_id": "POS02-BO-O845"}, "empty_operation_id"),
    ({"operation_id": "TEST", "device_id": ""}, "empty_device_id"),
    ({"operation_id": "TEST", "identifier_value": "12345678901234567890"}, "too_long_identifier"),
])
def test_http_500_server_error(self, x5integration_api_client, invalid_data, description):
    """Проверка HTTP 500 для внутренних ошибок (некорректные данные)."""
    # Собираем XML с невалидными данными
    xml_request = prepare_x5integration_request("balance_request.xml", invalid_data)
    
    # Отправляем запрос
    response = x5integration_api_client.send_request(xml_request)
    
    # Ожидаем, что сервер ответит 500 ошибкой
    assert response.status_code == 500
```
**Зачем это:** "Одной тестовой функцией я покрываю сразу несколько негативных тест-кейсов (пустой ID, слишком длинная карта). Это сокращает дублирование кода."

### Setup / Teardown (Очистка ресурсов)
На собесах часто спрашивают: *"Как управлять ресурсами до и после теста?"*
Приведи пример из твоего `conftest.py` с БД:
```python
@pytest.fixture
def db_cursor(db_connection_cl):
    """Курсор для работы с БД (Setup & Teardown)"""
    cursor = db_connection_cl.cursor()  # Setup
    yield cursor                        # Передаем в тест
    cursor.close()                      # Teardown (выполнится даже при падении теста)
```

---

## 3. 🌐 API Testing (REST & SOAP)

### Многоуровневые проверки (Asserts)
В `afat` ты проверяешь не только код, но и содержимое XML и заголовки:
```python
with allure.step("Проверка заголовков ответа"):
    assert response.status_code == 200
    
    content_type = response.headers.get('Content-Type', '')
    assert 'xml' in content_type.lower() or 'text' in content_type.lower()
```

### Проверка записи в Базу Данных (Ключевой навык для X5)
Ты проверяешь появление транзакции в БД `afd_events`. Это очень крутой паттерн — polling (ожидание появления записи):
```python
with allure.step("ОБЯЗАТЕЛЬНАЯ проверка сохранения в БД afd_events"):
    # Функция, которая ждет появления записи в БД в течение 5 минут (polling)
    saved_event = find_transaction_by_operation_id(
        cursor=db_cursor,
        operation_id=request_data.get("operation_id"),
        time_window_minutes=5
    )
    assert saved_event is not None, "Событие не сохранилось в БД"
```

### Проверка времени ответа (Performance API)
Если спросят: *"Как проверить, что API отвечает быстро?"*, покажи свой паттерн:
```python
start_time = time.time()
response = x5integration_api_client.send_request(xml_request)
response_time = time.time() - start_time

assert response_time < 3.0, f"HTTP 200 too slow: {response_time:.3f}s"
```

---

## 4. 📊 Allure Отчетность

В `afat` ты отлично используешь Allure. Если спросят, зачем он нужен:
> "Я использую Allure, чтобы отчеты были понятны бизнесу и разработчикам.
> Я размечаю классы декораторами `@allure.epic`, `@allure.feature`, а методы — `@allure.story` для структуры. Обязательно использую `@allure.severity` (BLOCKER, CRITICAL) для приоритезации багов.
> Внутри теста логику оборачиваю в `with allure.step('Отправка запроса...')`, а с помощью `allure.attach` прикрепляю полные XML реквесты и респонсы, чтобы разработчик мог сразу скопировать их и воспроизвести ошибку."

---

## 5. 💻 Live Coding (Задачи, которые часто дают)

**1. Найти дубликаты в списке:**
```python
def find_duplicates(nums):
    seen, dupes = set(), set()
    for n in nums:
        if n in seen:
            dupes.add(n)
        else:
            seen.add(n)
    return list(dupes)
# Почему set()? Потому что проверка 'in set' работает за O(1), в отличие от списка O(N).
```

**2. Подсчет символов в строке:**
```python
from collections import Counter
count = Counter("abracadabra") 
# Выдаст: Counter({'a': 5, 'r': 2, 'b': 2, 'c': 1, 'd': 1})
```

**3. List Comprehension с условием:**
```python
# Получить список квадратов только четных чисел
evens = [x**2 for x in range(10) if x % 2 == 0]
```

**4. Работа с ответами API (List of Dicts) - Очень часто в E-commerce:**
```python
cart = [
    {"item": "Laptop", "price": 100000},
    {"item": "Mouse", "price": 5000}
]

# Вытащить все названия товаров (Junior)
names = []
for product in cart:
    names.append(product["item"])

# Вытащить все названия товаров (Middle / Pythonic way)
names = [product["item"] for product in cart]

# Подсчитать общую сумму корзины
total = sum([product["price"] for product in cart])
```

---

## 💡 Топ-3 совета на само собеседование
1. **Не придумывай абстрактные примеры**. Когда спрашивают про фикстуры, говори: *"Например, у меня в X5Integration есть фикстура x5integration_api_client, которая..."*. Это показывает реальный коммерческий опыт.
2. **Граничные условия**. Если дают писать код, сразу спроси: *"А что если придет пустой список? А если `None`?"*.
3. **Объясняй вслух**. "Я собираю XML-запрос с помощью `prepare_x5integration_request`, подставляя невалидные данные через параметризацию. Ожидаю получить 500 Internal Server Error."
