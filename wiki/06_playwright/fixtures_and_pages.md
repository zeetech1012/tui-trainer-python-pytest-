# Playwright — Page Object и фикстуры

> **Зачем автотестеру:** Page Object Model (POM) — стандарт структуры UI-тестов. Разделяет логику навигации/взаимодействия (Page Objects) от логики проверок (тесты). Делает код читаемым, переиспользуемым и устойчивым к изменениям вёрстки.

---

## Что такое Page Object

```
Без POM:                        С POM:
test_login.py                   tests/test_login.py
  page.goto("/login")             login_page.open()
  page.locator("#email")          login_page.fill_credentials(email, password)
    .fill("user@example.com")     login_page.submit()
  page.locator("#password")       assert dashboard_page.is_loaded()
    .fill("secret")
  page.locator("[type=submit]")
    .click()
  page.wait_for_url("/dashboard")
```

Page Object — класс, инкапсулирующий взаимодействие с конкретной страницей.

---

## Базовый Page Object

```python
# pages/login_page.py
from playwright.sync_api import Page, expect


class LoginPage:
    URL = "/login"

    def __init__(self, page: Page) -> None:
        self.page = page
        # Локаторы — атрибуты класса
        self.email_input = page.get_by_label("Email")
        self.password_input = page.get_by_label("Пароль")
        self.submit_button = page.get_by_role("button", name="Войти")
        self.error_message = page.get_by_role("alert")

    def open(self) -> "LoginPage":
        self.page.goto(self.URL)
        return self

    def fill_email(self, email: str) -> "LoginPage":
        self.email_input.fill(email)
        return self

    def fill_password(self, password: str) -> "LoginPage":
        self.password_input.fill(password)
        return self

    def submit(self) -> None:
        self.submit_button.click()

    def login(self, email: str, password: str) -> None:
        """Выполнить полный вход."""
        self.open()
        self.fill_email(email)
        self.fill_password(password)
        self.submit()

    def get_error_text(self) -> str:
        return self.error_message.inner_text()
```

```python
# pages/dashboard_page.py
from playwright.sync_api import Page, expect


class DashboardPage:
    def __init__(self, page: Page) -> None:
        self.page = page
        self.user_greeting = page.get_by_test_id("user-greeting")
        self.cart_icon = page.get_by_role("link", name="Корзина")
        self.catalog_link = page.get_by_role("link", name="Каталог")

    def is_loaded(self) -> bool:
        return self.user_greeting.is_visible()

    def get_greeting(self) -> str:
        return self.user_greeting.inner_text()

    def go_to_catalog(self) -> None:
        self.catalog_link.click()
        self.page.wait_for_url("**/catalog**")
```

---

## Тест с Page Object

```python
# tests/test_login.py
import pytest
from playwright.sync_api import Page

from pages.login_page import LoginPage
from pages.dashboard_page import DashboardPage


def test_login_success(page: Page) -> None:
    login_page = LoginPage(page)
    dashboard_page = DashboardPage(page)

    login_page.login("user@example.com", "secret123")
    page.wait_for_url("**/dashboard**")

    assert dashboard_page.is_loaded()
    assert "Привет" in dashboard_page.get_greeting()


def test_login_invalid_credentials(page: Page) -> None:
    login_page = LoginPage(page)

    login_page.login("user@example.com", "wrongpass")

    assert login_page.get_error_text() == "Неверный email или пароль"


def test_login_empty_email(page: Page) -> None:
    login_page = LoginPage(page)
    login_page.open()
    login_page.fill_password("secret123")
    login_page.submit()

    assert "Email обязателен" in login_page.get_error_text()
```

---

## Фикстуры для Playwright в conftest.py

```python
# conftest.py
import pytest
from playwright.sync_api import Page, BrowserContext

from pages.login_page import LoginPage
from pages.dashboard_page import DashboardPage


BASE_URL = "https://your-app.example.com"


# --- Конфигурация браузера ---

@pytest.fixture(scope="session")
def browser_context_args(browser_context_args: dict) -> dict:
    return {
        **browser_context_args,
        "base_url": BASE_URL,
        "viewport": {"width": 1920, "height": 1080},
        "locale": "ru-RU",
        "timezone_id": "Europe/Moscow",
        "ignore_https_errors": True,
    }


# --- Аутентификация ---

@pytest.fixture(scope="session")
def auth_state(browser, tmp_path_factory: pytest.TempPathFactory) -> str:
    """Авторизоваться один раз на сессию, сохранить state."""
    context = browser.new_context(base_url=BASE_URL)
    page = context.new_page()

    login_page = LoginPage(page)
    login_page.login("qa@example.com", "QaPassword123")
    page.wait_for_url("**/dashboard**")

    # Сохранить куки и localStorage
    state_path = str(tmp_path_factory.mktemp("auth") / "state.json")
    context.storage_state(path=state_path)
    context.close()
    return state_path


@pytest.fixture
def authenticated_context(browser, auth_state: str) -> BrowserContext:
    """Контекст с уже выполненным входом."""
    context = browser.new_context(
        base_url=BASE_URL,
        storage_state=auth_state,
    )
    yield context
    context.close()


@pytest.fixture
def authenticated_page(authenticated_context: BrowserContext) -> Page:
    """Страница с уже выполненным входом."""
    page = authenticated_context.new_page()
    yield page
    page.close()


# --- Page Object фикстуры ---

@pytest.fixture
def login_page(page: Page) -> LoginPage:
    return LoginPage(page)


@pytest.fixture
def dashboard_page(authenticated_page: Page) -> DashboardPage:
    authenticated_page.goto("/dashboard")
    return DashboardPage(authenticated_page)
```

---

## Тесты с фикстурами

```python
# tests/test_catalog.py
import pytest
from playwright.sync_api import Page, expect

from pages.catalog_page import CatalogPage


@pytest.fixture
def catalog(authenticated_page: Page) -> CatalogPage:
    page_obj = CatalogPage(authenticated_page)
    page_obj.open()
    return page_obj


class TestCatalog:
    def test_page_title(self, catalog: CatalogPage) -> None:
        expect(catalog.heading).to_have_text("Каталог товаров")

    def test_products_displayed(self, catalog: CatalogPage) -> None:
        assert catalog.get_product_count() > 0

    def test_search_returns_results(self, catalog: CatalogPage) -> None:
        catalog.search("iPhone 15")
        assert catalog.get_product_count() > 0

    def test_filter_by_category(self, catalog: CatalogPage) -> None:
        catalog.select_category("Смартфоны")
        products = catalog.get_all_product_names()
        assert len(products) > 0
```

---

## Базовый класс для Page Objects

```python
# pages/base_page.py
from playwright.sync_api import Page, expect


class BasePage:
    """Базовый класс с общими методами для всех страниц."""

    def __init__(self, page: Page, url: str = "") -> None:
        self.page = page
        self._url = url

    def open(self) -> "BasePage":
        if self._url:
            self.page.goto(self._url)
        return self

    def get_title(self) -> str:
        return self.page.title()

    def reload(self) -> None:
        self.page.reload()

    def take_screenshot(self, name: str) -> None:
        self.page.screenshot(path=f"screenshots/{name}.png", full_page=True)

    def wait_for_url(self, pattern: str) -> None:
        self.page.wait_for_url(pattern)

    def scroll_to_bottom(self) -> None:
        self.page.evaluate("window.scrollTo(0, document.body.scrollHeight)")


# pages/catalog_page.py
from playwright.sync_api import Page, Locator

from pages.base_page import BasePage


class CatalogPage(BasePage):
    def __init__(self, page: Page) -> None:
        super().__init__(page, url="/catalog")
        self.heading = page.get_by_role("heading", name="Каталог товаров")
        self.search_input = page.get_by_placeholder("Поиск товаров")
        self.products_list = page.get_by_role("list", name="Товары")
        self.category_filter = page.get_by_role("navigation", name="Категории")

    def search(self, query: str) -> None:
        self.search_input.fill(query)
        self.search_input.press("Enter")
        self.page.wait_for_load_state("networkidle")

    def get_product_count(self) -> int:
        return self.products_list.get_by_role("listitem").count()

    def get_all_product_names(self) -> list[str]:
        items = self.products_list.get_by_role("listitem").all()
        return [item.get_by_role("heading").inner_text() for item in items]

    def select_category(self, name: str) -> None:
        self.category_filter.get_by_role("link", name=name).click()
        self.page.wait_for_load_state("networkidle")

    def add_to_cart(self, product_name: str) -> None:
        product = self.products_list.get_by_role("listitem").filter(
            has_text=product_name
        )
        product.get_by_role("button", name="В корзину").click()
```

---

## Сохранение состояния авторизации (Storage State)

```python
# Один раз: сохранить state авторизации в файл
# scripts/save_auth.py
from playwright.sync_api import sync_playwright


def save_auth_state() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(base_url="https://example.com")
        page = context.new_page()

        page.goto("/login")
        page.get_by_label("Email").fill("qa@example.com")
        page.get_by_label("Пароль").fill("QaPassword123")
        page.get_by_role("button", name="Войти").click()
        page.wait_for_url("/dashboard")

        # Сохранить куки + localStorage + sessionStorage
        context.storage_state(path="auth_state.json")
        browser.close()
        print("Auth state saved!")


if __name__ == "__main__":
    save_auth_state()
```

```python
# conftest.py — использовать сохранённый state
@pytest.fixture(scope="session")
def browser_context_args(browser_context_args: dict) -> dict:
    return {
        **browser_context_args,
        "storage_state": "auth_state.json",  # ← загрузить state
    }
```

---

## Edge-кейсы

| Ситуация | Проблема | Решение |
|----------|----------|---------|
| Локаторы устаревают | Вёрстка изменилась | Обновить только Page Object, тесты не трогать |
| Авторизация в каждом тесте | Медленно | Storage State на `scope="session"` |
| Разные роли пользователей | Несколько auth_state | Разные фикстуры: `admin_page`, `user_page` |
| Тест зависит от данных другого | Хрупкость | Создавать данные в `setup`-фикстуре с `yield` |
| Page Object разрастается | Класс > 300 строк | Разбить на компоненты: `HeaderComponent`, `CartSidebar` |

---

## Вопрос на собесе

**Q: Зачем нужен Page Object Pattern?**

> Page Object разделяет «как взаимодействовать» со страницей (локаторы, методы) от «что проверять» (тест). Изменение вёрстки затрагивает только Page Object, тесты не меняются. Также устраняет дублирование — один раз написали `login_page.login()`, используем везде.

**Q: Как тестировать авторизованные страницы без логина в каждом тесте?**

> Использовать `storage_state` — Playwright сохраняет куки и localStorage в JSON-файл. Один раз авторизуемся через `scope="session"` фикстуру, сохраняем state, и дальше каждый контекст создаётся уже авторизованным. Это ускоряет тесты в несколько раз.
