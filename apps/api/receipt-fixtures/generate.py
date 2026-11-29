"""Render the checked-in synthetic receipt images and their transcription ground truth."""
import json
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent

CASES = [
    ("dinner", "Juniper Table", "USD", [("Margherita pizza", 2, 3600), ("Spring vegetables", 1, 1400), ("Sparkling lemonade", 2, 1200)], 0, 6200, 525, 1200, 7925, "clean"),
    ("coffee", "Birch Coffee", "USD", [("Oat latte", 2, 1050), ("Almond croissant", 1, 475)], 0, 1525, 122, 200, 1847, "clean"),
    ("grocery-promo", "Maple Market", "USD", [("Sourdough", 1, 799), ("Greek yogurt", 2, 858), ("Olive oil", 1, 1299)], 300, 2656, 0, 0, 2656, "pre-discount"),
    ("two-coupons", "Parkside Pantry", "USD", [("Tomato soup", 3, 1170), ("Crackers", 2, 858), ("Pears", 1, 650)], 275, 2403, 192, 0, 2595, "coupons"),
    ("one-cent-off", "Corner Deli", "USD", [("Sandwich", 2, 1798), ("Iced tea", 1, 350)], 0, 2148, 172, 0, 2321, "clean"),
    ("large-order", "Clove Catering", "USD", [("Lunch boxes", 24, 34800), ("Fruit platters", 3, 11850), ("Delivery", 1, 2500)], 1500, 47650, 3812, 0, 51462, "clean"),
    ("euro-comma", "Maison Rue Cafe", "EUR", [("Cafe creme", 2, 840), ("Tarte citron", 1, 645), ("Eau minerale", 1, 300)], 100, 1685, 170, 0, 1855, "clean"),
    ("weighted-produce", "Meadow Produce", "USD", [("Apples (lb)", 1.35, 447), ("Avocados", 3, 597), ("Green grapes (lb)", 0.82, 328)], 0, 1372, 0, 0, 1372, "clean"),
    ("duplicate-lines", "Redwood Noodles", "USD", [("Tea", 1, 250), ("Shoyu ramen", 1, 1650), ("Tea", 1, 250), ("Miso ramen", 1, 1750)], 0, 3900, 312, 800, 5012, "clean"),
    ("cropped-total", "Ember Pizza", "USD", [("Sicilian slice", 2, 1300), ("Soda", 1, 300)], 0, 1600, 128, 0, None, "cropped"),
    ("faded-scan", "Harbor Fish", "USD", [("Fish tacos", 3, 2100), ("Chips and salsa", 1, 650), ("Lime soda", 2, 600)], 0, 3350, 268, 700, 4318, "faded"),
    ("complimentary", "Vista Lunch", "USD", [("Rice bowl", 2, 2398), ("Tap water", 1, 0), ("Chili crisp", 1, 225)], 0, 2623, 210, 0, 2833, "tender"),
]


def font(size, bold=False):
    try:
        return ImageFont.truetype("DejaVuSansMono-Bold.ttf" if bold else "DejaVuSansMono.ttf", size)
    except OSError:
        return ImageFont.load_default(size=size)


def render(case):
    key, merchant, currency, rows, discount, subtotal, tax, tip, total, style = case

    def money(cents):
        value = f"{cents / 100:.2f}"
        return ("€" + value.replace(".", ",")) if currency == "EUR" else ("$" + value)

    content = [(f"{qty:g}  {name}", money(amount)) for name, qty, amount in rows] + [("", "")]
    if style == "pre-discount":
        content += [("Subtotal before discount", money(subtotal + discount))]
    if style == "coupons":
        content += [("Weekend coupon", "-" + money(100)), ("Member coupon", "-" + money(discount - 100))]
    elif discount:
        content += [("Discount", "-" + money(discount))]
    if style != "pre-discount":
        content += [("Subtotal", money(subtotal))]
    if tax:
        content += [("Tax", money(tax))]
    if tip:
        content += [("Tip", money(tip))]
    if total is not None:
        content += [("TOTAL", money(total))]
    if style == "tender":
        content += [("Cash tendered", money(3000)), ("Change", money(167))]

    width, paper_x = 850, 32
    height = 230 + (len(content) + (0 if style == "cropped" else 2)) * 46
    image = Image.new("RGB", (width, height), "#d5d4ce")
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((paper_x + 5, 18, width - paper_x + 8, height - 12), radius=8, fill="#bbb9b0")
    draw.rectangle((paper_x, 14, width - paper_x, height if style == "cropped" else height - 20), fill="#faf7eb")
    ink = "#585451" if style == "faded" else "#25231e"
    draw.text((width // 2, 56), merchant.upper(), fill=ink, font=font(40, True), anchor="mt")
    draw.text((width // 2, 115), f"SALES RECEIPT   {currency}", fill=ink, font=font(23), anchor="mt")
    draw.line((74, 155, width - 74, 155), fill=ink, width=2)
    draw.text((74, 171), "ITEM / QTY", fill=ink, font=font(22))
    draw.text((width - 74, 171), "AMOUNT", fill=ink, font=font(22), anchor="rt")
    for i, (label, amount) in enumerate(content):
        y = 217 + i * 46
        if not label:
            draw.line((74, y + 10, width - 74, y + 10), fill="#a59f92", width=1)
            continue
        face = font(25, label == "TOTAL")
        draw.text((74, y), label, fill=ink, font=face)
        draw.text((width - 74, y), amount, fill=ink, font=face, anchor="rt")
    if style != "cropped":
        draw.text((width // 2, height - 61), "THANK YOU", fill=ink, font=font(22, True), anchor="mt")
    if style == "faded":
        rng = random.Random(81)
        for _ in range(400):
            x, y = rng.randrange(40, width - 40), rng.randrange(20, height - 20)
            draw.point((x, y), fill="#b5afa1")
        image = image.filter(ImageFilter.GaussianBlur(0.55)).rotate(2.6, resample=Image.Resampling.BICUBIC, fillcolor="#d5d4ce")
    image.save(HERE / f"{key}.png", optimize=True)
    return {
        "id": key,
        "image": f"{key}.png",
        "groundTruth": {
            "currency": currency,
            "items": [{"name": name, "quantity": quantity, "lineTotalCents": amount} for name, quantity, amount in rows],
            "discountCents": discount,
            "subtotalCents": subtotal,
            "taxCents": tax,
            "tipCents": tip,
            "totalCents": total,
        },
        "expectedReview": key in {"one-cent-off", "cropped-total"},
    }


if __name__ == "__main__":
    (HERE / "manifest.json").write_text(json.dumps([render(case) for case in CASES], indent=2) + chr(10), encoding="utf-8")
