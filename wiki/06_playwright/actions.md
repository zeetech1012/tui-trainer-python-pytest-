# Playwright — действия

> **Зачем автотестеру:** Действия — это имитация пользовательского поведения: клики, ввод текста, навигация, загрузка файлов. Playwright перед каждым действием автоматически ждёт, что элемент будет видим и интерактивен (auto-wait).

---

## Навигация

```python
from playwright.sync_api import Page


def test_navigation(page: Page) -> None:
    # Перейти по URL
    page.goto("https://example.com")
    page.goto("https://example.com/catalog?category=phones")

    # Ожидание загрузки страницы
    page.goto("https://example.com", wait_until="networkidle")
    page.goto("https://example.com", wait_until="domcontentloaded")
    page.goto("https://example.com", wait_until="load")

    # Назад / вперёд
    page.go_back()
    page.go_forward()

    # Обновить страницу
    page.reload()

    # Текущий URL
    current_url = page.url
    assert "/dashboard" in current_url
```

---

## Клики

```python
def test_clicks(page: Page) -> None:
    # Обычный клик
    page.get_by_role("button", name="Войти").click()

    # Двойной клик
    page.get_by_role("cell").first.dbl_click()

    # Правый клик (контекстное меню)
    page.get_by_text("Файл").click(button="right")

    # Клик с зажатой клавишей
    page.get_by_text("Товар 1").click(modifiers=["Shift"])  # выделить диапазон
    page.get_by_text("Товар 2").click(modifiers=["Control"])  # добавить к выделению

    # Клик по координатам относительно элемента
    page.get_by_role("canvas").click(position={"x": 100, "y": 200})

    # Принудительный клик (игнорирует перекрытие)
    page.locator(".overlay-covered-btn").click(force=True)

    # Hover — навести мышь
    page.get_by_text("Категории").hover()
    page.get_by_role("menuitem", name="Смартфоны").click()

    # Tap — для touch-устройств
    page.get_by_role("button", name="OK").tap()
```

---

## Ввод текста

```python
def test_input(page: Page) -> None:
    # fill — очищает поле и вводит текст (основной способ)
    page.get_by_label("Email").fill("user@example.com")

    # type — имитирует нажатие каждой клавиши (с задержкой)
    page.get_by_label("Пароль").type("SecretPass123", delay=50)

    # clear — очистить поле
    page.get_by_label("Поиск").clear()

    # press — нажать клавишу
    page.get_by_label("Поиск").fill("iPhone")
    page.get_by_label("Поиск").press("Enter")

    # press комбинации клавиш
    page.keyboard.press("Control+a")  # выделить всё
    page.keyboard.press("Control+c")  # копировать
    page.keyboard.press("Escape")     # закрыть
    page.keyboard.press("Tab")        # следующее поле
    page.keyboard.press("ArrowDown")  # стрелка вниз

    # Ввод символа
    page.keyboard.type("Hello, World!")

    # press_sequentially — вводит посимвольно (для динамических полей)
    page.get_by_label("Код").press_sequentially("1234", delay=100)
```

---

## Формы — select, checkbox, radio

```python
def test_forms(page: Page) -> None:
    page.goto("https://example.com/order")

    # Select dropdown
    page.get_by_label("Город доставки").select_option("Москва")
    page.get_by_label("Количество").select_option(value="3")
    page.get_by_label("Размер").select_option(label="XL")
    page.get_by_label("Теги").select_option(["red", "blue"])  # multiple

    # Checkbox
    page.get_by_label("Согласен с условиями").check()
    page.get_by_label("Подписка на рассылку").uncheck()
    is_checked = page.get_by_label("Запомнить меня").is_checked()

    # Radio button
    page.get_by_label("Курьером").check()
    page.get_by_role("radio", name="Самовывоз").check()
```

---

## Загрузка файлов

```python
def test_file_upload(page: Page) -> None:
    page.goto("https://example.com/upload")

    # Один файл
    page.get_by_label("Загрузить файл").set_input_files("/path/to/file.pdf")

    # Несколько файлов
    page.get_by_label("Фото товара").set_input_files([
        "/path/to/photo1.jpg",
        "/path/to/photo2.jpg",
    ])

    # Загрузка через диалог файла
    with page.expect_file_chooser() as fc_info:
        page.get_by_text("Выбрать файл").click()
    file_chooser = fc_info.value
    file_chooser.set_files("/path/to/file.pdf")

    # Очистить файл
    page.get_by_label("Аватар").set_input_files([])
```

---

## Скачивание файлов

```python
def test_download(page: Page) -> None:
    page.goto("https://example.com/reports")

    # Ожидаем скачивание файла
    with page.expect_download() as download_info:
        page.get_by_role("button", name="Скачать отчёт").click()

    download = download_info.value

    # Сохранить файл
    download.save_as("/tmp/report.csv")

    # Имя файла
    assert download.suggested_filename == "report.csv"
```

---

## Скриншоты

```python
def test_screenshots(page: Page) -> None:
    page.goto("https://example.com")

    # Скриншот всей страницы
    page.screenshot(path="screenshots/full_page.png", full_page=True)

    # Скриншот конкретного элемента
    page.get_by_role("dialog").screenshot(path="screenshots/modal.png")

    # Скриншот в байтах (для pytest-сравнения)
    screenshot_bytes = page.screenshot()

    # С маскировкой конфиденциальных данных
    page.screenshot(
        path="screenshots/masked.png",
        mask=[page.get_by_label("Пароль"), page.locator(".credit-card")],
    )
```

---

## Ожидания (Waits)

Playwright авто-ждёт элементы, но иногда нужно явное ожидание.

```python
def test_waits(page: Page) -> None:
    page.goto("https://example.com")

    # Ждать появления элемента (по умолчанию 30 сек)
    page.wait_for_selector(".loading-spinner", state="hidden")

    # Ждать URL (после редиректа)
    page.get_by_role("button", name="Войти").click()
    page.wait_for_url("**/dashboard**")

    # Ждать загрузки сети
    page.wait_for_load_state("networkidle")
    page.wait_for_load_state("domcontentloaded")

    # Ждать конкретный URL с timeout
    page.wait_for_url("https://example.com/success", timeout=10_000)

    # Ждать события (response, request, popup)
    with page.expect_response("**/api/users**") as response_info:
        page.get_by_role("button", name="Загрузить").click()
    response = response_info.value
    assert response.status == 200

    # Ждать popup (новое окно)
    with page.expect_popup() as popup_info:
        page.get_by_role("link", name="Открыть в новой вкладке").click()
    popup = popup_info.value
    popup.wait_for_load_state()
    assert "detail" in popup.url
```

---

## Диалоги (alert, confirm, prompt)

```python
def test_dialogs(page: Page) -> None:
    # Обработать alert — нажать OK
    page.on("dialog", lambda dialog: dialog.accept())
    page.get_by_role("button", name="Удалить").click()

    # Обработать confirm — нажать Отмена
    page.on("dialog", lambda dialog: dialog.dismiss())
    page.get_by_role("button", name="Очистить корзину").click()

    # Обработать prompt — ввести текст
    page.on("dialog", lambda dialog: dialog.accept("Новое имя"))
    page.get_by_role("button", name="Переименовать").click()

    # Проверить текст диалога
    def handle_dialog(dialog):
        assert dialog.message == "Вы уверены, что хотите удалить?"
        dialog.accept()

    page.on("dialog", handle_dialog)
```

---

## Перехват сетевых запросов

```python
def test_network(page: Page) -> None:
    # Замокировать API-ответ
    page.route(
        "**/api/products",
        lambda route: route.fulfill(
            status=200,
            content_type="application/json",
            body='[{"id": 1, "name": "iPhone 15", "price": 89999}]',
        ),
    )
    page.goto("https://example.com/catalog")
    assert page.get_by_text("iPhone 15").is_visible()

    # Заблокировать запросы (например, аналитику)
    page.route("**/*.{png,jpg,gif}", lambda route: route.abort())

    # Изменить запрос
    def modify_request(route):
        headers = {**route.request.headers, "X-Custom-Header": "test"}
        route.continue_(headers=headers)

    page.route("**/api/**", modify_request)
```

---

## Edge-кейсы

| Ситуация | Проблема | Решение |
|----------|----------|---------|
| `fill()` не работает | Кастомный input без стандартного behaviour | Попробовать `type()` или `press_sequentially()` |
| Клик не срабатывает | Элемент перекрыт другим | Прокрутить к элементу или `click(force=True)` |
| Форма отправляется до заполнения | Race condition | `page.wait_for_load_state()` перед следующим шагом |
| `TimeoutError` при ожидании | Элемент не появился | Увеличить `timeout=60_000`, проверить локатор |
| Диалог блокирует тест | Alert не обработан | Регистрировать `page.on("dialog", ...)` ДО действия |

---

## Вопрос на собесе

**Q: Чем отличается `fill()` от `type()` в Playwright?**

> `fill()` — сначала очищает поле, затем устанавливает значение через `input.value`. Быстрый и надёжный способ. `type()` — имитирует нажатие каждой клавиши с задержкой. Используется для полей, которые реагируют на keyboard-события (например автодополнение).

**Q: Как Playwright ждёт элементы?**

> Playwright реализует auto-wait: перед каждым действием он ожидает, что элемент существует в DOM, видим, enabled, и stable (не анимируется). Это устраняет необходимость в `time.sleep()` или явных `WebDriverWait` как в Selenium.
