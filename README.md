# МотоЦентр — магазин мототехники
Вариант 12 (группа А). ПР 1–4: сайт, поведение, сервер с базой, развёртывание.

## Структура базы (SQLite)
- `users` — id, email (уникальный), name, password_hash (scrypt с солью).
- `bikes` — id, name, category (M/A1/A), volume (см³), power (л.с.), price (руб.), description, image. 12 записей.
- `orders` — id, user_id → users.id, created_at.
- `order_items` — id, order_id → orders.id, bike_id → bikes.id, qty, price (цена на момент заказа).
- `sessions` — token, user_id → users.id (вход по cookie).

Все SQL-запросы параметризованные (`?`), пароли хранятся только в виде хеша.

## API
`GET /api/bikes`, `GET /api/bikes/{id}`, `POST /api/register`, `POST /api/login`, `POST /api/logout`,
`GET /api/me`, `POST /api/orders` и `GET /api/orders` (только после входа).

## Запуск без Docker
    python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
    pip install -r requirements.txt
    uvicorn app.main:app --reload
Открыть http://localhost:8000. База создаётся и заполняется сама в `data/shop.db`.

## Запуск через Docker
    docker build -t motoshop .
    docker run -p 8000:8000 -v motodata:/data -e SEED_TEST_USER=1 motoshop

## Настройки (переменные окружения)
`DB_PATH` — путь к базе; `COOKIE_SECURE=1` — cookie только по HTTPS (включить на хостинге);
`SEED_TEST_USER=1` — создать тестовую учётную запись.

## Публикация с HTTPS (VPS + домен)
    cp .env.example .env     # вписать свой домен
    docker compose up -d --build
Caddy сам получит бесплатный сертификат. DNS-запись домена должна указывать на сервер.

## Тестовая учётная запись
`test@example.com` / `test1234` (при запуске с `SEED_TEST_USER=1`).

## Адрес приложения
(вписать после публикации)
