"""
Offline tests for ui_plan.py. No AI and no database are used.
 
Run:  python test_ui_plan.py
"""
 
import json
from pathlib import Path
 
from jsonschema import Draft202012Validator
from referencing import Registry, Resource
 
from ui_composer import (
    COMPARE_EXAMPLE_PLAN,
    EXAMPLE_PLAN,
    LIST_EXAMPLE_PLAN,
)
from ui_plan import (
    UIPlan,
    build_data_model,
    plan_to_a2ui,
    repair_plan,
    validate_plan,
)
 
BASE = "https://a2ui.org/specification/v0_9/"
HERE = Path(__file__).resolve().parent
 
 
def load(name):
    return json.loads((HERE / name).read_text(encoding="utf-8"))
 
 
server = load("server_to_client.json")
catalog = load("catalog.json")
common = load("common_types.json")
 
registry = Registry()
for uri, doc in [
    (BASE + "server_to_client.json", server),
    (BASE + "common_types.json", common),
    (BASE + "catalogs/basic/catalog.json", catalog),
    (BASE + "catalog.json", catalog),
]:
    registry = registry.with_resource(uri, Resource.from_contents(doc))
 
official = Draft202012Validator(server, registry=registry)
 
PRODUCTS = [
    {
        "id": 1,
        "name": "Protein Brownie",
        "price": 2.75,
        "description": "Chocolate protein brownie - demo product",
        "image_url": "/product-images/protein-brownie.png",
        "calories": 210,
        "protein": 12.0,
        "carbs": 24.0,
        "fat": 8.0,
        "ingredients": "Almond flour, cocoa powder, whey protein",
    },
    {
        "id": 2,
        "name": "Greek Yogurt Berry Parfait",
        "price": 3.25,
        "description": "Layered parfait - demo product",
        "image_url": "/product-images/greek-yogurt-berry-parfait.png",
        "calories": 280,
        "protein": 18.0,
        "carbs": 38.0,
        "fat": 6.0,
        "ingredients": "Greek yogurt, berries, granola",
    },
    {
        # A product with missing optional data
        "id": 3,
        "name": "Mystery Bar",
        "price": 1.5,
        "description": None,
        "image_url": None,
        "calories": None,
        "protein": None,
        "carbs": None,
        "fat": None,
        "ingredients": None,
    },
]
DATA = build_data_model(PRODUCTS)
 
 
def text_path(cid, path, variant=None):
    return {"id": cid, "type": "Text", "text_path": path, "variant": variant}
 
 
def text(cid, value, variant=None):
    return {"id": cid, "type": "Text", "text": value, "variant": variant}
 
 
# A good plan: one product card
SINGLE = {
    "components": [
        {"id": "root", "type": "Card", "child": "col"},
        {
            "id": "col",
            "type": "Column",
            "children": ["img", "name", "price", "btn"],
        },
        {
            "id": "img",
            "type": "Image",
            "image_path": "/products/0/imageUrl",
            "variant": "largeFeature",
        },
        text_path("name", "/products/0/name", "h3"),
        text_path("price", "/products/0/priceLabel", "h3"),
        {
            "id": "btn",
            "type": "Button",
            "child": "btn_label",
            "action": "add_to_cart",
            "product_index": 0,
        },
        text("btn_label", "+ Add to Cart"),
    ]
}
 
# A good plan: compare two products side by side
COMPARE = {
    "components": [
        {"id": "root", "type": "Card", "child": "col"},
        {"id": "col", "type": "Column", "children": ["title", "row"]},
        text("title", "Quick comparison", "h4"),
        {
            "id": "row",
            "type": "Row",
            "justify": "spaceBetween",
            "children": ["left", "right"],
        },
        {
            "id": "left",
            "type": "Column",
            "children": ["l_name", "l_lbl", "l_prot"],
        },
        {
            "id": "right",
            "type": "Column",
            "children": ["r_name", "r_lbl", "r_prot"],
        },
        text("l_lbl", "Protein", "caption"),
        text("r_lbl", "Protein", "caption"),
        text_path("l_name", "/products/0/name", "h5"),
        text_path("l_prot", "/products/0/proteinLabel", "body"),
        text_path("r_name", "/products/1/name", "h5"),
        text_path("r_prot", "/products/1/proteinLabel", "body"),
    ]
}
 
 
def mutate(plan, fn):
    copy = json.loads(json.dumps(plan))
    fn(copy)
    return copy
 
 
def comp(plan, cid):
    return next(c for c in plan["components"] if c["id"] == cid)
 
 
BAD_CASES = {
    "unknown component type": lambda p: comp(p, "col").update(
        {"type": "Carousel"}
    ),
    "missing root": lambda p: comp(p, "root").update({"id": "top"}),
    "dangling child": lambda p: comp(p, "col").update(
        {"children": ["img", "name", "price", "btn", "ghost"]}
    ),
    "unknown data path": lambda p: comp(p, "name").update(
        {"text_path": "/products/0/secretField"}
    ),
    "path to missing value": lambda p: comp(p, "name").update(
        {"text_path": "/products/2/proteinLabel"}
    ),
    "path to product that does not exist": lambda p: comp(p, "name").update(
        {"text_path": "/products/9/name"}
    ),
    "digits in fixed text": lambda p: comp(p, "btn_label").update(
        {"text": "Only 2.75 JOD"}
    ),
    "product name in fixed text": lambda p: comp(p, "btn_label").update(
        {"text": "Buy Protein Brownie"}
    ),
    "action not allowed": lambda p: comp(p, "btn").update(
        {"action": "delete_account"}
    ),
    "bad product index": lambda p: comp(p, "btn").update(
        {"product_index": 7}
    ),
    "field not allowed for type": lambda p: comp(p, "name").update(
        {"children": ["img"]}
    ),
    "invalid text variant": lambda p: comp(p, "name").update(
        {"variant": "giant"}
    ),
    "orphan component": lambda p: p["components"].append(
        text("lonely", "Hello")
    ),
    "cycle": lambda p: comp(p, "col").update(
        {"children": ["img", "name", "price", "btn", "root"]}
    ),
    "too many components": lambda p: p["components"].extend(
        text(f"x{i}", "filler") for i in range(70)
    ),
}
 
 
def check_plan(label, raw, products=None):
    products = products or PRODUCTS
    data = build_data_model(products)
    plan = UIPlan.model_validate(raw)
    errors = validate_plan(plan, data)
    if errors:
        print(f"[FAIL] {label}: plan rejected")
        for error in errors:
            print("       -", error)
        return False
 
    messages = plan_to_a2ui(plan, data, products)
    bad = 0
    for message in messages:
        for error in official.iter_errors(message):
            print("       official schema:", error.message[:160])
            bad += 1
 
    if bad:
        print(f"[FAIL] {label}: not valid A2UI")
        return False
 
    print(
        f"[OK]   {label}: accepted, {len(raw['components'])} components, "
        f"3 official A2UI messages VALID"
    )
    return True
 
 
failures = 0
 
print("--- Good plans must be accepted ---")
for label, raw in [
    ("single product", SINGLE),
    ("comparison", COMPARE),
    ("prompt example A (one product)", EXAMPLE_PLAN),
    ("prompt example B (compare)", COMPARE_EXAMPLE_PLAN),
    ("prompt example C (list)", LIST_EXAMPLE_PLAN),
]:
    # Example C needs three fully filled products
    full3 = PRODUCTS[:2] + [dict(PRODUCTS[1], id=9, name="Third Demo")]
    if not check_plan(label, raw, full3 if "(list)" in label else None):
        failures += 1
 
print("\n--- Bad plans must be rejected ---")
for label, fn in BAD_CASES.items():
    raw = mutate(SINGLE, fn)
    try:
        plan = UIPlan.model_validate(raw)
    except Exception as error:
        # The plan format itself (e.g. unknown component type) was refused
        print(f"[OK]   {label}: refused by the format ({type(error).__name__})")
        continue
 
    errors = validate_plan(plan, DATA)
    if errors:
        print(f"[OK]   {label}: rejected -> {errors[0]}")
    else:
        print(f"[FAIL] {label}: was ACCEPTED but must be rejected")
        failures += 1
 
print("\n--- Repair: harmless slips are fixed, real violations are not ---")
 
 
def repaired_errors(raw):
    plan, notes = repair_plan(UIPlan.model_validate(raw))
    return plan, notes, validate_plan(plan, DATA)
 
 
# Slip 1: an empty Row inside the main column
slip1 = mutate(
    SINGLE,
    lambda p: (
        p["components"].append(
            {"id": "tiles", "type": "Row", "children": []}
        ),
        comp(p, "col").update(
            {"children": ["img", "name", "tiles", "price", "btn"]}
        ),
    ),
)
# Slip 2: price and button were created but never listed as children
slip2 = mutate(
    SINGLE,
    lambda p: comp(p, "col").update({"children": ["img", "name"]}),
)
# Slip 3: a Card whose only child is an empty Column (cascade)
slip3 = mutate(
    SINGLE,
    lambda p: (
        p["components"].extend(
            [
                {"id": "box", "type": "Card", "child": "box_col"},
                {"id": "box_col", "type": "Column", "children": []},
            ]
        ),
        comp(p, "col").update(
            {"children": ["img", "name", "box", "price", "btn"]}
        ),
    ),
)
 
# Slip 4: a field that does not belong to the component (seen in real runs)
slip4 = mutate(
    SINGLE,
    lambda p: comp(p, "img").update({"product_index": 1}),
)
 
for label, raw in [
    ("empty Row", slip1),
    ("stray field on an Image", slip4),
    ("loose price and button", slip2),
    ("cascade of empty parts", slip3),
]:
    before = validate_plan(UIPlan.model_validate(raw), DATA)
    plan, notes, after = repaired_errors(raw)
    if before and not after:
        print(f"[OK]   {label}: rejected before repair, accepted after")
        for note in notes:
            print("       repair:", note)
    else:
        print(f"[FAIL] {label}: before={bool(before)} after={after}")
        failures += 1
 
plan, notes, after = repaired_errors(slip2)
last = comp(json.loads(plan.model_dump_json()), "col")["children"]
if last == ["img", "name", "price", "btn"]:
    print("[OK]   loose parts keep their original order:", last)
else:
    print("[FAIL] unexpected order:", last)
    failures += 1
 
# The examples must list keys in the same order as the response schema
from ui_plan import UIComponentSpec
 
schema_order = list(UIComponentSpec.model_fields)
for name, example in [
    ("A", EXAMPLE_PLAN),
    ("B", COMPARE_EXAMPLE_PLAN),
    ("C", LIST_EXAMPLE_PLAN),
]:
    ordered = all(
        [k for k in schema_order if k in item]
        == list(item)
        for item in example["components"]
    )
    if ordered:
        print(f"[OK]   example {name} keys follow the schema order")
    else:
        print(f"[FAIL] example {name} keys are not in the schema order")
        failures += 1
 
# Repair must NOT hide real violations
for label, fn in [
    ("unknown data path", BAD_CASES["unknown data path"]),
    ("digits in fixed text", BAD_CASES["digits in fixed text"]),
    ("action not allowed", BAD_CASES["action not allowed"]),
    ("missing root", BAD_CASES["missing root"]),
]:
    plan, notes, after = repaired_errors(mutate(SINGLE, fn))
    if after:
        print(f"[OK]   {label}: still rejected after repair")
    else:
        print(f"[FAIL] {label}: repair let it through")
        failures += 1
 
print("\nRESULT:", "ALL TESTS PASSED" if failures == 0 else f"{failures} FAILED")
 
 
