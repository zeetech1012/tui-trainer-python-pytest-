# Live coding по массивам: list / tuple / dict / срезы

## Для чего это на собеседовании

Задачи на массивы и словари — самый частый формат live coding для junior/middle.
Обычно проверяют:
- умеешь ли быстро выбрать структуру данных;
- видишь ли edge-кейсы;
- пишешь ли читаемый код с type hints.

---

## 1) Срезы: база, которую спрашивают первой

```python
items = [10, 20, 30, 40, 50]
items[:2]     # [10, 20]
items[2:]     # [30, 40, 50]
items[1:4]    # [20, 30, 40]
items[::2]    # [10, 30, 50]
items[::-1]   # [50, 40, 30, 20, 10]
```

Важное правило: `stop` не включается.

---

## 2) Перебор массива

```python
for value in items:
    ...

for idx, value in enumerate(items):
    ...
```

Если нужен индекс — почти всегда `enumerate`, а не `range(len(...))`.

---

## 3) Частые шаблоны задач

### Удалить дубликаты с сохранением порядка

```python
def dedup(items: list[int]) -> list[int]:
    seen = set()
    result = []
    for x in items:
        if x not in seen:
            seen.add(x)
            result.append(x)
    return result
```

### Повернуть массив на k

```python
def rotate_right(items: list[int], k: int) -> list[int]:
    if not items:
        return []
    k %= len(items)
    return items[-k:] + items[:-k] if k else items[:]
```

### Найти все индексы target

```python
def find_all_indices(items: list[int], target: int) -> list[int]:
    return [i for i, v in enumerate(items) if v == target]
```

---

## 4) dict-паттерны

### Безопасное чтение

```python
name = data.get("name", "unknown")
```

### Группировка по значению

```python
def invert_dict_grouped(data: dict[str, str]) -> dict[str, list[str]]:
    result: dict[str, list[str]] = {}
    for key, value in data.items():
        result.setdefault(value, []).append(key)
    return result
```

---

## 5) tuple-паттерны

```python
point = (10, 20)
x, y = point
```

Tuple удобно использовать для неизменяемых пар значений.

---

## 6) Edge-кейсы (проговаривай вслух)

Перед кодом всегда проговори:
1. Пустой список
2. Один элемент
3. Повторы / дубликаты
4. Нулевой или отрицательный параметр (`k`, `n`, `size`)
5. Большие значения параметров (`k > len(items)`)

---

## 7) Мини-чеклист live coding

- Выбрал структуру данных (`list/set/dict`) и объяснил почему?
- Оценил сложность (обычно O(n))?
- Добавил type hints?
- Учел edge-кейсы?
- Код читаемый и без лишней вложенности?
