const RATES_URL = "https://www.cbr-xml-daily.ru/daily_json.js";
const CART_KEY = "motocenter-cart";
const NET_ERROR = "Не удалось связаться с сервером. Проверьте интернет и обновите страницу.";
const $ = (selector) => document.querySelector(selector);
const rub = (value) => value.toLocaleString("ru-RU") + " ₽";
const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const getCart = () => JSON.parse(localStorage.getItem(CART_KEY) || "{}"); // {id модели: количество}
const saveCart = (cart) => localStorage.setItem(CART_KEY, JSON.stringify(cart));

// Запрос к нашему серверу; ошибки превращаются в исключения с понятным текстом.
async function api(path, options = {}) {
  let response;
  try {
    response = await fetch("/api" + path, {
      method: options.method || "GET",
      headers: { "Content-Type": "application/json" },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (networkError) {
    throw new Error(NET_ERROR);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(typeof data.detail === "string" ? data.detail : "Проверьте введённые данные");
    error.status = response.status;
    throw error;
  }
  return data;
}

// Показывает текст ошибки рядом с полем; пустая строка убирает ошибку.
function setError(field, message) {
  field.closest(".field").querySelector(".error").textContent = message;
  field.classList.toggle("invalid", message !== "");
}

function cardHtml(bike, heading) {
  return `<article class="card" data-id="${bike.id}" data-name="${esc(bike.name)}" data-cat="${bike.category}" data-volume="${bike.volume}" data-price="${bike.price}">
    <img src="images/${esc(bike.image)}" alt="Мотоцикл ${esc(bike.name)}" width="800" height="600">
    <${heading}><a href="item.html?id=${bike.id}">${esc(bike.name)}</a></${heading}>
    <p>Категория ${bike.category}, ${bike.volume} см³</p>
    <p class="price">${rub(bike.price)}</p>
    <button class="btn" type="button" data-add="${bike.id}">В корзину</button>
  </article>`;
}

async function loadCards(box, heading) {
  try {
    const bikes = await api("/bikes");
    box.innerHTML = bikes.map((bike) => cardHtml(bike, heading)).join("");
    return true;
  } catch (error) {
    box.innerHTML = `<p class="status">${esc(error.message)}</p>`;
    return false;
  }
}

// Одна кнопка «В корзину» на любой странице: слушаем клики на всём документе.
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-add]");
  if (!button) return;
  const cart = getCart();
  cart[button.dataset.add] = Math.min(20, (cart[button.dataset.add] || 0) + 1);
  saveCart(cart);
  button.textContent = "Добавлено ✓";
});

function initFeedbackForm() {
  const form = $("#feedback-form");
  if (!form) return;
  const name = form.querySelector("#fb-name");
  const email = form.querySelector("#fb-email");
  const text = form.querySelector("#fb-text");
  const result = form.querySelector("#fb-result");

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const nameError = name.value.trim().length < 2 ? "Введите имя (минимум 2 символа)" : "";
    const emailError = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim()) ? "" : "Введите e-mail в формате name@example.com";
    const textError = text.value.trim().length < 10 ? "Сообщение должно быть не короче 10 символов" : "";
    setError(name, nameError);
    setError(email, emailError);
    setError(text, textError);
    if (nameError || emailError || textError) {
      result.textContent = "";
      return;
    }
    result.textContent = "Спасибо, " + name.value.trim() + "! Сообщение проверено.";
    form.reset();
  });
}

function setupFilter(list) {
  const form = $("#filter-form");
  const cards = [...list.querySelectorAll(".card")];
  const search = form.querySelector("#f-search");
  const category = form.querySelector("#f-category");
  const volume = form.querySelector("#f-volume");
  const priceMin = form.querySelector("#f-price-min");
  const priceMax = form.querySelector("#f-price-max");
  const sort = form.querySelector("#f-sort");
  const empty = $("#no-results");
  const found = $("#found");
  const sorters = {
    default: (a, b) => a.dataset.id - b.dataset.id,
    "price-asc": (a, b) => a.dataset.price - b.dataset.price,
    "price-desc": (a, b) => b.dataset.price - a.dataset.price,
    name: (a, b) => a.dataset.name.localeCompare(b.dataset.name, "ru"),
  };

  // Пустое поле — без ограничения (""), неверный ввод — null и ошибка рядом с полем.
  function readNumber(field, min, max, message) {
    const raw = field.value.trim();
    const value = Number(raw);
    const valid = raw === "" || (Number.isInteger(value) && value >= min && value <= max);
    setError(field, valid ? "" : message);
    return valid ? (raw === "" ? "" : value) : null;
  }

  function apply() {
    const maxVolume = readNumber(volume, 50, 2000, "Целое число от 50 до 2000");
    const minPrice = readNumber(priceMin, 0, 10000000, "Введите сумму в рублях");
    const maxPrice = readNumber(priceMax, 0, 10000000, "Введите сумму в рублях");
    if ([maxVolume, minPrice, maxPrice].includes(null)) return;
    if (minPrice !== "" && maxPrice !== "" && minPrice > maxPrice) {
      setError(priceMax, "Не меньше, чем «от»");
      return;
    }
    const query = search.value.trim().toLowerCase();
    let shown = 0;
    cards.sort(sorters[sort.value]).forEach((card) => {
      const price = Number(card.dataset.price);
      const fits = card.dataset.name.toLowerCase().includes(query)
        && (category.value === "" || card.dataset.cat === category.value)
        && (maxVolume === "" || Number(card.dataset.volume) <= maxVolume)
        && (minPrice === "" || price >= minPrice)
        && (maxPrice === "" || price <= maxPrice);
      card.hidden = !fits;
      if (fits) shown++;
      list.append(card);
    });
    empty.hidden = shown > 0;
    found.textContent = "Найдено моделей: " + shown;
  }

  // Начальные значения можно передать ссылкой: catalog.html?q=Honda&cat=A1&price_max=700000
  const params = new URLSearchParams(location.search);
  search.value = params.get("q") || "";
  category.value = params.get("cat") || "";
  priceMax.value = params.get("price_max") || "";

  form.addEventListener("input", apply);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    apply();
  });
  form.addEventListener("reset", () => setTimeout(apply, 0));
  apply();
}

async function initCatalog() {
  const list = $("#bike-list");
  if (list && (await loadCards(list, "h2"))) setupFilter(list);
}

async function loadUsdPrice() {
  const out = $("#usd-price");
  if (!out) return;
  out.textContent = "загрузка курса…";
  try {
    const response = await fetch(RATES_URL);
    if (!response.ok) throw new Error("HTTP " + response.status);
    const data = await response.json();
    const rate = data.Valute.USD.Value / data.Valute.USD.Nominal;
    const date = new Date(data.Date).toLocaleDateString("ru-RU");
    out.textContent = (Number(out.dataset.rub) / rate).toFixed(2) + " $ (курс ЦБ РФ на " + date + ")";
  } catch (error) {
    out.textContent = "не удалось получить курс. Проверьте интернет и обновите страницу.";
  }
}

async function initMap() {
  const box = $("#map");
  if (!box) return;
  const status = $("#map-status");
  try {
    if (typeof L === "undefined") throw new Error("Leaflet не загрузился");
    const url = "https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + encodeURIComponent(box.dataset.address);
    const response = await fetch(url);
    if (!response.ok) throw new Error("HTTP " + response.status);
    const places = await response.json();
    if (places.length === 0) throw new Error("Адрес не найден");
    const point = [Number(places[0].lat), Number(places[0].lon)];
    const map = L.map(box).setView(point, 16);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© участники OpenStreetMap" }).addTo(map);
    L.marker(point).addTo(map).bindPopup("МотоЦентр").openPopup();
    status.hidden = true;
  } catch (error) {
    status.textContent = "Не удалось показать карту. Наш адрес: " + box.dataset.address;
  }
}

async function initItem() {
  const box = $("#bike-box");
  if (!box) return;
  const id = Number(new URLSearchParams(location.search).get("id")) || 7;
  try {
    const bike = await api("/bikes/" + id);
    document.title = bike.name + " — МотоЦентр";
    $("#bike-title").textContent = bike.name;
    box.innerHTML = `<img src="images/${esc(bike.image)}" alt="Мотоцикл ${esc(bike.name)}" width="800" height="600">
      <div>
        <p>${esc(bike.description)}</p>
        <h2>Характеристики</h2>
        <dl><dt>Категория прав</dt><dd>${bike.category}</dd><dt>Объём двигателя</dt><dd>${bike.volume} см³</dd><dt>Мощность</dt><dd>${bike.power} л.с.</dd></dl>
        <p class="price">Цена: ${rub(bike.price)}</p>
        <p>В долларах: <span id="usd-price" data-rub="${bike.price}">—</span></p>
        <button class="btn" type="button" data-add="${bike.id}">В корзину</button>
      </div>`;
    loadUsdPrice();
  } catch (error) {
    box.innerHTML = `<p class="status">${esc(error.message)}</p>`;
  }
}

async function initCart() {
  const body = $("#cart-body");
  if (!body) return;
  let bikes;
  try {
    bikes = await api("/bikes");
  } catch (error) {
    $("#cart-empty").hidden = false;
    $("#cart-empty").textContent = error.message;
    return;
  }
  const byId = Object.fromEntries(bikes.map((bike) => [bike.id, bike]));

  function render() {
    const cart = getCart();
    const ids = Object.keys(cart).filter((id) => byId[id]);
    body.innerHTML = ids.map((id) => `<tr class="cart-row" data-id="${id}"><td>${esc(byId[id].name)}</td><td>${rub(byId[id].price)}</td>
      <td><input class="qty" type="number" min="1" max="20" value="${cart[id]}" aria-label="Количество: ${esc(byId[id].name)}"></td>
      <td>${rub(cart[id] * byId[id].price)}</td><td><button class="btn remove" type="button">Убрать</button></td></tr>`).join("");
    $("#cart-total").textContent = rub(ids.reduce((sum, id) => sum + cart[id] * byId[id].price, 0));
    $("#cart-empty").hidden = ids.length > 0;
    $("#checkout").hidden = ids.length === 0;
  }

  body.addEventListener("change", (event) => {
    if (!event.target.classList.contains("qty")) return;
    const cart = getCart();
    cart[event.target.closest(".cart-row").dataset.id] = Math.min(20, Math.max(1, Number(event.target.value) || 1));
    saveCart(cart);
    render();
  });
  body.addEventListener("click", (event) => {
    if (!event.target.classList.contains("remove")) return;
    const cart = getCart();
    delete cart[event.target.closest(".cart-row").dataset.id];
    saveCart(cart);
    render();
  });
  $("#checkout").addEventListener("click", async () => {
    const result = $("#checkout-result");
    const items = Object.entries(getCart()).map(([id, qty]) => ({ bike_id: Number(id), qty }));
    try {
      const order = await api("/orders", { method: "POST", body: { items } });
      saveCart({});
      render();
      result.textContent = `Заказ №${order.id} оформлен на сумму ${rub(order.total)}. Он есть в личном кабинете.`;
    } catch (error) {
      result.innerHTML = esc(error.message) + (error.status === 401 ? ' — <a href="account.html">войти или зарегистрироваться</a>' : "");
    }
  });
  render();
}

function bindAuthForm(selector, path) {
  const form = $(selector);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const fields = [...form.querySelectorAll("input")];
    let valid = true;
    fields.forEach((field) => {
      let message = "";
      const value = field.value.trim();
      if (field.name === "name" && value.length < 2) message = "Введите имя (минимум 2 символа)";
      if (field.name === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) message = "Введите e-mail в формате name@example.com";
      if (field.name === "password" && field.value.length < 6) message = "Пароль — не короче 6 символов";
      setError(field, message);
      if (message) valid = false;
    });
    if (!valid) return;
    const body = Object.fromEntries(fields.map((f) => [f.name, f.type === "password" ? f.value : f.value.trim()]));
    try {
      await api(path, { method: "POST", body });
      location.reload();
    } catch (error) {
      form.querySelector(".form-error").textContent = error.message;
    }
  });
}

async function initAccount() {
  const guest = $("#guest");
  if (!guest) return;
  const user = await api("/me").catch(() => null);
  if (!user) {
    guest.hidden = false;
    bindAuthForm("#login-form", "/login");
    bindAuthForm("#register-form", "/register");
    guest.addEventListener("click", (event) => {
      const link = event.target.closest("[data-auth]");
      if (!link) return;
      event.preventDefault();
      const register = link.dataset.auth === "register";
      $("#login-form").hidden = register;
      $("#register-form").hidden = !register;
      $("#to-register").hidden = register;
      $("#to-login").hidden = !register;
      $("#auth-title").textContent = register ? "Регистрация" : "Вход";
    });
    return;
  }
  $("#user").hidden = false;
  $("#user-name").textContent = user.name;
  $("#user-email").textContent = user.email;
  $("#logout").addEventListener("click", async () => {
    await api("/logout", { method: "POST" });
    location.reload();
  });
  try {
    const orders = await api("/orders");
    $("#orders").innerHTML = orders.length
      ? orders.map((order) => `<article class="card"><h3>Заказ №${order.id} от ${esc(order.created_at)}</h3>
          <ul>${order.items.map((i) => `<li>${esc(i.name)} × ${i.qty} — ${rub(i.price * i.qty)}</li>`).join("")}</ul>
          <p class="price">Итого: ${rub(order.total)}</p></article>`).join("")
      : "<p>Заказов пока нет.</p>";
  } catch (error) {
    $("#orders").textContent = error.message;
  }
}

initFeedbackForm();
initCatalog();
initItem();
initMap();
initCart();
initAccount();
