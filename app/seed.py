def license_category(engine_cc, is_scooter):
    """Категория прав: скутер — M, до 125 см³ — A1, до 400 — A2, выше — A."""
    if not isinstance(engine_cc, int) or engine_cc <= 0:
        return None
    if is_scooter:
        return "M"
    if engine_cc <= 125:
        return "A1"
    if engine_cc <= 400:
        return "A2"
    return "A"


# (name, volume, is_scooter, power_hp, price, description, image)
_MODELS = [
    ("Honda Dio 50", 49, True, 4, 150000, "Городской скутер для первых поездок.", "bike-1.jpg"),
    ("Yamaha Aerox 50", 49, True, 5, 170000, "Спортивный скутер с яркой внешностью.", "bike-2.jpg"),
    ("Yamaha YZF-R125", 125, False, 15, 520000, "Спортбайк для начинающих с категорией A1.", "bike-3.jpg"),
    ("Honda CB125R", 125, False, 15, 650000, "Лёгкий нейкед для города.", "bike-4.jpg"),
    ("KTM Duke 125", 125, False, 15, 590000, "Динамичный и лёгкий в управлении.", "bike-5.jpg"),
    ("Kawasaki Ninja 400", 399, False, 45, 780000, "Средний спортбайк с мягким характером.", "bike-6.jpg"),
    ("Yamaha MT-07", 689, False, 74, 1050000, "Популярный нейкед с отзывчивым двухцилиндровым двигателем.", "bike-7.jpg"),
    ("Honda CB650R", 649, False, 95, 1020000, "Рядная «четвёрка» в стиле неоклассика.", "bike-8.jpg"),
    ("Suzuki V-Strom 650", 645, False, 70, 980000, "Туристический мотоцикл для дальних дорог.", "bike-9.jpg"),
    ("BMW R 1250 GS", 1254, False, 136, 2450000, "Эндуро-турист для любых дорог.", "bike-10.jpg"),
    ("Harley Sportster S", 1252, False, 121, 2200000, "Круизер с мощным V-образным мотором.", "bike-11.jpg"),
    ("Kawasaki Z900", 948, False, 125, 1350000, "Мощный нейкед для опытных мотоциклистов.", "bike-12.jpg"),
]

# (name, category, volume, power_hp, price, description, image)
BIKES = [(n, license_category(cc, scooter), cc, hp, price, text, image)
         for n, cc, scooter, hp, price, text, image in _MODELS]
