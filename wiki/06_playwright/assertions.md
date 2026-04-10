# Playwright — проверки (Assertions)

> **Зачем автотестеру:** Playwright предоставляет `expect()` — умные проверки с автоматическим ожиданием. В отличие от обычного `assert`, `expect()` ждёт до 5 секунд, пока условие не выполнится. Это устраняет большинство `TimeoutError` и `flaky`-тестов.

---

## expect() vs assert

```python
from playwright.sync_api import Page, expect


# ❌ Обычный assert — падает мгновенно если элемент ещё не обновился
def test_bad(page: Page) -> None:
    page.get_by_role("button", name="Загрузить").click()
    assert page.locator(".result").inner_text() == "Данные загружены"  # может упасть


# ✅ expect() — ждёт до 5 секунд пока условие не выполнится
def test_good(page: Page) -> None:
    page.get_by_role("button", name="Загрузить").click()
    expect(page.locator(".result")).to_have_text("Данные загружены")  # надёжно
```

---

## Проверки видимости и состояния

```python
def test_visibility(page: Page) -> None:
    page.goto("https://example.com")

    # Элемент видим (в viewport и не скрыт)
    expect(page.get_by_role("heading", name="Главная")).to_be_visible()

    # Элемент скрыт (display:none, visibility:hidden, или вне viewport)
    expect(page.locator(".loading-spinner")).to_be_hidden()

    # Элемент есть в DOM (не обязательно видим)
    expect(page.locator("#modal")).to_be_attached()

    # Элемент активен (не disabled)
    expect(page.get_by_role("button", name="Оформить")).to_be_enabled()

    # Элемент неактивен (disabled)
    expect(page.get_by_role("button", name="Оформить")).to_be_disabled()

    # Чекбокс отмечен
    expect(page.get_by_label("Согласен")).to_be_checked()

    # Чекбокс не отмечен
    expect(page.get_by_label("Подписка")).not_to_be_checked()

    # Поле в фокусе
    page.get_by_label("Email").click()
    expect(page.get_by_label("Email")).to_be_focused()

    # Элемент доступен для редактирования
    expect(page.get_by_label("Имя")).to_be_editable()
```

---

## Проверки текста

```python
def test_text(page: Page) -> None:
    # Точное совпадение текста
    expect(page.get_by_role("heading")).to_have_text("Оформление заказа")

    # Содержит текст (частичное совпадение)
    expect(page.locator(".success-message")).to_contain_text("успешно")

    # Регулярное выражение
    import re
    expect(page.locator(".price")).to_have_text(re.compile(r"\d+ ₽"))
    expect(page.locator(".order-id")).to_contain_text(re.compile(r"#\d{6}"))

    # Несколько элементов — список текстов
    expect(page.get_by_role("listitem")).to_have_text([
        "iPhone 15",
        "Samsung Galaxy S24",
        "Xiaomi 14",
    ])

    # Значение поля ввода
    expect(page.get_by_label("Email")).to_have_value("user@example.com")

    # Значение пустое
    expect(page.get_by_label("Поиск")).to_be_empty()
```

---

## Проверки атрибутов и классов

```python
def test_attributes(page: Page) -> None:
    # Наличие атрибута с конкретным значением
    expect(page.get_by_role("link", name="Главная")).to_have_attribute(
        "href", "/"
    )
    expect(page.locator("img.logo")).to_have_attribute(
        "alt", "Логотип компании"
    )

    # Наличие CSS-класса
    expect(page.locator(".product-card").first).to_have_class(
        re.compile("featured")
    )

    # Конкретные CSS-свойства (вычисленные стили)
    expect(page.locator(".error-text")).to_have_css("color", "rgb(255, 0, 0)")
    expect(page.locator(".modal")).to_have_css("display", "block")

    # ID элемента
    expect(page.locator("[data-testid='submit-btn']")).to_have_id("submit-btn")
```

---

## Проверки страницы (URL, title)

```python
def test_page_state(page: Page) -> None:
    page.get_by_role("button", name="Войти").click()

    # URL после навигации
    expect(page).to_have_url("https://example.com/dashboard")
    expect(page).to_have_url(re.compile(r"/dashboard$"))
    expect(page).to_have_url(re.compile(r"example\.com"))

    # Заголовок вкладки
    expect(page).to_have_title("Личный кабинет — Example")
    expect(page).to_have_title(re.compile(r"Личный кабинет"))
```

---

## Проверки количества элементов

```python
def test_count(page: Page) -> None:
    page.goto("https://example.com/catalog")

    # Точное количество
    expect(page.get_by_role("listitem")).to_have_count(12)

    # Больше нуля — через обычный assert (expect не поддерживает > 0)
    count = page.get_by_role("listitem").count()
    assert count > 0, f"Expected products, got {count}"
```

---

## Инверсия — not_to_*

```python
def test_not(page: Page) -> None:
    # Любая проверка инвертируется через not_to_*
    expect(page.locator(".error")).not_to_be_visible()
    expect(page.get_by_role("button", name="Отправить")).not_to_be_disabled()
    expect(page.get_by_label("Email")).not_to_have_value("")
    expect(page.locator(".spinner")).not_to_be_attached()
    expect(page).not_to_have_url(re.compile(r"/error"))
```

---

## Soft Assertions — не прерывать тест при падении

```python
from playwright.sync_api import Page, expect


def test_soft_assertions(page: Page) -> None:
    page.goto("https://example.com/product/123")

    # expect.soft() — записывает ошибку, но не останавливает тест
    expect.soft(page.get_by_role("heading")).to_have_text("iPhone 15 Pro")
    expect.soft(page.locator(".price")).to_contain_text("₽")
    expect.soft(page.locator(".rating")).to_be_visible()
    expect.soft(page.get_by_role("button", name="В корзину")).to_be_enabled()

    # В конце теста — если были ошибки, тест упадёт со всеми накопленными
    # (происходит автоматически при завершении теста)
```

```python
# Полезно для проверки карточки товара целиком
def test_product_card_completeness(page: Page) -> None:
    page.goto("https://example.com/product/123")

    expect.soft(page.locator(".product-name")).to_be_visible()
    expect.soft(page.locator(".product-price")).to_be_visible()
    expect.soft(page.locator(".product-image")).to_be_visible()
    expect.soft(page.locator(".product-description")).not_to_be_empty()
    expect.soft(page.locator(".add-to-cart")).to_be_enabled()
    expect.soft(page.locator(".product-rating")).to_be_visible()
    # Все 6 проверок выполнятся, даже если первые падают
```

---

## Настройка timeout для expect

```python
def test_slow_page(page: Page) -> None:
    page.goto("https://example.com/heavy-page")

    # Увеличить timeout для конкретной проверки (по умолчанию 5000 мс)
    expect(page.locator(".chart")).to_be_visible(timeout=15_000)

    # Уменьшить timeout для быстрой проверки
    expect(page.locator(".error")).not_to_be_visible(timeout=1_000)
```

```python
# conftest.py — глобальный timeout для всех expect
import pytest
from playwright.sync_api import Page


@pytest.fixture(autouse=True)
def set_expect_timeout(page: Page) -> None:
    page.set_default_timeout(10_000)  # 10 секунд для всех действий
```

---

## Комбинирование expect с pytest

```python
import pytest
from playwright.sync_api import Page, expect


class TestOrderFlow:
    def test_add_to_cart(self, authenticated_page: Page) -> None:
        page = authenticated_page
        page.goto("/catalog")

        # Playwright expect
        product = page.get_by_role("listitem").filter(has_text="iPhone 15")
        product.get_by_role("button", name="В корзину").click()

        # Проверка уведомления
        expect(page.get_by_role("alert")).to_contain_text("Товар добавлен")
        expect(page.get_by_role("alert")).to_be_visible()

    def test_checkout(self, authenticated_page: Page) -> None:
        page = authenticated_page
        page.goto("/cart")

        expect(page.get_by_role("heading", name="Корзина")).to_be_visible()

        # Проверить что есть хотя бы один товар
        count = page.get_by_role("listitem").count()
        assert count > 0, "Корзина пуста"  # обычный pytest assert

        page.get_by_role("button", name="Оформить заказ").click()
        expect(page).to_have_url(re.compile(r"/checkout"))


@pytest.mark.parametrize("product_name", [
    "iPhone 15 Pro",
    "Samsung Galaxy S24",
    "AirPods Pro",
])
def test_product_page_has_buy_button(page: Page, product_name: str) -> None:
    page.goto(f"/search?q={product_name}")
    page.get_by_text(product_name).first.click()
    expect(page.get_by_role("button", name="Купить")).to_be_enabled()
```

---

## Визуальные проверки (скриншот-тестирование)

```python
# pip install pytest-playwright-snapshot
def test_visual_regression(page: Page) -> None:
    page.goto("https://example.com/catalog")

    # Первый запуск создаёт эталонный скриншот
    # Последующие — сравнивают с эталоном
    expect(page).to_have_screenshot("catalog-page.png")

    # Только конкретный элемент
    expect(page.get_by_role("navigation")).to_have_screenshot("nav.png")

    # С порогом допустимых отличий
    expect(page).to_have_screenshot(
        "catalog-page.png",
        max_diff_pixels=100,
    )
```

---

## Шпаргалка — все проверки

| Проверка | Описание |
|----------|----------|
| `to_be_visible()` | Элемент виден на странице |
| `to_be_hidden()` | Элемент скрыт |
| `to_be_enabled()` | Элемент активен |
| `to_be_disabled()` | Элемент неактивен |
| `to_be_checked()` | Чекбокс/radio отмечен |
| `to_be_focused()` | Элемент в фокусе |
| `to_be_empty()` | Поле ввода пустое |
| `to_be_editable()` | Поле доступно для редактирования |
| `to_be_attached()` | Элемент существует в DOM |
| `to_have_text(str)` | Точный текст элемента |
| `to_contain_text(str)` | Элемент содержит текст |
| `to_have_value(str)` | Значение поля ввода |
| `to_have_attribute(name, value)` | Атрибут с значением |
| `to_have_class(cls)` | CSS-класс |
| `to_have_css(prop, value)` | CSS-свойство |
| `to_have_count(n)` | Количество элементов |
| `to_have_url(url)` | URL страницы |
| `to_have_title(title)` | Заголовок вкладки |
| `to_have_screenshot(name)` | Визуальное совпадение |

---

## Edge-кейсы

| Ситуация | Проблема | Решение |
|----------|----------|---------|
| `expect` зависает | Элемент никогда не появляется | Уточнить локатор, уменьшить timeout |
| Soft assert не фиксирует | Не используется `expect.soft` | Заменить `expect()` на `expect.soft()` |
| Текст с пробелами | `to_have_text` не совпадает | Trim или regex `re.compile(r"\s*текст\s*")` |
| `to_have_count(0)` мгновенно | Элементы ещё грузятся | Сначала ждать загрузки, потом проверять count |

---

## Вопрос на собесе

**Q: В чём разница между `expect().to_be_visible()` и `locator.is_visible()`?**

> `expect().to_be_visible()` — это assertion с auto-wait: ждёт до 5 секунд пока элемент не станет видимым, и падает с понятным сообщением. `locator.is_visible()` — моментально возвращает `bool` без ожидания. Используй `expect()` в тестах, `is_visible()` — в условиях (if).

**Q: Что такое Soft Assertions и когда их использовать?**

> Soft assertions (`expect.soft`) позволяют продолжить выполнение теста после падения проверки. Все ошибки собираются и выводятся в конце. Полезно при проверке UI-карточки (много независимых полей), где хочется видеть все проблемы за один прогон, а не падать на первом же.
