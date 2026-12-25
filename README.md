# МотоЦентр — магазин мототехники
Вариант 12 (группа А): подбор по категории прав и объёму двигателя. Практические работы 1–4.
Адрес: https://moto-shop.krupenko.ru/

## Категории прав
Скутер — M; до 125 см³ — A1; до 400 см³ — A2; выше — A (функция `license_category` в `app/seed.py`).

## Как запустить
    python -m venv .venv && .venv\Scripts\activate     # Linux/Mac: source .venv/bin/activate
    pip install -r requirements.txt
    uvicorn app.main:app --reload
Открыть http://localhost:8000. База создаётся и заполняется сама (`data/shop.db`).

Через Docker:

    docker build -t motoshop .
    docker run -p 8000:8000 -v motodata:/data -e SEED_TEST_USER=1 motoshop

Переменные окружения: `DB_PATH` — путь к базе; `COOKIE_SECURE=1` — cookie только по HTTPS;
`SEED_TEST_USER=1` — создать тестового пользователя `test@example.com` / `test1234`.
Публикация с HTTPS: `docker-compose.yml` (прокси Caddy, домен в `.env`, пример в `.env.example`).

## Что сделано
- Страницы: главная, каталог, страница модели, корзина, контакты (карта Leaflet + Nominatim), аккаунт.
- Каталог: категория и объём фильтруются на сервере (`GET /api/bikes?category=&max_volume=`), поиск, цена и сортировка — в браузере.
- Регистрация и вход, пароль — только хеш (scrypt с солью), сессия в HttpOnly-cookie.
- Корзина хранится в браузере и очищается при выходе. Заказ: серверная проверка, объединение одинаковых моделей, не более 20 штук.
- Форма обратной связи и заявка на просмотр модели сохраняются на сервере.
- Внешние API: Nominatim (карта), курсы валют ЦБ РФ.

## База данных (SQLite)
- `users` — id, email (уникальный), name, password_hash
- `bikes` — id, name, category (M/A1/A2/A), volume, power, price, description, image
- `orders` — id, user_id → users, created_at
- `order_items` — id, order_id → orders, bike_id → bikes, qty, price (на момент заказа)
- `sessions` — token, user_id → users
- `feedback` — id, name, email, message, created_at
- `viewing_requests` — id, bike_id → bikes, name, phone, visit_date, created_at

## API
`GET /api/bikes`, `GET /api/bikes/{id}`, `POST /api/register`, `POST /api/login`, `POST /api/logout`, `GET /api/me`,
`POST /api/orders`, `GET /api/orders`, `POST /api/feedback`, `POST /api/viewings`.
Все SQL-запросы параметризованные.
