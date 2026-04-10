# Playwright — локаторы

> **Зачем автотестеру:** Локаторы — основа любого UI-теста. Playwright предлагает user-facing локаторы (`get_by_role`, `get_by_text` и др.), которые устойчивее к изменениям вёрстки чем XPath или CSS-селекторы.

---

## Иерархия локаторов (от лучшего к худшему)

```
get_by_role()         ← рекомендован (семантика HTML)
get_by_label()        ← для полей форм (связан с <label>)
get_by_placeholder()  ← для input с placeholder
get_by_text()         ← для поиска по тексту
get_by_alt_text()     ← для изображений
get_by_title()        ← для элементов с title-атрибутом
get_by_test_id()      ← для data-testid атрибутов
locator("css")        ← CSS-селектор (запасной вариант)
locator("xpath=...")  ← XPath (последний резерв)
```

---

## get_by_role — рекомендованный способ

Основан на ARIA-роли элемента. Самый устойчивый к изменениям.

```python
from playwright.sync_api import Page


def test_roles(page: Page) -> None:
    page.goto("https://example.com")

    # Кнопки
    page.get_by_role("button", name="Войти").click()
    page.get_by_role("button", name="Добавить в корзину").click()

    # Ссылки
    page.get_by_role("link", name="Каталог").click()

    # Заголовки
    heading = page.get_by_role("heading", name="Оформление заказа")

    # Чекбоксы
    page.get_by_role("checkbox", name="Согласен с условиями").check()

    # Поля ввода
    page.get_by_role("textbox", name="Email").fill("user@example.com")

    # Элементы списка
    page.get_by_role("listitem").filter(has_text="iPhone 15").click()

    # Диалоговые окна
    dialog = page.get_by_role("dialog")

    # exact=True — точное совпадение
    page.get_by_role("button", name="OK", exact=True).click()
```

### Основные ARIA-роли

| Роль | HTML-элементы |
|------|---------------|
| `button` | `<button>`, `<input type="button">` |
| `link` | `<a href="...">` |
| `textbox` | `<input type="text">`, `<textarea>` |
| `checkbox` | `<input type="checkbox">` |
| `radio` | `<input type="radio">` |
| `combobox` | `<select>`, `<input>` с `role="combobox"` |
| `heading` | `<h1>` — `<h6>` |
| `img` | `<img>` |
| `list` | `<ul>`, `<ol>` |
| `listitem` | `<li>` |
| `table` | `<table>` |
| `row` | `<tr>` |
| `cell` | `<td>`, `<th>` |
| `dialog` | `<dialog>`, модальные окна |
| `navigation` | `<nav>` |
| `main` | `<main>` |

---

## get_by_label — для форм

```python
def test_form(page: Page) -> None:
    page.goto("https://example.com/register")

    # Находит <input> связанный с <label>Имя</label>
    page.get_by_label("Имя").fill("Иван")
    page.get_by_label("Email").fill("ivan@example.com")
    page.get_by_label("Пароль").fill("SecurePass123")
    page.get_by_label("Дата рождения").fill("1990-01-15")

    # exact=False — частичное совпадение (по умолчанию)
    page.get_by_label("Номер телефона").fill("+79001234567")
```

---

## get_by_placeholder

```python
def test_placeholder(page: Page) -> None:
    # <input placeholder="Введите email...">
    page.get_by_placeholder("Введите email...").fill("user@example.com")
    page.get_by_placeholder("Поиск товаров").fill("ноутбук")
```

---

## get_by_text

```python
def test_text(page: Page) -> None:
    # Точное совпадение
    page.get_by_text("Войти", exact=True).click()

    # Частичное совпадение (по умолчанию)
    page.get_by_text("Добавить").click()

    # Проверка наличия текста на странице
    assert page.get_by_text("Заказ оформлен").is_visible()
    assert page.get_by_text("Товар добавлен в корзину").is_visible()
```

---

## get_by_test_id — data-testid

Самый стабильный способ при наличии договорённостей с разработчиками.

```html
<!-- В HTML разработчик добавляет атрибут -->
<button data-testid="submit-order-btn">Оформить заказ</button>
<div data-testid="cart-total">1 299 ₽</div>
```

```python
def test_testid(page: Page) -> None:
    page.get_by_test_id("submit-order-btn").click()
    total = page.get_by_test_id("cart-total").inner_text()
    assert "1 299" in total
```

---

## CSS-локаторы

```python
def test_css(page: Page) -> None:
    # По классу
    page.locator(".btn-primary").click()

    # По id
    page.locator("#submit-btn").click()

    # По атрибуту
    page.locator("[data-id='123']").click()
    page.locator("[aria-label='Закрыть']").click()

    # Вложенность
    page.locator(".cart-item .price").inner_text()

    # Nth-child
    page.locator("table tr:nth-child(2) td").first.inner_text()

    # :has — контейнер содержащий дочерний элемент
    page.locator(".product-card:has(.sale-badge)").first.click()
```

---

## XPath-локаторы (крайний случай)

```python
def test_xpath(page: Page) -> None:
    # Абсолютный XPath (хрупкий, избегать)
    page.locator("xpath=//html/body/div/button")

    # Относительный XPath (лучше)
    page.locator("xpath=//button[text()='Войти']")
    page.locator("xpath=//input[@name='email']")
    page.locator("xpath=//div[@class='modal']//button[contains(text(), 'OK')]")
```

---

## Фильтрация и уточнение локаторов

```python
def test_filtering(page: Page) -> None:
    items = page.get_by_role("listitem")

    # filter() — отфильтровать по тексту или вложенному локатору
    iphone = items.filter(has_text="iPhone 15")
    iphone.get_by_role("button", name="Купить").click()

    # filter с has — содержит элемент
    items.filter(has=page.locator(".sale-badge")).first.click()

    # nth() — выбрать по индексу (0-based)
    page.get_by_role("listitem").nth(0).click()  # первый
    page.get_by_role("listitem").nth(-1).click() # последний

    # first / last
    page.get_by_role("listitem").first.click()
    page.get_by_role("listitem").last.click()

    # all() — получить все совпадения как список
    products = page.get_by_role("listitem").all()
    for product in products:
        print(product.inner_text())
```

---

## Цепочки локаторов

```python
def test_chaining(page: Page) -> None:
    # Локатор внутри другого локатора
    cart = page.locator(".shopping-cart")
    cart.get_by_role("button", name="Удалить").first.click()

    # Поиск в пределах элемента
    form = page.get_by_role("form", name="Регистрация")
    form.get_by_label("Email").fill("test@example.com")
    form.get_by_role("button", name="Зарегистрироваться").click()

    # Несколько уровней вложенности
    modal = page.get_by_role("dialog")
    modal.get_by_role("heading")  # заголовок модалки
    modal.get_by_role("button", name="Подтвердить").click()
```

---

## Работа с несколькими элементами

```python
def test_multiple_elements(page: Page) -> None:
    page.goto("https://example.com/catalog")

    # Подсчёт элементов
    count = page.get_by_role("listitem").count()
    assert count > 0

    # Проверка всех чекбоксов
    checkboxes = page.get_by_role("checkbox").all()
    for checkbox in checkboxes:
        checkbox.check()

    # Получить все тексты
    prices = page.locator(".price").all_inner_texts()
    assert all("₽" in price for price in prices)
```

---

## Edge-кейсы

| Ситуация | Проблема | Решение |
|----------|----------|---------|
| Несколько элементов совпадают | `locator.click() → StrictModeViolation` | Уточнить локатор, использовать `.first` или `.nth()` |
| Элемент в Shadow DOM | CSS/XPath не проходит сквозь shadow root | Playwright автоматически пронизывает Shadow DOM |
| Динамический текст | `get_by_text` не находит | Использовать `has_text` с частичным совпадением |
| Элемент внутри iframe | `page.locator` не видит | `frame = page.frame_locator("iframe")` |
| Нет data-testid | Зависимость от вёрстки | Договориться с разработчиками о `data-testid` |

---

## Вопрос на собесе

**Q: Какой локатор предпочтительнее — XPath или get_by_role?**

> `get_by_role` — предпочтительнее. Он основан на семантике HTML и ARIA, не ломается при изменении вёрстки, и отражает то, как пользователь воспринимает элемент. XPath — последний резерв, когда нет других вариантов.

**Q: Что такое StrictModeViolation в Playwright?**

> Playwright бросает `StrictModeViolation`, когда локатор находит несколько элементов, а вы ожидаете один (например при `.click()`). Нужно уточнить локатор или использовать `.first`, `.nth()`, `.filter()`.
