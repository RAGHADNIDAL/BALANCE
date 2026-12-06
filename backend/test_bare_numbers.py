"""A protein / carbs / fat number must never appear without a label."""
import json
 
from ui_plan import UIPlan, build_data_model, validate_plan
 
DATA = build_data_model(
    [{"id": 1, "name": "Tuna Bowl", "price": 5.0, "protein": 44.5,
      "calories": 511}]
)
 
 
def plan(children, extra):
    return UIPlan.model_validate(
        {
            "components": [
                {"id": "root", "type": "Card", "child": "col"},
                {"id": "col", "type": "Column", "children": children},
                *extra,
            ]
        }
    )
 
 
name = {"id": "name", "type": "Text", "text_path": "/products/0/name"}
bare = {"id": "pro", "type": "Text",
        "text_path": "/products/0/proteinLabel"}
label = {"id": "lbl", "type": "Text", "text": "Protein"}
calories = {"id": "cal", "type": "Text",
            "text_path": "/products/0/caloriesLabel"}
 
failures = 0
 
 
def check(title, condition):
    global failures
    print(f"[{'OK' if condition else 'FAIL'}] {title}")
    failures += 0 if condition else 1
 
 
bad = validate_plan(plan(["name", "pro"], [name, bare]), DATA)
check("bare protein number is rejected", any("without a label" in e for e in bad))
 
good = validate_plan(plan(["name", "lbl", "pro"], [name, label, bare]), DATA)
check("protein number with a label is accepted", good == [])
 
kcal = validate_plan(plan(["name", "cal"], [name, calories]), DATA)
check("calories ('511 kcal') needs no extra label", kcal == [])
 
print("\nRESULT:", "ALL TESTS PASSED" if failures == 0 else f"{failures} FAILED")
raise SystemExit(1 if failures else 0)
 
