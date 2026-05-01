# Встроенные функции Python (Built-ins)

> **Зачем автотестеру:** Встроенные функции Python — это твой «набор инструментов», который всегда под рукой без единого `import`. Они решают 80% задач с данными: преобразование типов, перебор коллекций, проверки, сортировка. Если не знаешь, с чего начать — сначала ищи здесь.

---

## Главный вопрос: как парсить `'10,20,abc,30'` → `[10, 20, 30]`?

Именно с такой задачи начинается QA-автоматизация: данные приходят как строка, нужно превратить их в список чисел, пропустив «мусор».

```python
raw = '10,20,abc,30'

result = []
for part in raw.split(','):        # ['10', '20', 'abc', '30']
    try:
        result.append(int(part))   # int('10') → 10, int('abc') → ValueError
    except ValueError:
        pass                       # 'abc' пропускаем

print(result)  # [10, 20, 30]
```

Или через list comprehension (в одну строку):

```python
result = [int(x) for x in raw.split(',') if x.strip().lstrip('-').isdigit()]
# [10, 20, 30]
```

Или через `filter` и `map` (функциональный стиль):

```python
def safe_int(s: str) -> int | None:
    try:
        return int(s)
    except ValueError:
        return None

parts = raw.split(',')                       # ['10', '20', 'abc', '30']
converted = map(safe_int, parts)             # применяем к каждому
result = list(filter(None, converted))       # убираем None
# [10, 20, 30]
```

---

## 1. Преобразование типов (Type Conversion)

Это функции, которые превращают одно в другое.

### `int(x)` — строка / число → целое число

```python
int("42")        # 42
int("  10  ")    # 10  ← пробелы обрезаются автоматически
int(3.9)         # 3   ← дробная часть ОБРЕЗАЕТСЯ, не округляется!
int(True)        # 1
int(False)       # 0
int("0xFF", 16)  # 255 ← шестнадцатеричная строка (второй аргумент — основание)

# Опасные случаи — поймают ValueError:
int("abc")       # ValueError: invalid literal for int()
int("3.14")      # ValueError: int() не понимает точку!
int("")          # ValueError
```

> **Правило:** всегда оборачивай `int()` в `try/except ValueError` когда парсишь данные извне.

---

### `float(x)` — строка / число → число с точкой

```python
float("3.14")    # 3.14
float("42")      # 42.0
float("1e5")     # 100000.0
float("inf")     # inf (бесконечность)

# ValueError:
float("abc")     # ValueError
float("")        # ValueError
```

---

### `str(x)` — что угодно → строка

```python
str(42)           # "42"
str(3.14)         # "3.14"
str(True)         # "True"
str(None)         # "None"
str([1, 2, 3])    # "[1, 2, 3]"

# Полезно в pytest assertions для сравнения:
assert str(response.status_code) == "200"
```

---

### `bool(x)` — что угодно → True / False

```python
bool(0)       # False
bool(1)       # True
bool(-1)      # True (любое ненулевое число — True)
bool("")      # False   ← пустая строка
bool("0")     # True    ← СТРОКА "0" — это True! (она не пустая)
bool([])      # False   ← пустой список
bool([0])     # True    ← список с элементом (даже если элемент — 0)
bool(None)    # False
```

> **Ловушка для QA:** `bool("False")` → `True`, потому что строка не пустая!

---

### `list(x)`, `tuple(x)`, `set(x)` — перевод коллекций

```python
list("abc")           # ['a', 'b', 'c']   ← строка → список символов
list((1, 2, 3))       # [1, 2, 3]         ← кортеж → список
list({1, 2, 3})       # [1, 2, 3]         ← множество → список (порядок непредсказуем)
list(range(5))        # [0, 1, 2, 3, 4]   ← range → список

tuple([1, 2, 3])      # (1, 2, 3)
set([1, 2, 2, 3])     # {1, 2, 3}         ← дубликаты удаляются
```

---

### `dict(x)` — создание словаря

```python
# Из списка пар
dict([("a", 1), ("b", 2)])    # {'a': 1, 'b': 2}

# Из ключевых аргументов
dict(name="Alice", age=30)    # {'name': 'Alice', 'age': 30}

# Из zip двух списков
keys = ["id", "name", "status"]
values = [1, "Alice", "active"]
dict(zip(keys, values))       # {'id': 1, 'name': 'Alice', 'status': 'active'}
```

---

## 2. Числовые функции

### `abs(x)` — абсолютное значение

```python
abs(-5)     # 5
abs(5)      # 5
abs(-3.14)  # 3.14

# В тестах: проверить погрешность
assert abs(actual - expected) < 0.001
```

---

### `round(x, digits)` — округление

```python
round(3.7)       # 4     ← без второго аргумента → до целого
round(3.14159, 2)  # 3.14
round(2.5)       # 2     ← банковское округление: к ближайшему чётному!
round(3.5)       # 4

# Проверка в тестах:
price = 1234.5678
assert round(price, 2) == 1234.57
```

---

### `min(...)`, `max(...)` — минимум и максимум

```python
min(3, 1, 4, 1, 5)       # 1
max(3, 1, 4, 1, 5)       # 5

min([3, 1, 4])            # 1  ← принимает список
max([3, 1, 4])            # 4

# Ключевая функция для сложных объектов:
users = [{"name": "Bob", "age": 30}, {"name": "Alice", "age": 25}]
youngest = min(users, key=lambda u: u["age"])  # {"name": "Alice", "age": 25}
oldest   = max(users, key=lambda u: u["age"])  # {"name": "Bob",   "age": 30}

# С дефолтным значением (если список пустой):
min([], default=0)   # 0  ← без default выбросил бы ValueError
```

---

### `sum(iterable, start=0)` — сумма

```python
sum([1, 2, 3, 4, 5])        # 15
sum([10, 20], 100)           # 130  ← start прибавляется к сумме
sum([])                      # 0    ← пустой список — 0

# Классическая задача: сумма только чётных
numbers = [1, 2, 3, 4, 5, 6]
total_even = sum(n for n in numbers if n % 2 == 0)  # 12
```

---

### `pow(base, exp, mod=None)` — степень

```python
pow(2, 10)       # 1024     ← то же, что 2 ** 10
pow(2, 10, 100)  # 24       ← (2 ** 10) % 100 — быстрее для больших чисел
```

---

## 3. Функции для последовательностей

### `len(x)` — длина (число элементов)

```python
len("hello")          # 5  — символов в строке
len([1, 2, 3])        # 3  — элементов в списке
len({"a": 1, "b": 2}) # 2  — пар в словаре
len((1, 2))           # 2  — элементов в кортеже
len(set())            # 0  — пустое множество

# ❌ Частая ошибка: s.len() — такого метода нет!
# ✅ Правильно: len(s)

# В тестах:
assert len(response.json()["items"]) == 10
```

---

### `range(stop)` / `range(start, stop, step)` — диапазон чисел

```python
range(5)           # 0, 1, 2, 3, 4
range(1, 6)        # 1, 2, 3, 4, 5
range(0, 10, 2)    # 0, 2, 4, 6, 8    ← шаг 2
range(10, 0, -1)   # 10, 9, 8, ..., 1  ← обратный порядок

# Конвертация в список:
list(range(5))     # [0, 1, 2, 3, 4]

# В тестах — параметризованные ID:
ids = list(range(1, 6))    # [1, 2, 3, 4, 5]
```

---

### `enumerate(iterable, start=0)` — индекс + элемент

Самый питонический способ получить и индекс, и значение в цикле.

```python
fruits = ["apple", "banana", "cherry"]

for i, fruit in enumerate(fruits):
    print(f"{i}: {fruit}")
# 0: apple
# 1: banana
# 2: cherry

# С нестандартным стартом:
for i, fruit in enumerate(fruits, start=1):
    print(f"{i}. {fruit}")
# 1. apple
# 2. banana
# 3. cherry

# Создание словаря из списка:
index_map = {fruit: i for i, fruit in enumerate(fruits)}
# {'apple': 0, 'banana': 1, 'cherry': 2}
```

> **В тестах:** вместо `for i in range(len(items)): items[i]` используй `for i, item in enumerate(items)`.

---

### `zip(*iterables)` — объединение нескольких списков попарно

```python
keys   = ["id", "name", "status"]
values = [1, "Alice", "active"]

pairs = list(zip(keys, values))
# [('id', 1), ('name', 'Alice'), ('status', 'active')]

# Создание словаря из двух списков:
d = dict(zip(keys, values))
# {'id': 1, 'name': 'Alice', 'status': 'active'}

# Проход по двум спискам одновременно:
expected = [200, 201, 404]
actual   = [200, 201, 400]

for exp, act in zip(expected, actual):
    print(f"expected={exp}, actual={act}, ok={exp == act}")

# Zip обрезает по наименьшему — если нужно сохранить все, используй itertools.zip_longest
```

---

### `sorted(iterable, key=None, reverse=False)` — отсортированный список

```python
numbers = [3, 1, 4, 1, 5, 9, 2]
sorted(numbers)              # [1, 1, 2, 3, 4, 5, 9]  ← новый список
sorted(numbers, reverse=True)  # [9, 5, 4, 3, 2, 1, 1]

# Сортировка по ключу:
users = [
    {"name": "Bob",   "age": 30},
    {"name": "Alice", "age": 25},
    {"name": "Carol", "age": 35},
]
sorted(users, key=lambda u: u["age"])
# [{'name': 'Alice', 'age': 25}, {'name': 'Bob', 'age': 30}, {'name': 'Carol', 'age': 35}]

# Сортировка строк без учёта регистра:
words = ["Banana", "apple", "Cherry"]
sorted(words, key=str.lower)   # ['apple', 'Banana', 'Cherry']

# ❌ list.sort() изменяет список in-place и возвращает None
# ✅ sorted() возвращает НОВЫЙ список — не трогает оригинал
```

---

### `reversed(sequence)` — обратный порядок

```python
nums = [1, 2, 3, 4, 5]
list(reversed(nums))   # [5, 4, 3, 2, 1]

# Для строки — нужен join:
s = "hello"
"".join(reversed(s))   # "olleh"   (или s[::-1])
```

---

## 4. Функции проверки (any / all)

### `any(iterable)` — хотя бы один True?

```python
any([False, False, True])   # True
any([False, False, False])  # False
any([])                     # False  ← пустой итерируемый объект

# Проверка наличия ошибок:
errors = ["", "field required", "", "too short"]
has_errors = any(errors)    # True  (непустые строки — truthy)

# Проверка наличия элемента по условию:
users = [{"active": False}, {"active": True}, {"active": False}]
has_active = any(u["active"] for u in users)  # True
```

---

### `all(iterable)` — все True?

```python
all([True, True, True])    # True
all([True, False, True])   # False
all([])                    # True  ← пустой итерируемый объект — True!

# Проверка, что все поля заполнены:
required = ["name", "email", "password"]
data = {"name": "Alice", "email": "a@b.com", "password": "123"}
all_present = all(field in data for field in required)  # True

# Проверка статус кодов:
responses = [200, 200, 201, 200]
all_success = all(r in (200, 201) for r in responses)  # True
```

---

## 5. Инспекция типов

### `type(x)` — тип объекта

```python
type(42)         # <class 'int'>
type("hello")    # <class 'str'>
type([1, 2])     # <class 'list'>
type(None)       # <class 'NoneType'>

# Проверка типа (точная — не рекомендуется):
type(42) == int       # True
type(42) == float     # False

# ❌ В production используй isinstance, не type ==
```

---

### `isinstance(x, type)` — является ли объект экземпляром типа?

```python
isinstance(42, int)           # True
isinstance(42, (int, float))  # True  ← проверка по нескольким типам сразу
isinstance(True, int)         # True  ← bool является подклассом int!
isinstance("hi", str)         # True
isinstance(None, type(None))  # True

# В тестах:
response_data = {"id": 1, "name": "Alice"}
assert isinstance(response_data, dict)
assert isinstance(response_data["id"], int)

# Гибкая функция с проверкой:
def process(value: int | str) -> str:
    if isinstance(value, int):
        return f"number: {value}"
    return f"string: {value}"
```

---

## 6. Функциональные инструменты

### `map(function, iterable)` — применить функцию к каждому элементу

```python
numbers = ["1", "2", "3", "4"]

# Старый стиль:
result = list(map(int, numbers))   # [1, 2, 3, 4]

# То же через list comprehension (читабельнее):
result = [int(n) for n in numbers]   # [1, 2, 3, 4]

# С lambda:
doubles = list(map(lambda x: x * 2, [1, 2, 3]))   # [2, 4, 6]
```

> **Когда использовать `map`:** когда функция уже существует (например, `int`, `str`, `float`) и не нужно писать lambda. Для сложной логики — предпочти list comprehension.

---

### `filter(function, iterable)` — оставить только те, для которых функция вернула True

```python
numbers = [1, -2, 3, -4, 5, 0]

# Только положительные:
positives = list(filter(lambda x: x > 0, numbers))   # [1, 3, 5]

# То же через comprehension:
positives = [x for x in numbers if x > 0]   # [1, 3, 5]

# filter(None, iterable) — убрать все falsy значения (0, None, "", []):
mixed = [0, 1, None, 2, "", 3, False]
truthy = list(filter(None, mixed))   # [1, 2, 3]
```

---

## 7. Функции ввода-вывода

### `print(*args, sep=" ", end="\n")` — вывод

```python
print("Hello", "World")              # Hello World
print("Hello", "World", sep=", ")    # Hello, World
print("Loading", end="...")          # Loading... (без переноса строки)
print(f"Status: {200}")              # Status: 200

# Вывод нескольких значений для отладки:
x, y = 10, 20
print(f"{x=}, {y=}")   # x=10, y=20  (Python 3.8+)
```

---

### `input(prompt)` — ввод (в тестах почти не нужен)

```python
name = input("Enter name: ")   # Блокирует, ждёт ввода
# В pytest обычно не используется — вместо этого передают данные через параметры/фикстуры
```

---

## 8. Полная таблица встроенных функций

| Функция | Что делает | Пример |
|---------|-----------|--------|
| `int(x)` | → целое число | `int("42")` → `42` |
| `float(x)` | → число с точкой | `float("3.14")` → `3.14` |
| `str(x)` | → строка | `str(200)` → `"200"` |
| `bool(x)` | → True/False | `bool("")` → `False` |
| `list(x)` | → список | `list(range(3))` → `[0,1,2]` |
| `dict(x)` | → словарь | `dict(a=1)` → `{"a":1}` |
| `set(x)` | → множество | `set([1,1,2])` → `{1,2}` |
| `tuple(x)` | → кортеж | `tuple([1,2])` → `(1,2)` |
| `len(x)` | кол-во элементов | `len([1,2,3])` → `3` |
| `abs(x)` | абсолютное значение | `abs(-5)` → `5` |
| `round(x,n)` | округление | `round(3.14,1)` → `3.1` |
| `min(...)` | минимум | `min(3,1,2)` → `1` |
| `max(...)` | максимум | `max(3,1,2)` → `3` |
| `sum(x)` | сумма | `sum([1,2,3])` → `6` |
| `range(n)` | диапазон | `list(range(3))` → `[0,1,2]` |
| `enumerate(x)` | индекс + элемент | `list(enumerate(["a","b"]))` → `[(0,"a"),(1,"b")]` |
| `zip(a,b)` | пары элементов | `list(zip([1,2],["a","b"]))` → `[(1,"a"),(2,"b")]` |
| `sorted(x)` | сортировка | `sorted([3,1,2])` → `[1,2,3]` |
| `reversed(x)` | обратный порядок | `list(reversed([1,2,3]))` → `[3,2,1]` |
| `any(x)` | хотя бы один True | `any([False,True])` → `True` |
| `all(x)` | все True | `all([True,True])` → `True` |
| `map(f,x)` | f к каждому | `list(map(int,["1","2"]))` → `[1,2]` |
| `filter(f,x)` | оставить где f=True | `list(filter(None,[0,1,2]))` → `[1,2]` |
| `type(x)` | тип объекта | `type(42)` → `<class 'int'>` |
| `isinstance(x,t)` | является типом? | `isinstance(42,int)` → `True` |
| `print(...)` | вывод | `print("ok")` |

---

## Как это выглядит в pytest

### Тест парсинга смешанных данных

```python
import pytest


def parse_ints(raw: str) -> list[int]:
    """Парсит строку с числами и нечисловыми значениями, пропуская мусор."""
    result = []
    for part in raw.split(','):
        try:
            result.append(int(part.strip()))
        except ValueError:
            pass
    return result


def test_parse_ints_normal():
    assert parse_ints("10,20,30") == [10, 20, 30]


def test_parse_ints_skip_invalid():
    assert parse_ints("10,20,abc,30") == [10, 20, 30]


def test_parse_ints_empty_string():
    assert parse_ints("") == []


def test_parse_ints_all_invalid():
    assert parse_ints("abc,def,xyz") == []


@pytest.mark.parametrize("raw,expected", [
    ("1,2,3",       [1, 2, 3]),
    ("1, 2, 3",     [1, 2, 3]),  # пробелы после запятой
    ("10,abc,20",   [10, 20]),
    ("-5,0,5",      [-5, 0, 5]),
])
def test_parse_ints_variants(raw: str, expected: list[int]):
    assert parse_ints(raw) == expected
```

---

### Тест работы с коллекцией ответов API

```python
import pytest


def test_all_responses_successful():
    status_codes = [200, 201, 200, 204]
    assert all(code < 300 for code in status_codes)


def test_any_server_error():
    status_codes = [200, 500, 200]
    assert any(code >= 500 for code in status_codes)


def test_sorted_users_by_age():
    users = [
        {"name": "Bob",   "age": 30},
        {"name": "Alice", "age": 25},
        {"name": "Carol", "age": 35},
    ]
    sorted_users = sorted(users, key=lambda u: u["age"])
    assert sorted_users[0]["name"] == "Alice"
    assert sorted_users[-1]["name"] == "Carol"


def test_zip_keys_values():
    keys = ["status", "message", "code"]
    values = ["ok", "success", 200]
    result = dict(zip(keys, values))
    assert result == {"status": "ok", "message": "success", "code": 200}
```

---

## Edge-кейсы

| Ситуация | Что происходит | Решение |
|----------|----------------|---------|
| `int("3.14")` | `ValueError` — `int()` не понимает точку | `int(float("3.14"))` или `round(float("3.14"))` |
| `bool("False")` | `True` — строка не пустая | `"False".lower() == "true"` для строковых булевых |
| `round(2.5)` | `2` — банковское округление (к чётному) | `math.ceil(x - 0.5)` если нужно стандартное |
| `sum(["a","b"])` | `TypeError` | `"".join(["a","b"])` — для строк используй `join` |
| `max([])` | `ValueError` | `max([], default=0)` или проверяй `if lst` |
| `sorted(mixed)` | `TypeError` если разные типы | Убедись, что все элементы одного типа |
| `zip([1,2],[3])` | Обрезает по короткому: `[(1,3)]` | Используй `itertools.zip_longest` если нужно всё |
| `isinstance(True, int)` | `True` — `bool` является подклассом `int` | `type(x) is int` если нужна точная проверка |

---

## Вопрос на собесе

**Q: Как преобразовать список строк `["1","2","3"]` в список чисел?**

> Три способа: `[int(x) for x in lst]` (list comprehension, наиболее читаем), `list(map(int, lst))` (функциональный стиль), или цикл `for` с `append`. Для данных извне (где могут быть невалидные значения) — обязательно добавь `try/except ValueError`.

**Q: В чём разница между `sorted()` и `list.sort()`?**

> `sorted()` возвращает **новый** список, не трогая оригинал — безопасно. `list.sort()` сортирует список **на месте** (in-place) и возвращает `None`. Ошибка: `result = my_list.sort()` — `result` будет `None`.

**Q: Когда `all([])` возвращает `True`?**

> Всегда — пустая коллекция считается «все условия выполнены» (вакуумная истина). Аналогично, `any([])` → `False`. Нужно учитывать при проверке пустых списков ответов.

**Q: Чем `type(x) == int` отличается от `isinstance(x, int)`?**

> `isinstance` учитывает наследование: `isinstance(True, int)` → `True`, потому что `bool` — подкласс `int`. `type(True) == int` → `False`. В большинстве случаев нужен `isinstance`.
