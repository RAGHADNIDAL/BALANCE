"""
Ask Gemini to design the interface (the layout only) for a chat answer.
 
Safety rules of this file:
  - Gemini never writes product facts. It only chooses components and
    binds them to data paths. Facts come from PostgreSQL.
  - Every plan is repaired (harmless slips only) and then validated by
    ui_plan.validate_plan.
  - If Gemini fails twice, compose_a2ui returns None and the caller must
    use the existing fixed template (build_product_a2ui).
 
Experiment from the terminal (no app needed):
    python ui_composer.py "compare these two" 1 2
where the numbers are product ids from PostgreSQL.
"""
 
import json
import os
import sys
import time
 
from dotenv import load_dotenv
from google import genai
from google.genai import types
 
from ui_plan import (
    UIPlan,
    build_data_model,
    catalog_prompt,
    plan_to_a2ui,
    repair_plan,
    validate_plan,
)
 
load_dotenv(dotenv_path=".env")
 
# Override from the terminal to try another model:
#   $env:A2UI_MODEL = "<model name>"
MODEL_NAME = os.getenv("A2UI_MODEL", "gemini-3.5-flash-lite")
MAX_ATTEMPTS = 2
 
# $env:A2UI_DEBUG = "1" prints every attempt (raw plan, repairs, problems)
DEBUG = os.getenv("A2UI_DEBUG") == "1"
 
# Filled by every compose_a2ui call (used by eval_ui.py)
LAST_RUN: dict = {
    "attempts": 0,
    "repaired": False,
    "accepted": False,
    "seconds": 0.0,
}
 
 
def _debug(text: str) -> None:
    if DEBUG:
        print(text)
 
 
# ---------------------------------------------------------------------------
# Examples shown to Gemini. They are dumped through the UIPlan model so
# the keys always appear in the SAME ORDER as the response schema
# (id, type, child, children, text, ..., align, justify, ...).
# ---------------------------------------------------------------------------
 
METRICS = [
    ("cal", "caloriesLabel", "Calories"),
    ("pro", "proteinLabel", "Protein"),
    ("carb", "carbsLabel", "Carbs"),
    ("fat", "fatLabel", "Fat"),
]
 
 
def _ordered(components: list[dict]) -> dict:
    plan = UIPlan.model_validate({"components": components})
    return plan.model_dump(mode="json", exclude_none=True)
 
 
def _rich_example() -> dict:
    """EXAMPLE A: a complete card for one product."""
    components = [
        {"id": "root", "type": "Card", "child": "col"},
        {
            "id": "col",
            "type": "Column",
            "children": [
                "img", "name", "desc", "tiles", "div1",
                "ing_title", "ing_text", "div2", "price", "btn",
            ],
        },
        {
            "id": "img",
            "type": "Image",
            "image_path": "/products/0/imageUrl",
            "variant": "largeFeature",
        },
        {
            "id": "name",
            "type": "Text",
            "text_path": "/products/0/name",
            "variant": "h3",
        },
        {
            "id": "desc",
            "type": "Text",
            "text_path": "/products/0/description",
            "variant": "body",
        },
        {
            "id": "tiles",
            "type": "Row",
            "justify": "spaceBetween",
            "children": [f"t_{key}" for key, _, _ in METRICS],
        },
    ]
 
    for key, field, label in METRICS:
        components += [
            {"id": f"t_{key}", "type": "Card", "child": f"t_{key}_col"},
            {
                "id": f"t_{key}_col",
                "type": "Column",
                "align": "center",
                "children": [f"t_{key}_val", f"t_{key}_lbl"],
            },
            {
                "id": f"t_{key}_val",
                "type": "Text",
                "text_path": f"/products/0/{field}",
                "variant": "h5",
            },
            {
                "id": f"t_{key}_lbl",
                "type": "Text",
                "text": label,
                "variant": "caption",
            },
        ]
 
    components += [
        {"id": "div1", "type": "Divider"},
        {
            "id": "ing_title",
            "type": "Text",
            "text": "INGREDIENTS",
            "variant": "caption",
        },
        {
            "id": "ing_text",
            "type": "Text",
            "text_path": "/products/0/ingredients",
            "variant": "body",
        },
        {"id": "div2", "type": "Divider"},
        {
            "id": "price",
            "type": "Text",
            "text_path": "/products/0/priceLabel",
            "variant": "h3",
        },
        {
            "id": "btn",
            "type": "Button",
            "child": "btn_label",
            "action": "add_to_cart",
            "product_index": 0,
            "variant": "primary",
        },
        {"id": "btn_label", "type": "Text", "text": "+ Add to Cart"},
    ]
 
    return _ordered(components)
 
 
def _compare_example() -> dict:
    """EXAMPLE B: two products side by side with the same metrics."""
    components = [
        {"id": "root", "type": "Card", "child": "col"},
        {"id": "col", "type": "Column", "children": ["title", "row"]},
        {
            "id": "title",
            "type": "Text",
            "text": "Comparison",
            "variant": "h4",
        },
        {
            "id": "row",
            "type": "Row",
            "justify": "spaceBetween",
            "children": ["p0", "p1"],
        },
    ]
 
    for i in (0, 1):
        kids = [f"p{i}_img", f"p{i}_name"]
        for key, _, _ in METRICS:
            kids += [f"p{i}_{key}_lbl", f"p{i}_{key}_val"]
        kids += [f"p{i}_price", f"p{i}_btn"]
 
        components += [
            {
                "id": f"p{i}",
                "type": "Column",
                "children": kids,
                "align": "center",
            },
            {
                "id": f"p{i}_img",
                "type": "Image",
                "image_path": f"/products/{i}/imageUrl",
                "variant": "smallFeature",
            },
            {
                "id": f"p{i}_name",
                "type": "Text",
                "text_path": f"/products/{i}/name",
                "variant": "h5",
            },
        ]
        for key, field, label in METRICS:
            components += [
                {
                    "id": f"p{i}_{key}_lbl",
                    "type": "Text",
                    "text": label,
                    "variant": "caption",
                },
                {
                    "id": f"p{i}_{key}_val",
                    "type": "Text",
                    "text_path": f"/products/{i}/{field}",
                    "variant": "body",
                },
            ]
        components += [
            {
                "id": f"p{i}_price",
                "type": "Text",
                "text_path": f"/products/{i}/priceLabel",
                "variant": "h4",
            },
            {
                "id": f"p{i}_btn",
                "type": "Button",
                "child": f"p{i}_btn_label",
                "action": "add_to_cart",
                "product_index": i,
                "variant": "primary",
            },
            {
                "id": f"p{i}_btn_label",
                "type": "Text",
                "text": "+ Add",
            },
        ]
 
    return _ordered(components)
 
 
def _list_example() -> dict:
    """EXAMPLE C: compact list for 3 or more products."""
    components = [
        {"id": "root", "type": "Card", "child": "col"},
        {
            "id": "col",
            "type": "Column",
            "children": ["title"] + [f"item{i}" for i in range(3)],
        },
        {
            "id": "title",
            "type": "Text",
            "text": "Top picks",
            "variant": "h4",
        },
    ]
    for i in range(3):
        components += [
            {"id": f"item{i}", "type": "Card", "child": f"item{i}_col"},
            {
                "id": f"item{i}_col",
                "type": "Column",
                "children": [f"item{i}_row", f"item{i}_btn"],
            },
            {
                "id": f"item{i}_row",
                "type": "Row",
                "children": [f"item{i}_img", f"item{i}_info"],
            },
            {
                "id": f"item{i}_img",
                "type": "Image",
                "image_path": f"/products/{i}/imageUrl",
                "variant": "icon",
            },
            {
                "id": f"item{i}_info",
                "type": "Column",
                "children": [
                    f"item{i}_name",
                    f"item{i}_stat",
                    f"item{i}_price",
                ],
            },
            {
                "id": f"item{i}_name",
                "type": "Text",
                "text_path": f"/products/{i}/name",
                "variant": "h5",
            },
            {
                "id": f"item{i}_stat",
                "type": "Text",
                "text_path": f"/products/{i}/caloriesLabel",
                "variant": "caption",
            },
            {
                "id": f"item{i}_price",
                "type": "Text",
                "text_path": f"/products/{i}/priceLabel",
                "variant": "body",
            },
            {
                "id": f"item{i}_btn",
                "type": "Button",
                "child": f"item{i}_btn_label",
                "action": "add_to_cart",
                "product_index": i,
                "variant": "borderless",
            },
            {
                "id": f"item{i}_btn_label",
                "type": "Text",
                "text": "+ Add",
            },
        ]
    return _ordered(components)
 
 
EXAMPLE_PLAN = _rich_example()
COMPARE_EXAMPLE_PLAN = _compare_example()
LIST_EXAMPLE_PLAN = _list_example()
 
SYSTEM_INSTRUCTION = (
    "You are the interface designer for BALANCE, a healthy food store "
    "shown inside a mobile chat. Design the layout of the answer card "
    "for the customer's request.\n\n"
    "You return a flat list of components (a plan). You do NOT write "
    "product facts. Every name, price, nutrition value, description, "
    "ingredient and image must be bound with text_path or image_path.\n\n"
    "HARD RULES:\n"
    "- Use only the allowed components and fields.\n"
    "- Every Column and Row MUST include its 'children' list. Never "
    "leave 'children' out, and never create an empty container.\n"
    "- Every Card and Button MUST include its 'child'.\n"
    "- The top component has id 'root' and is a Card whose child is a "
    "Column.\n"
    "- Fixed text (field 'text') is only for short labels such as "
    "'Calories', 'INGREDIENTS' or '+ Add to Cart'. It must never "
    "contain digits or product names.\n"
    "- Write fixed labels in the SAME LANGUAGE as the customer's "
    "request. For an Arabic request use Arabic labels (for example "
    "'البروتين', 'السعرات', 'المكونات', 'أضف للسلة'). Product facts "
    "stay exactly as bound from the data.\n"
    "- Only bind to fields listed as available for that product. "
    "Never bind to a field that a product does not have.\n"
    "- Every product you show gets its own Button with action "
    "add_to_cart and the right product_index, whose child is a Text.\n"
    "- Every component must be connected to root, with one parent.\n\n"
    "DESIGN GUIDANCE (mobile screen, narrow width):\n"
    "Think like a product designer. First decide what the customer "
    "really wants to know, then build the card around THAT. Different "
    "requests must produce visibly different layouts.\n"
    "- Asking about ingredients or what is inside: make the ingredients "
    "text the main part, right under the name. Skip the nutrition "
    "tiles or show only a short calories line.\n"
    "- Asking about protein, calories, carbs or fat (best, highest, "
    "lowest): make THAT metric the hero, in a large variant (h2 or "
    "h3) next to the name. Show the other metrics small or leave "
    "them out.\n"
    "- Asking about price, cheap or budget: lead with the price in a "
    "large variant, keep the rest short.\n"
    "- Asking for a recommendation or just the name of a product: use "
    "the image, name, description, price and button. Add nutrition "
    "tiles only if they help.\n"
    "- Comparing two products: side by side with the SAME metrics "
    "(Example B).\n"
    "- Three or more products: a compact list, one small card per "
    "product, with one or two facts each (Example C). Never repeat "
    "the full rich card for each.\n"
    "- A word inside a product name (such as 'protein' in 'Protein "
    "Brownie') is NOT a request to focus on that nutrient.\n"
    "- Choose image variants to fit the layout (largeFeature for a "
    "hero image, smallFeature or icon for lists).\n"
    "- Keep it clean: use Dividers sparingly and short labels.\n"
    "- Never show a protein, carbs or fat number alone: '44.5g' means "
    "nothing. Put a short fixed label Text with the metric name (for "
    "example 'Protein' or 'البروتين') right next to it, inside the "
    "same Row or Column.\n"
    "- Exactly ONE Button per product, and it means add to cart. NEVER "
    "create a customize, edit or modify button, even if the customer "
    "asks for one: the system adds the real customize button itself.\n"
    "- The examples below only show how the format works. Do NOT copy "
    "them. Build a new layout for this request.\n\n"
    + catalog_prompt()
    + "\nEXAMPLE A (one product, product 0):\n"
    + json.dumps(EXAMPLE_PLAN)
    + "\n\nEXAMPLE B (compare product 0 and product 1):\n"
    + json.dumps(COMPARE_EXAMPLE_PLAN)
    + "\n\nEXAMPLE C (compact list of 3 products):\n"
    + json.dumps(LIST_EXAMPLE_PLAN)
)
 
 
def _describe_products(data_model: dict) -> str:
    lines = []
    for index, product in enumerate(data_model["products"]):
        fields = ", ".join(product.keys())
        lines.append(
            f"Product {index}: {json.dumps(product, ensure_ascii=False)}\n"
            f"  available fields: {fields}"
        )
    return "\n".join(lines)
 
 
def _ask_gemini(
    message: str,
    data_model: dict,
    feedback: str,
) -> UIPlan:
    key = os.getenv("GEMINI_API_KEY")
    if not key:
        raise RuntimeError("GEMINI_API_KEY is missing")
 
    client = genai.Client(api_key=key)
 
    contents = (
        f"Customer request:\n{message}\n\n"
        f"Products to show (index = position in /products):\n"
        f"{_describe_products(data_model)}"
    )
    if feedback:
        contents += f"\n\n{feedback}"
 
    response = client.models.generate_content(
        model=MODEL_NAME,
        contents=contents,
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_INSTRUCTION,
            response_mime_type="application/json",
            response_schema=UIPlan,
            temperature=0.7,
        ),
    )
 
    if response.parsed is None:
        raise ValueError("Gemini did not return a valid plan")
 
    return UIPlan.model_validate(response.parsed)
 
 
def compose_a2ui(
    message: str,
    products: list[dict],
) -> tuple[list[dict] | None, list[str]]:
    """
    Returns (a2ui_messages, problems).
    a2ui_messages is None when no safe plan could be produced.
    """
    LAST_RUN.update(
        attempts=0, repaired=False, accepted=False, seconds=0.0
    )
    run_started = time.perf_counter()
 
    if not products:
        return None, ["No products to show."]
 
    data_model = build_data_model(products)
    feedback = ""
    problems: list[str] = []
 
    for attempt in range(1, MAX_ATTEMPTS + 1):
        LAST_RUN["attempts"] = attempt
        started = time.perf_counter()
 
        try:
            plan = _ask_gemini(message, data_model, feedback)
        except Exception as error:  # network, quota, bad output...
            problems = [f"Gemini call failed: {error}"]
            feedback = ""
            _debug(f"[attempt {attempt}] FAILED: {error}")
            continue
 
        elapsed = time.perf_counter() - started
        raw_json = plan.model_dump_json(exclude_none=True)
 
        plan, notes = repair_plan(plan)
        problems = validate_plan(plan, data_model)
 
        _debug(
            f"[attempt {attempt}] {elapsed:.1f}s, "
            f"{len(plan.components)} components after repair"
        )
        for note in notes:
            _debug(f"  repair: {note}")
        for problem in problems:
            _debug(f"  problem: {problem}")
        _debug(f"  raw plan from Gemini: {raw_json}")
 
        if not problems:
            LAST_RUN.update(
                repaired=bool(notes),
                accepted=True,
                seconds=time.perf_counter() - run_started,
            )
            return plan_to_a2ui(plan, data_model, products), []
 
        feedback = (
            "Your previous plan was rejected. Fix these problems and "
            "return a new complete plan:\n- "
            + "\n- ".join(problems[:10])
        )
 
    LAST_RUN["seconds"] = time.perf_counter() - run_started
    return None, problems
 
 
def product_to_dict(product) -> dict:
    """Convert a database Product row into the dict used by ui_plan."""
    return {
        "id": product.id,
        "name": product.name,
        "price": float(product.price),
        "description": product.description,
        "image_url": product.image_url,
        "calories": product.calories,
        "protein": (
            float(product.protein_g)
            if product.protein_g is not None
            else None
        ),
        "carbs": (
            float(product.carbs_g)
            if product.carbs_g is not None
            else None
        ),
        "fat": (
            float(product.fat_g)
            if product.fat_g is not None
            else None
        ),
        "ingredients": product.ingredients,
    }
 
 
if __name__ == "__main__":
    from sqlalchemy import select
 
    from database import SessionLocal
    from models import Product
 
    if len(sys.argv) < 3:
        print('Usage: python ui_composer.py "request" id1 [id2 ...]')
        sys.exit(1)
 
    request_text = sys.argv[1]
    wanted_ids = [int(value) for value in sys.argv[2:]]
 
    db = SessionLocal()
    try:
        rows = db.scalars(
            select(Product).where(Product.id.in_(wanted_ids))
        ).all()
        by_id = {row.id: row for row in rows}
        chosen = [
            product_to_dict(by_id[i]) for i in wanted_ids if i in by_id
        ]
    finally:
        db.close()
 
    print(f"Request : {request_text}")
    print(f"Products: {[p['name'] for p in chosen]}")
 
    messages, problems = compose_a2ui(request_text, chosen)
 
    if messages is None:
        print("\nRESULT: FALLBACK (no safe plan from Gemini)")
        for problem in problems:
            print("  -", problem)
    else:
        components = messages[1]["updateComponents"]["components"]
        print(f"\nRESULT: ACCEPTED, {len(components)} components")
        print(json.dumps(components, ensure_ascii=False, indent=1))
 
