import json
import re
 
 
def clean_description(text: str | None) -> str:
    """Remove the internal '- demo product' tag before showing text."""
    if not text:
        return ""
    return re.sub(
        r"\s*[-–—]\s*demo product\.?\s*$",
        "",
        text.strip(),
        flags=re.IGNORECASE,
    )
 
def has_arabic(text: str) -> bool:
    return any("\u0600" <= ch <= "\u06ff" for ch in text)
 
 
def customize_button_components(
    button_id: str,
    product: dict,
    arabic: bool,
) -> list[dict]:
    """Label + Button that opens the customization sheet in the app."""
    label_id = f"customize_{button_id}_label"
    return [
        {
            "id": label_id,
            "component": "Text",
            "text": "\u062a\u062e\u0635\u064a\u0635" if arabic else "Customize",
        },
        {
            "id": f"customize_{button_id}",
            "component": "Button",
            "variant": "default",
            "child": label_id,
            "action": {
                "event": {
                    "name": "customize_meal",
                    "context": {
                        "productId": product["id"],
                        "name": product["name"],
                        "price": float(product["price"]),
                    },
                }
            },
        },
    ]
 
 
CATALOG_ID = (
    "https://a2ui.org/specification/"
    "v0_9/catalogs/basic/catalog.json"
)
 
 
def _format_number(value) -> str:
    # 12.0 -> "12", 12.5 -> "12.5"
    number = float(value)
    return str(int(number)) if number.is_integer() else f"{number:g}"
 
 
def build_product_a2ui(product: dict) -> list[dict]:
    surface_id = f"product_{product['id']}"
 
    description = clean_description(product.get("description"))
    image_url = product.get("image_url")
    ingredients = product.get("ingredients")
 
    # Data model: only real values coming from the database
    data = {
        "id": product["id"],
        "name": product["name"],
        "priceLabel": f"{float(product['price']):.2f} JOD",
    }
 
    # Components are added only when the data exists
    components = []
    content_children = []
 
    def add(component: dict, in_content: bool = True) -> None:
        components.append(component)
        if in_content:
            content_children.append(component["id"])
 
    if image_url:
        data["imageUrl"] = image_url
        add(
            {
                "id": "product_image",
                "component": "Image",
                "url": {"path": "/product/imageUrl"},
                "description": product["name"],
                "fit": "contain",
                "variant": "largeFeature",
            }
        )
 
    add(
        {
            "id": "product_name",
            "component": "Text",
            "variant": "h3",
            "text": {"path": "/product/name"},
        }
    )
 
    if description:
        data["description"] = description
        add(
            {
                "id": "product_description",
                "component": "Text",
                "variant": "body",
                "text": {"path": "/product/description"},
            }
        )
 
    # Nutrition tiles (calories, protein, carbs, fat)
    tiles = [
        ("calories", "Calories\nkcal", product.get("calories"), ""),
        ("protein", "Protein", product.get("protein"), "g"),
        ("carbs", "Carbs", product.get("carbs"), "g"),
        ("fat", "Fat", product.get("fat"), "g"),
    ]
    tile_ids = []
 
    for key, label, value, unit in tiles:
        if value is None:
            continue
 
        data[f"{key}Label"] = f"{_format_number(value)}{unit}"
        tile_ids.append(f"tile_{key}")
 
        components.extend(
            [
                {
                    "id": f"tile_{key}",
                    "component": "Card",
                    "child": f"tile_{key}_content",
                },
                {
                    "id": f"tile_{key}_content",
                    "component": "Column",
                    "align": "center",
                    "children": [
                        f"tile_{key}_value",
                        f"tile_{key}_label",
                    ],
                },
                {
                    "id": f"tile_{key}_value",
                    "component": "Text",
                    "variant": "h5",
                    "text": {"path": f"/product/{key}Label"},
                },
                {
                    "id": f"tile_{key}_label",
                    "component": "Text",
                    "variant": "caption",
                    "text": label,
                },
            ]
        )
 
    if tile_ids:
        add(
            {
                "id": "nutrition_row",
                "component": "Row",
                "justify": "spaceBetween",
                "children": tile_ids,
            }
        )
 
    if ingredients:
        data["ingredients"] = ingredients
        add({"id": "ingredients_divider", "component": "Divider"})
        add(
            {
                "id": "ingredients_title",
                "component": "Text",
                "variant": "caption",
                "text": "INGREDIENTS",
            }
        )
        add(
            {
                "id": "ingredients_text",
                "component": "Text",
                "variant": "body",
                "text": {"path": "/product/ingredients"},
            }
        )
 
    add({"id": "price_divider", "component": "Divider"})
    add(
        {
            "id": "product_price",
            "component": "Text",
            "variant": "h3",
            "text": {"path": "/product/priceLabel"},
        }
    )
    # Customizable meals: button that opens the customization sheet
    if product.get("customizable"):
        label, button = customize_button_components(
            "button", product, arabic=False
        )
        add(label, in_content=False)
        add(button)
 
    # Add-to-cart button: the client handles the "add_to_cart" event
    add(
        {
            "id": "add_to_cart_label",
            "component": "Text",
            "text": "+ Add to Cart",
        },
        in_content=False,
    )
    cart_context = {
        "productId": product["id"],
        "name": product["name"],
        "price": float(product["price"]),
    }
    # The image is sent only when it exists (null is not allowed)
    if image_url:
        cart_context["imageUrl"] = image_url
 
    add(
        {
            "id": "add_to_cart",
            "component": "Button",
            "variant": "primary",
            "child": "add_to_cart_label",
            "action": {
                "event": {
                    "name": "add_to_cart",
                    "context": cart_context,
                }
            },
        }
    )
 
    all_components = [
        {"id": "root", "component": "Card", "child": "content"},
        {
            "id": "content",
            "component": "Column",
            "children": content_children,
        },
        *components,
    ]
 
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
                "components": all_components,
            },
        },
        {
            "version": "v0.9",
            "updateDataModel": {
                "surfaceId": surface_id,
                "value": {"product": data},
            },
        },
    ]
 
 
if __name__ == "__main__":
    demo_product = {
        "id": 1,
        "name": "Protein Brownie",
        "price": 2.75,
    }
 
    messages = build_product_a2ui(demo_product)
 
    for message in messages:
        print(json.dumps(message, ensure_ascii=False))
