"""
BALANCE UI planning layer for A2UI.
 
The AI decides the LAYOUT of the interface (which components, in what
order). It never writes product facts: names, prices, nutrition and image
URLs always come from PostgreSQL through data bindings.
 
This file has no AI calls. It contains:
  1. The component catalog the AI is allowed to use
  2. The plan format the AI must return (UIPlan)
  3. A strict validator for AI plans
  4. A converter from a valid plan to official A2UI v0.9 messages
"""
 
import re
import uuid
from enum import Enum
 
from pydantic import BaseModel, Field
 
from a2ui_builder import (
    clean_description,
    customize_button_components,
    has_arabic,
)
 
CATALOG_ID = (
    "https://a2ui.org/specification/"
    "v0_9/catalogs/basic/catalog.json"
)
 
 
# ---------------------------------------------------------------------------
# 1. Catalog: what the AI is allowed to use
# ---------------------------------------------------------------------------
 
class ComponentType(str, Enum):
    CARD = "Card"
    COLUMN = "Column"
    ROW = "Row"
    TEXT = "Text"
    IMAGE = "Image"
    BUTTON = "Button"
    DIVIDER = "Divider"
 
 
TEXT_VARIANTS = {"h1", "h2", "h3", "h4", "h5", "caption", "body"}
IMAGE_VARIANTS = {
    "icon", "avatar", "smallFeature",
    "mediumFeature", "largeFeature", "header",
}
BUTTON_VARIANTS = {"default", "primary", "borderless"}
JUSTIFY_VALUES = {
    "start", "center", "end",
    "spaceBetween", "spaceAround", "spaceEvenly", "stretch",
}
ALIGN_VALUES = {"start", "center", "end", "stretch"}
 
# The AI must never create a customize/edit button. The server adds the
# real customize button itself, so a fake one would only add to the cart.
CUSTOMIZE_WORDS = re.compile(
    r"(\u062a\u062e\u0635\u064a\u0635|\u062a\u0639\u062f\u064a\u0644|customi[sz]|modify|\bedit\b)",
    re.IGNORECASE,
)
 
# Actions the AI may attach to a Button
ALLOWED_ACTIONS = {"add_to_cart"}
 
# Fields (per product) that exist in the data model
PRODUCT_FIELDS = [
    "name", "priceLabel", "imageUrl", "description",
    "caloriesLabel", "proteinLabel", "carbsLabel", "fatLabel",
    "ingredients",
]
 
# Which optional fields each component type may use
ALLOWED_FIELDS = {
    ComponentType.CARD: {"child"},
    ComponentType.COLUMN: {"children", "align", "justify"},
    ComponentType.ROW: {"children", "align", "justify"},
    ComponentType.TEXT: {"text", "text_path", "variant"},
    ComponentType.IMAGE: {"image_path", "variant"},
    ComponentType.BUTTON: {"child", "action", "product_index", "variant"},
    ComponentType.DIVIDER: set(),
}
OPTIONAL_FIELDS = [
    "child", "children", "text", "text_path", "variant",
    "align", "justify", "image_path", "action", "product_index",
]
 
# protein / carbs / fat values are only "44.5g": they need a label
BARE_NUMBER_PATH = re.compile(r"/(protein|carbs|fat)Label$")
 
MAX_COMPONENTS = 60
MAX_DEPTH = 8
MAX_LITERAL_LENGTH = 60
 
 
# ---------------------------------------------------------------------------
# 2. Plan format returned by the AI (flat list of components)
# ---------------------------------------------------------------------------
 
class UIComponentSpec(BaseModel):
    id: str = Field(
        description=(
            "Unique id of this component. "
            "The top component must use the id 'root'."
        )
    )
    type: ComponentType
    child: str | None = Field(
        default=None,
        description="Card or Button only: id of the single child.",
    )
    children: list[str] | None = Field(
        default=None,
        description="Column or Row only: ids of the children, in order.",
    )
    text: str | None = Field(
        default=None,
        description=(
            "Text only: a short fixed label. It must contain NO digits "
            "and NO product names."
        ),
    )
    text_path: str | None = Field(
        default=None,
        description=(
            "Text only: data path such as /products/0/name. "
            "Use this for every product fact."
        ),
    )
    variant: str | None = Field(
        default=None,
        description=(
            "Text: h1 h2 h3 h4 h5 caption body. "
            "Image: icon avatar smallFeature mediumFeature "
            "largeFeature header. Button: default primary borderless."
        ),
    )
    align: str | None = Field(
        default=None,
        description="Column or Row: start center end stretch.",
    )
    justify: str | None = Field(
        default=None,
        description=(
            "Column or Row: start center end spaceBetween "
            "spaceAround spaceEvenly stretch."
        ),
    )
    image_path: str | None = Field(
        default=None,
        description="Image only: path like /products/0/imageUrl.",
    )
    action: str | None = Field(
        default=None,
        description="Button only: the action name. Allowed: add_to_cart.",
    )
    product_index: int | None = Field(
        default=None,
        description="Button only: index of the product in /products.",
    )
 
 
class UIPlan(BaseModel):
    components: list[UIComponentSpec] = Field(
        description="Flat list of components. One must have id 'root'."
    )
 
 
def catalog_prompt() -> str:
    """Describe the catalog to the AI in plain text."""
    return (
        "ALLOWED COMPONENTS (use nothing else):\n"
        "- Card: a container. Fields: child.\n"
        "- Column: vertical layout. Fields: children, align, justify.\n"
        "- Row: horizontal layout. Fields: children, align, justify.\n"
        "- Text: Fields: text OR text_path, variant "
        "(h1 h2 h3 h4 h5 caption body).\n"
        "- Image: Fields: image_path, variant "
        "(smallFeature mediumFeature largeFeature header).\n"
        "- Button: Fields: child (a Text component), "
        "action (add_to_cart), product_index, variant.\n"
        "- Divider: a thin line. No fields.\n"
        "PRODUCT DATA FIELDS (bind with text_path / image_path): "
        + ", ".join(PRODUCT_FIELDS)
        + ".\n"
    )
 
 
# ---------------------------------------------------------------------------
# Data model (built from real database products, never by the AI)
# ---------------------------------------------------------------------------
 
def _format_number(value) -> str:
    number = float(value)
    return str(int(number)) if number.is_integer() else f"{number:g}"
 
 
def build_data_model(products: list[dict]) -> dict:
    """
    products: dicts with keys id, name, price, description, image_url,
    calories, protein, carbs, fat, ingredients (None when unknown).
    Only fields that really have a value are included.
    """
    items = []
 
    for product in products:
        item = {
            "name": product["name"],
            "priceLabel": f"{float(product['price']):.2f} JOD",
        }
 
        if product.get("image_url"):
            item["imageUrl"] = product["image_url"]
        if clean_description(product.get("description")):
            item["description"] = clean_description(
                product.get("description")
            )
        if product.get("calories") is not None:
            item["caloriesLabel"] = f"{product['calories']} kcal"
        if product.get("protein") is not None:
            item["proteinLabel"] = f"{_format_number(product['protein'])}g"
        if product.get("carbs") is not None:
            item["carbsLabel"] = f"{_format_number(product['carbs'])}g"
        if product.get("fat") is not None:
            item["fatLabel"] = f"{_format_number(product['fat'])}g"
        if product.get("ingredients"):
            item["ingredients"] = product["ingredients"]
 
        items.append(item)
 
    return {"products": items}
 
 
def resolve_path(data: dict, path: str):
    """Return (found, value) for a path like /products/0/name."""
    current = data
 
    for part in path.split("/"):
        if part == "":
            continue
        if isinstance(current, list):
            if not part.isdigit() or int(part) >= len(current):
                return False, None
            current = current[int(part)]
        elif isinstance(current, dict):
            if part not in current:
                return False, None
            current = current[part]
        else:
            return False, None
 
    return True, current
 
 
# ---------------------------------------------------------------------------
# 3. Strict validation of an AI plan
# ---------------------------------------------------------------------------
 
def validate_plan(plan: UIPlan, data_model: dict) -> list[str]:
    """Return a list of problems. An empty list means the plan is safe."""
    errors: list[str] = []
    components = plan.components
 
    if not components:
        return ["The plan is empty."]
 
    if len(components) > MAX_COMPONENTS:
        errors.append(
            f"Too many components ({len(components)}). "
            f"Maximum is {MAX_COMPONENTS}."
        )
 
    ids = [component.id for component in components]
    duplicates = sorted({i for i in ids if ids.count(i) > 1})
    if duplicates:
        errors.append(f"Duplicate component ids: {duplicates}")
 
    by_id = {component.id: component for component in components}
 
    if "root" not in by_id:
        errors.append("There is no component with id 'root'.")
        return errors
 
    if by_id["root"].type not in (ComponentType.CARD, ComponentType.COLUMN):
        errors.append("The root component must be a Card or a Column.")
 
    products = data_model.get("products", [])
    product_names = [
        str(p["name"]).lower()
        for p in products
        if len(str(p.get("name", ""))) >= 3
    ]
 
    references: dict[str, list[str]] = {}
    buttons_per_product: dict[int, int] = {}
 
    for component in components:
        label = f"'{component.id}' ({component.type.value})"
        allowed = ALLOWED_FIELDS[component.type]
 
        # Fields that do not belong to this component type
        for field in OPTIONAL_FIELDS:
            value = getattr(component, field)
            if value in (None, [], "") or field in allowed:
                continue
            errors.append(f"{label} must not use the field '{field}'.")
 
        kind = component.type
 
        if kind == ComponentType.CARD:
            if not component.child:
                errors.append(f"{label} needs a 'child'.")
 
        if kind in (ComponentType.COLUMN, ComponentType.ROW):
            if not component.children:
                errors.append(f"{label} needs a non-empty 'children'.")
            if component.align and component.align not in ALIGN_VALUES:
                errors.append(f"{label} has an invalid align.")
            if component.justify and component.justify not in JUSTIFY_VALUES:
                errors.append(f"{label} has an invalid justify.")
 
        if kind == ComponentType.TEXT:
            has_text = component.text is not None
            has_path = component.text_path is not None
            if has_text == has_path:
                errors.append(
                    f"{label} needs exactly one of 'text' or 'text_path'."
                )
            if component.variant and component.variant not in TEXT_VARIANTS:
                errors.append(f"{label} has an invalid text variant.")
 
            if has_text:
                literal = component.text or ""
                if len(literal) > MAX_LITERAL_LENGTH:
                    errors.append(f"{label} has a text that is too long.")
                if any(ch.isdigit() for ch in literal):
                    errors.append(
                        f"{label} has digits in a fixed text. Numbers "
                        "must come from data paths."
                    )
                lowered = literal.lower()
                if any(name in lowered for name in product_names):
                    errors.append(
                        f"{label} contains a product name in a fixed text. "
                        "Use text_path instead."
                    )
 
            if has_path:
                found, value = resolve_path(
                    data_model, component.text_path or ""
                )
                if not found or not isinstance(value, str):
                    errors.append(
                        f"{label} uses the unknown path "
                        f"'{component.text_path}'."
                    )
 
        if kind == ComponentType.IMAGE:
            path = component.image_path or ""
            found, value = resolve_path(data_model, path)
            if not found or not path.endswith("/imageUrl"):
                errors.append(
                    f"{label} needs an image_path ending with /imageUrl "
                    "that exists in the data."
                )
            if component.variant and component.variant not in IMAGE_VARIANTS:
                errors.append(f"{label} has an invalid image variant.")
 
        if kind == ComponentType.BUTTON:
            if not component.child:
                errors.append(f"{label} needs a 'child' Text component.")
            if component.action not in ALLOWED_ACTIONS:
                errors.append(
                    f"{label} has an action that is not allowed. "
                    f"Allowed: {sorted(ALLOWED_ACTIONS)}."
                )
            index = component.product_index
            if index is None or not 0 <= index < len(products):
                errors.append(f"{label} has an invalid product_index.")
            if (
                component.variant
                and component.variant not in BUTTON_VARIANTS
            ):
                errors.append(f"{label} has an invalid button variant.")
 
            label_spec = by_id.get(component.child or "")
            label_text = (label_spec.text or "") if label_spec else ""
            if CUSTOMIZE_WORDS.search(label_text):
                errors.append(
                    f"{label} looks like a customize/edit button. Never "
                    "create one: the system adds the customize button "
                    "itself. A Button may only mean add to cart."
                )
            if index is not None:
                buttons_per_product[index] = (
                    buttons_per_product.get(index, 0) + 1
                )
 
        refs = []
        if component.child:
            refs.append(component.child)
        refs.extend(component.children or [])
        references[component.id] = refs
 
        for ref in refs:
            if ref not in by_id:
                errors.append(f"{label} points to a missing component '{ref}'.")
 
        if kind == ComponentType.BUTTON and component.child in by_id:
            if by_id[component.child].type != ComponentType.TEXT:
                errors.append(f"{label} child must be a Text component.")
 
    # A protein / carbs / fat number alone ("44.5g") means nothing to the
    # customer: its container needs a fixed label Text next to it.
    parent_of: dict[str, str] = {}
    for parent_id, refs in references.items():
        for ref in refs:
            parent_of[ref] = parent_id
 
    for component in components:
        if (
            component.type != ComponentType.TEXT
            or not component.text_path
            or not BARE_NUMBER_PATH.search(component.text_path)
        ):
            continue
        siblings = references.get(parent_of.get(component.id, ""), [])
        has_label = any(
            sibling != component.id
            and sibling in by_id
            and by_id[sibling].type == ComponentType.TEXT
            and by_id[sibling].text is not None
            for sibling in siblings
        )
        if not has_label:
            errors.append(
                f"'{component.id}' shows a nutrient number without a "
                "label. Put a short fixed Text with the metric name "
                "(for example 'Protein') in the same Row or Column."
            )
 
    for index, count in sorted(buttons_per_product.items()):
        if count > 1:
            errors.append(
                f"Product {index} has {count} buttons. Use exactly one "
                "add-to-cart Button per product."
            )
 
    # Graph checks: every component has one parent, no cycles, all reachable
    parent_count: dict[str, int] = {}
    for refs in references.values():
        for ref in refs:
            parent_count[ref] = parent_count.get(ref, 0) + 1
 
    for component_id, count in parent_count.items():
        if count > 1 and component_id in by_id:
            errors.append(f"Component '{component_id}' has {count} parents.")
    if parent_count.get("root"):
        errors.append("The root component must not be a child of another.")
 
    reachable: set[str] = set()
    cycle_found = False
 
    def walk(component_id: str, trail: tuple[str, ...]) -> None:
        nonlocal cycle_found
        if component_id in trail:
            cycle_found = True
            return
        if component_id not in by_id:
            return
        if len(trail) >= MAX_DEPTH:
            errors.append(f"The plan is nested deeper than {MAX_DEPTH}.")
            return
        reachable.add(component_id)
        for ref in references.get(component_id, []):
            walk(ref, trail + (component_id,))
 
    walk("root", ())
 
    if cycle_found:
        errors.append("The plan contains a cycle.")
 
    unreachable = sorted(set(by_id) - reachable)
    if unreachable:
        errors.append(f"Components not connected to root: {unreachable}")
 
    # Remove repeated messages while keeping order
    seen = set()
    unique_errors = []
    for error in errors:
        if error not in seen:
            seen.add(error)
            unique_errors.append(error)
 
    return unique_errors
 
 
# ---------------------------------------------------------------------------
# 3b. Repair of harmless structural slips (runs BEFORE validation)
# ---------------------------------------------------------------------------
 
def repair_plan(plan: UIPlan) -> tuple[UIPlan, list[str]]:
    """
    Fix the structural slips a small AI model often makes:
      0. fields that do not belong to the component type are removed
      1. references to components that do not exist are removed
      2. containers that ended up empty are removed
      3. parts not connected to root are appended to the main Column
 
    The repaired plan is still fully validated afterwards, so repair can
    never let an unsafe plan through. Returns (plan, notes).
    """
    notes: list[str] = []
    components = [c.model_copy(deep=True) for c in plan.components]
 
    # Step 0: remove stray fields that do not belong to the component type
    for c in components:
        for field in OPTIONAL_FIELDS:
            value = getattr(c, field)
            if value in (None, [], "") or field in ALLOWED_FIELDS[c.type]:
                continue
            setattr(c, field, None)
            notes.append(f"removed stray field '{field}' from '{c.id}'")
 
    # Steps 1 and 2, repeated until nothing changes
    while True:
        ids = {c.id for c in components}
 
        for c in components:
            if c.children is not None:
                kept = [k for k in c.children if k in ids]
                if len(kept) != len(c.children):
                    notes.append(f"removed missing children of '{c.id}'")
                c.children = kept
 
        drop: set[str] = set()
        for c in components:
            if c.id == "root":
                continue
            if c.type in (ComponentType.COLUMN, ComponentType.ROW):
                if not c.children:
                    drop.add(c.id)
            elif c.type in (ComponentType.CARD, ComponentType.BUTTON):
                if not c.child or c.child not in ids:
                    drop.add(c.id)
 
        if not drop:
            break
 
        notes.append(f"removed empty parts: {sorted(drop)}")
        components = [c for c in components if c.id not in drop]
        for c in components:
            if c.children:
                c.children = [k for k in c.children if k not in drop]
 
    # Step 3: attach loose parts to the main Column
    by_id = {c.id: c for c in components}
    if "root" not in by_id:
        return UIPlan(components=components), notes
 
    refs = {
        c.id: ([c.child] if c.child else []) + list(c.children or [])
        for c in components
    }
 
    reachable: set[str] = set()
    stack = ["root"]
    while stack:
        current = stack.pop()
        if current in reachable:
            continue
        reachable.add(current)
        stack.extend(r for r in refs[current] if r in by_id)
 
    referenced = {r for items in refs.values() for r in items}
    loose = [
        c.id
        for c in components
        if c.id not in reachable and c.id not in referenced
    ]
 
    root = by_id["root"]
    main = root if root.type == ComponentType.COLUMN else by_id.get(
        root.child or ""
    )
 
    if loose and main is not None and main.type == ComponentType.COLUMN:
        main.children = (main.children or []) + loose
        notes.append(f"attached loose parts to '{main.id}': {loose}")
 
    return UIPlan(components=components), notes
 
 
# ---------------------------------------------------------------------------
# 4. Convert a VALID plan into official A2UI v0.9 messages
# ---------------------------------------------------------------------------
 
def plan_to_a2ui(
    plan: UIPlan,
    data_model: dict,
    products: list[dict],
) -> list[dict]:
    surface_id = f"ui_{uuid.uuid4().hex[:8]}"
    a2ui_components = []
 
    for spec in plan.components:
        item: dict = {"id": spec.id, "component": spec.type.value}
 
        if spec.type == ComponentType.CARD:
            item["child"] = spec.child
 
        elif spec.type in (ComponentType.COLUMN, ComponentType.ROW):
            item["children"] = list(spec.children or [])
            if spec.align:
                item["align"] = spec.align
            if spec.justify:
                item["justify"] = spec.justify
 
        elif spec.type == ComponentType.TEXT:
            if spec.text is not None:
                item["text"] = spec.text
            else:
                item["text"] = {"path": spec.text_path}
            if spec.variant:
                item["variant"] = spec.variant
 
        elif spec.type == ComponentType.IMAGE:
            item["url"] = {"path": spec.image_path}
            item["fit"] = "contain"
            if spec.variant:
                item["variant"] = spec.variant
            # Accessibility text: the product name
            prefix = (spec.image_path or "").rsplit("/", 1)[0]
            item["description"] = {"path": f"{prefix}/name"}
 
        elif spec.type == ComponentType.BUTTON:
            product = products[spec.product_index or 0]
            item["child"] = spec.child
            # The server decides the look: one clear primary button
            item["variant"] = "primary"
            # Values come from the database, never from the AI
            cart_context = {
                "productId": product["id"],
                "name": product["name"],
                "price": float(product["price"]),
            }
            # The image is sent only when it exists (null is not allowed)
            if product.get("image_url"):
                cart_context["imageUrl"] = product["image_url"]
 
            item["action"] = {
                "event": {
                    "name": spec.action,
                    "context": cart_context,
                }
            }
 
        a2ui_components.append(item)
 
    # Customizable meals get a "customize" button right before their
    # add-to-cart button. The server adds it, not the AI.
    specs_by_id = {spec.id: spec for spec in plan.components}
    for spec in plan.components:
        if (
            spec.type != ComponentType.BUTTON
            or spec.action != "add_to_cart"
        ):
            continue
 
        product = products[spec.product_index or 0]
        if not product.get("customizable"):
            continue
 
        parent = next(
            (
                c
                for c in a2ui_components
                if spec.id in c.get("children", [])
            ),
            None,
        )
        if parent is None:
            continue
 
        label_spec = specs_by_id.get(spec.child)
        arabic = bool(
            label_spec
            and label_spec.text
            and has_arabic(label_spec.text)
        )
 
        label, button = customize_button_components(
            spec.id, product, arabic
        )
        parent["children"].insert(
            parent["children"].index(spec.id), button["id"]
        )
        a2ui_components.extend([label, button])
 
    return [
        {
            "version": "v0.9",
            "createSurface": {
                "surfaceId": surface_id,
                "catalogId": CATALOG_ID,
            },
        },
        {
            "version": "v0.9",
            "updateComponents": {
                "surfaceId": surface_id,
                "components": a2ui_components,
            },
        },
        {
            "version": "v0.9",
            "updateDataModel": {
                "surfaceId": surface_id,
                "value": data_model,
            },
        },
    ]
 
 
