"""
Run several requests several times and report how reliable and how
varied the AI-designed layouts are. LLM output changes on every call,
so one successful run proves very little.
 
Run:  python eval_ui.py          (2 runs per request)
      python eval_ui.py 3        (3 runs per request)
 
This calls Gemini for every run (cost and time grow with the number).
"""
 
import sys
 
from sqlalchemy import select
 
import ui_composer as composer
from database import SessionLocal
from models import Product
 
CASES = [
    ("protein brownie", [1]),
    ("بدي شي غني ببروتين", [1, 2]),
    ("قارن لي بين البراوني والبارفيه", [1, 2]),
    ("أرخص شي عندك", [1, 2]),
    ("what is inside the greek yogurt parfait?", [2]),
    ("show me your best low calorie options", [1, 2, 3]),
    ("كم سعر البراوني؟", [1]),
]
 
METRIC_WORDS = ["calories", "protein", "carbs", "fat", "ingredients"]
 
 
def load_products(ids):
    db = SessionLocal()
    try:
        rows = db.scalars(select(Product).where(Product.id.in_(ids))).all()
        by_id = {row.id: row for row in rows}
        return [composer.product_to_dict(by_id[i]) for i in ids if i in by_id]
    finally:
        db.close()
 
 
def describe(messages):
    components = messages[1]["updateComponents"]["components"]
    shape = ",".join(c["component"] for c in components)
    buttons = sum(1 for c in components if c["component"] == "Button")
    rows = sum(1 for c in components if c["component"] == "Row")
    paths = " ".join(
        str(c["text"]["path"]).lower()
        for c in components
        if isinstance(c.get("text"), dict)
    )
    shown = sorted(w for w in METRIC_WORDS if w in paths)
    return shape, buttons, rows, shown
 
 
def main():
    repeats = int(sys.argv[1]) if len(sys.argv) > 1 else 2
 
    print(f"Model: {composer.MODEL_NAME} | runs per request: {repeats}\n")
 
    total_ok = total_runs = 0
 
    for request_text, ids in CASES:
        products = load_products(ids)
        if len(products) != len(ids):
            print(f"SKIP '{request_text}': product ids {ids} not found")
            continue
 
        ok = repaired = 0
        attempts = []
        seconds = []
        shapes = set()
        last = None
 
        for _ in range(repeats):
            messages, problems = composer.compose_a2ui(request_text, products)
            run = composer.LAST_RUN
            attempts.append(run["attempts"])
            seconds.append(run["seconds"])
            if messages is not None:
                ok += 1
                repaired += 1 if run["repaired"] else 0
                shape, buttons, rows, shown = describe(messages)
                shapes.add(shape)
                last = (buttons, rows, shown)
 
        total_ok += ok
        total_runs += repeats
 
        print(f"Request: {request_text}   (products {ids})")
        print(
            f"  accepted {ok}/{repeats} | needed repair {repaired}/{repeats}"
            f" | avg attempts {sum(attempts)/len(attempts):.1f}"
            f" | avg time {sum(seconds)/len(seconds):.1f}s"
            f" | different layouts {len(shapes)}"
        )
        if last:
            buttons, rows, shown = last
            print(
                f"  last layout: {buttons} product button(s), "
                f"{rows} Row(s), facts shown: {', '.join(shown) or 'none'}"
            )
        print()
 
    print(f"TOTAL accepted: {total_ok}/{total_runs}")
 
 
if __name__ == "__main__":
    main()
 
