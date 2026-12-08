"""The server adds a 'customize' button next to add-to-cart, only for
customizable meals, and the final A2UI messages stay schema-valid."""
import json
from pathlib import Path
 
from jsonschema import Draft202012Validator
from referencing import Registry, Resource
 
from ui_composer import EXAMPLE_PLAN, COMPARE_EXAMPLE_PLAN
from ui_plan import UIPlan, build_data_model, plan_to_a2ui, validate_plan
 
BASE = "https://a2ui.org/specification/v0_9/"
HERE = Path(__file__).resolve().parent
load = lambda n: json.loads((HERE / n).read_text(encoding="utf-8"))
registry = Registry()
for uri, doc in [
    (BASE + "server_to_client.json", load("server_to_client.json")),
    (BASE + "common_types.json", load("common_types.json")),
    (BASE + "catalogs/basic/catalog.json", load("catalog.json")),
    (BASE + "catalog.json", load("catalog.json")),
]:
    registry = registry.with_resource(uri, Resource.from_contents(doc))
validator = Draft202012Validator(load("server_to_client.json"), registry=registry)
 
 
def product(i, customizable):
    return {
        "id": 10 + i, "name": f"Meal {i}", "price": 5.5 + i,
        "description": "Fresh meal - demo product", "image_url": "/x.png",
        "calories": 400, "protein": 30, "carbs": 20, "fat": 10,
        "ingredients": "a, b", "customizable": customizable,
    }
 
 
failures = 0
def check(label, ok):
    global failures
    print(("[OK]   " if ok else "[FAIL] ") + label)
    failures += 0 if ok else 1
 
 
def buttons(messages):
    """Buttons in the order they appear on screen (parent children order)."""
    comps = messages[1]["updateComponents"]["components"]
    by_id = {c["id"]: c for c in comps}
    ordered = []
    for c in comps:
        for child in c.get("children", []):
            if by_id[child]["component"] == "Button":
                ordered.append(by_id[child])
    return ordered, comps
 
 
# 1) customizable meal: customize button comes first, add button after
products = [product(0, True), product(1, False)]
plan = UIPlan.model_validate(EXAMPLE_PLAN)
data = build_data_model(products)
check("example plan valid", not validate_plan(plan, data))
msgs = plan_to_a2ui(plan, data, products)
btns, comps = buttons(msgs)
names = [b["action"]["event"]["name"] for b in btns]
check("customizable: customize + add_to_cart", names == ["customize_meal", "add_to_cart"])
check("customize context has productId 10", btns[0]["action"]["event"]["context"]["productId"] == 10)
check("all messages schema-valid", all(not list(validator.iter_errors(m)) for m in msgs))
ids = [c["id"] for c in comps]
check("component ids unique", len(ids) == len(set(ids)))
label = next(c for c in comps if c["id"] == btns[0]["child"])
check("English label for English button", label["text"] == "Customize")
 
# 2) NOT customizable: no extra button
products[0]["customizable"] = False
msgs = plan_to_a2ui(plan, data, products)
btns, _ = buttons(msgs)
check("not customizable: only add_to_cart", [b["action"]["event"]["name"] for b in btns] == ["add_to_cart"])
 
# 3) Arabic add button -> Arabic customize label
arabic_plan = json.loads(json.dumps(EXAMPLE_PLAN))
for c in arabic_plan["components"]:
    if c.get("type") == "Text" and c.get("text") == "+ Add to Cart" or c.get("text") == "Add to Cart":
        c["text"] = "أضف للسلة"
    if isinstance(c.get("text"), str) and "cart" in c["text"].lower():
        c["text"] = "أضف للسلة"
products[0]["customizable"] = True
msgs = plan_to_a2ui(UIPlan.model_validate(arabic_plan), data, products)
btns, comps = buttons(msgs)
label = next(c for c in comps if c["id"] == btns[0]["child"])
check("Arabic button -> Arabic label", label["text"] == "تخصيص")
 
# 4) compare layout with two customizable products
products2 = [product(0, True), product(1, True)]
data2 = build_data_model(products2)
cplan = UIPlan.model_validate(COMPARE_EXAMPLE_PLAN)
check("compare plan valid", not validate_plan(cplan, data2))
msgs = plan_to_a2ui(cplan, data2, products2)
btns, _ = buttons(msgs)
check("compare: 2 customize + 2 add", [b["action"]["event"]["name"] for b in btns].count("customize_meal") == 2)
check("compare schema-valid", all(not list(validator.iter_errors(m)) for m in msgs))
 
# 5) fallback template
from a2ui_builder import build_product_a2ui
fb = build_product_a2ui({**product(0, True)})
check("fallback has customize button", any(c.get("action", {}).get("event", {}).get("name") == "customize_meal" for c in fb[1]["updateComponents"]["components"]))
check("fallback schema-valid", all(not list(validator.iter_errors(m)) for m in fb))
fb2 = build_product_a2ui({**product(0, False)})
check("fallback without flag: no customize", not any(c.get("action", {}).get("event", {}).get("name") == "customize_meal" for c in fb2[1]["updateComponents"]["components"]))
 
# 6) The AI must not invent a customize button or a second button
def with_extra_button(label_text, same_index=True):
    raw = json.loads(json.dumps(EXAMPLE_PLAN))
    comps = raw["components"]
    column = next(c for c in comps if c.get("children") and any(
        x.get("type") == "Button" and x["id"] in c["children"] for x in comps))
    template = next(c for c in comps if c.get("type") == "Button")
    new_label = {"id": "extra_label", "type": "Text", "text": label_text}
    new_button = {**template, "id": "extra_button", "child": "extra_label"}
    # keep the JSON key order of real components
    comps.extend([new_label, new_button])
    column["children"] = column["children"] + ["extra_button"]
    return UIPlan.model_validate(raw)
 
good = UIPlan.model_validate(EXAMPLE_PLAN)
data1 = build_data_model([product(0, True)])
check("normal plan has no button errors", not validate_plan(good, data1))
for word in ["تخصيص المكونات", "Customize", "تعديل", "Edit meal"]:
    errs = validate_plan(with_extra_button(word), data1)
    check(f"fake button '{word}' rejected", any("customize/edit" in e for e in errs))
errs = validate_plan(with_extra_button("Buy now"), data1)
check("second button for same product rejected", any("buttons" in e for e in errs))
 
print("\nRESULT:", "ALL TESTS PASSED" if not failures else f"{failures} FAILED")
 
