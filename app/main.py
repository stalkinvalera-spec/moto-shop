import hashlib
import hmac
import os
import secrets
import sqlite3
from datetime import date
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .seed import BIKES

BASE_DIR = Path(__file__).parent
DB_PATH = os.getenv("DB_PATH", "data/shop.db")
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "0") == "1"
EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
PHONE_PATTERN = r"^\+?[\d\s()-]{7,20}$"
MAX_QTY = 20

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL, password_hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bikes (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL,
    volume INTEGER NOT NULL, power INTEGER NOT NULL, price INTEGER NOT NULL,
    description TEXT NOT NULL, image TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id),
    bike_id INTEGER NOT NULL REFERENCES bikes(id),
    qty INTEGER NOT NULL, price INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id));
CREATE TABLE IF NOT EXISTS feedback (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, message TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS viewing_requests (
    id INTEGER PRIMARY KEY, bike_id INTEGER NOT NULL REFERENCES bikes(id),
    name TEXT NOT NULL, phone TEXT NOT NULL, visit_date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
"""


def connect():
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def get_db():
    conn = connect()
    try:
        yield conn
    finally:
        conn.close()


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return salt.hex() + ":" + digest.hex()


def check_password(password: str, stored: str) -> bool:
    salt, expected = stored.split(":")
    digest = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1)
    return hmac.compare_digest(digest.hex(), expected)


def init_db():
    conn = connect()
    conn.executescript(SCHEMA)
    if conn.execute("SELECT COUNT(*) FROM bikes").fetchone()[0] == 0:
        conn.executemany(
            "INSERT INTO bikes (name, category, volume, power, price, description, image) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)", BIKES)
    # исправляет категории в уже созданной базе
    conn.executemany("UPDATE bikes SET category = ? WHERE name = ?", [(b[1], b[0]) for b in BIKES])
    if os.getenv("SEED_TEST_USER") == "1":
        conn.execute(
            "INSERT OR IGNORE INTO users (email, name, password_hash) VALUES (?, ?, ?)",
            ("test@example.com", "Тестовый пользователь", hash_password("test1234")))
    conn.commit()
    conn.close()


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    email: str = Field(pattern=EMAIL_PATTERN, max_length=120)
    password: str = Field(min_length=6, max_length=100)


class LoginIn(BaseModel):
    email: str
    password: str


class OrderItemIn(BaseModel):
    bike_id: int
    qty: int = Field(ge=1, le=MAX_QTY)


class OrderIn(BaseModel):
    items: list[OrderItemIn] = Field(min_length=1, max_length=50)


class FeedbackIn(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    email: str = Field(pattern=EMAIL_PATTERN, max_length=120)
    message: str = Field(min_length=10, max_length=2000)


class ViewingIn(BaseModel):
    bike_id: int
    name: str = Field(min_length=2, max_length=60)
    phone: str = Field(pattern=PHONE_PATTERN)
    visit_date: date


def start_session(conn, response: Response, user_id: int):
    token = secrets.token_urlsafe(32)
    conn.execute("INSERT INTO sessions (token, user_id) VALUES (?, ?)", (token, user_id))
    response.set_cookie("session", token, httponly=True, samesite="lax",
                        secure=COOKIE_SECURE, max_age=7 * 24 * 3600)


def current_user(request: Request, conn=Depends(get_db)):
    token = request.cookies.get("session")
    row = None
    if token:
        row = conn.execute(
            "SELECT users.id, users.name, users.email FROM sessions "
            "JOIN users ON users.id = sessions.user_id WHERE sessions.token = ?", (token,)
        ).fetchone()
    if row is None:
        raise HTTPException(401, "Нужно войти в аккаунт")
    return row


init_db()
app = FastAPI(title="МотоЦентр")


@app.get("/api/bikes")
def list_bikes(
    category: Literal["M", "A1", "A2", "A"] | None = None,
    max_volume: int | None = Query(None, ge=1, le=5000),
    conn=Depends(get_db),
):
    # Текст запроса собирается только из готовых фрагментов, значения идут отдельно (?)
    sql, params = "SELECT * FROM bikes WHERE 1 = 1", []
    if category:
        sql += " AND category = ?"
        params.append(category)
    if max_volume is not None:
        sql += " AND volume <= ?"
        params.append(max_volume)
    return [dict(r) for r in conn.execute(sql + " ORDER BY id", params)]


@app.get("/api/bikes/{bike_id}")
def get_bike(bike_id: int, conn=Depends(get_db)):
    row = conn.execute("SELECT * FROM bikes WHERE id = ?", (bike_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "Модель не найдена")
    return dict(row)


@app.post("/api/register", status_code=201)
def register(data: RegisterIn, response: Response, conn=Depends(get_db)):
    email = data.email.lower()
    if conn.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
        raise HTTPException(409, "Пользователь с таким e-mail уже зарегистрирован")
    cur = conn.execute(
        "INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)",
        (email, data.name.strip(), hash_password(data.password)))
    start_session(conn, response, cur.lastrowid)
    conn.commit()
    return {"id": cur.lastrowid, "name": data.name.strip()}


@app.post("/api/login")
def login(data: LoginIn, response: Response, conn=Depends(get_db)):
    user = conn.execute("SELECT * FROM users WHERE email = ?", (data.email.strip().lower(),)).fetchone()
    if user is None or not check_password(data.password, user["password_hash"]):
        raise HTTPException(401, "Неверный e-mail или пароль")
    start_session(conn, response, user["id"])
    conn.commit()
    return {"id": user["id"], "name": user["name"]}


@app.post("/api/logout")
def logout(request: Request, response: Response, conn=Depends(get_db)):
    conn.execute("DELETE FROM sessions WHERE token = ?", (request.cookies.get("session", ""),))
    conn.commit()
    response.delete_cookie("session")
    return {"ok": True}


@app.get("/api/me")
def me(user=Depends(current_user)):
    return dict(user)


@app.post("/api/orders", status_code=201)
def create_order(data: OrderIn, user=Depends(current_user), conn=Depends(get_db)):
    quantities = {}  # одна модель в нескольких строках заказа складывается в одну
    for item in data.items:
        quantities[item.bike_id] = quantities.get(item.bike_id, 0) + item.qty
    lines = []
    for bike_id, qty in quantities.items():
        if qty > MAX_QTY:
            raise HTTPException(422, f"Не больше {MAX_QTY} штук одной модели в заказе")
        bike = conn.execute("SELECT id, price FROM bikes WHERE id = ?", (bike_id,)).fetchone()  # цена — из базы
        if bike is None:
            raise HTTPException(404, f"Модель {bike_id} не найдена")
        lines.append((bike["id"], qty, bike["price"]))
    order_id = conn.execute("INSERT INTO orders (user_id) VALUES (?)", (user["id"],)).lastrowid
    conn.executemany(
        "INSERT INTO order_items (order_id, bike_id, qty, price) VALUES (?, ?, ?, ?)",
        [(order_id, *line) for line in lines])
    conn.commit()
    return {"id": order_id, "total": sum(qty * price for _, qty, price in lines)}


@app.get("/api/orders")
def my_orders(user=Depends(current_user), conn=Depends(get_db)):
    rows = conn.execute(
        "SELECT o.id AS order_id, o.created_at, b.name, i.qty, i.price FROM orders o "
        "JOIN order_items i ON i.order_id = o.id JOIN bikes b ON b.id = i.bike_id "
        "WHERE o.user_id = ? ORDER BY o.id DESC", (user["id"],)).fetchall()
    orders = {}
    for r in rows:
        order = orders.setdefault(r["order_id"], {"id": r["order_id"], "created_at": r["created_at"], "items": [], "total": 0})
        order["items"].append({"name": r["name"], "qty": r["qty"], "price": r["price"]})
        order["total"] += r["qty"] * r["price"]
    return list(orders.values())


@app.post("/api/feedback", status_code=201)
def send_feedback(data: FeedbackIn, conn=Depends(get_db)):
    conn.execute(
        "INSERT INTO feedback (name, email, message) VALUES (?, ?, ?)",
        (data.name.strip(), data.email.strip().lower(), data.message.strip()))
    conn.commit()
    return {"ok": True}


@app.post("/api/viewings", status_code=201)
def request_viewing(data: ViewingIn, conn=Depends(get_db)):
    if data.visit_date < date.today():
        raise HTTPException(422, "Дата просмотра не может быть в прошлом")
    if conn.execute("SELECT 1 FROM bikes WHERE id = ?", (data.bike_id,)).fetchone() is None:
        raise HTTPException(404, "Модель не найдена")
    cur = conn.execute(
        "INSERT INTO viewing_requests (bike_id, name, phone, visit_date) VALUES (?, ?, ?, ?)",
        (data.bike_id, data.name.strip(), data.phone.strip(), data.visit_date.isoformat()))
    conn.commit()
    return {"id": cur.lastrowid}


app.mount("/", StaticFiles(directory=BASE_DIR / "static", html=True), name="static")
