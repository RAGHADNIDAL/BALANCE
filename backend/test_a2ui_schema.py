import json
from pathlib import Path
from jsonschema import Draft202012Validator
from referencing import Registry, Resource
from a2ui_builder import build_product_a2ui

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

validator = Draft202012Validator(server, registry=registry)

messages = build_product_a2ui(
    {"id": 1, "name": "Protein Brownie", "price": 2.75}
)

problems = 0
for i, message in enumerate(messages, 1):
    errors = list(validator.iter_errors(message))
    print(f"Message {i}: {'VALID' if not errors else 'INVALID'}")
    for error in errors[:3]:
        print("   -", error.message[:200])
        problems += 1

print("RESULT:", "ALL VALID" if problems == 0 else "ERRORS FOUND")