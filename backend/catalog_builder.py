"""Fixed template that shows EVERY store product in one compact card.
 
No AI is used here: every name, price and image comes from the
database. Products are grouped by category.
"""
from a2ui_builder import CATALOG_ID, customize_button_components
 
 
def build_catalog_a2ui(
    groups: list[dict],
    arabic: bool = False,
) -> list[dict]:
    """groups: [{"category": str, "products": [product dict, ...]}]
 
    Each product dict needs: id, name, price, image_url, calories,
    customizable.
    """
    surface_id = "catalog"
    total = sum(len(group["products"]) for group in groups)
 
    title = "كل منتجات المتجر" if arabic else "Everything in the store"
    count_text = f"{total} منتجاً" if arabic else f"{total} products"
    add_label = "+ أضف للسلة" if arabic else "+ Add to Cart"
 
    components: list[dict] = [
        {"id": "root", "component": "Card", "child": "content"},
        {"id": "title", "component": "Text", "variant": "h3", "text": title},
        {
            "id": "count",
            "component": "Text",
            "variant": "caption",
            "text": count_text,
        },
    ]
    content_children = ["title", "count"]
    data_products: list[dict] = []
 
    index = 0
    for group_number, group in enumerate(groups):
        heading_id = f"group_{group_number}"
        components.append(
            {
                "id": heading_id,
                "component": "Text",
                "variant": "h4",
                "text": group["category"],
            }
        )
        content_children.append(heading_id)
 
        for product in group["products"]:
            prefix = f"p{index}"
 
            info_parts = []
            if product.get("calories") is not None:
                info_parts.append(f"{product['calories']} kcal")
            info_parts.append(f"{float(product['price']):.2f} JOD")
 
            entry = {
                "name": product["name"],
                "info": "  ·  ".join(info_parts),
            }
 
            row_children = []
            if product.get("image_url"):
                entry["imageUrl"] = product["image_url"]
                components.append(
                    {
                        "id": f"{prefix}_image",
                        "component": "Image",
                        "url": {"path": f"/products/{index}/imageUrl"},
                        "description": product["name"],
                        "fit": "contain",
                        "variant": "icon",
                    }
                )
                row_children.append(f"{prefix}_image")
 
            text_children = [f"{prefix}_name", f"{prefix}_info"]
            components.extend(
                [
                    {
                        "id": f"{prefix}_name",
                        "component": "Text",
                        "variant": "h5",
                        "text": {"path": f"/products/{index}/name"},
                    },
                    {
                        "id": f"{prefix}_info",
                        "component": "Text",
                        "variant": "caption",
                        "text": {"path": f"/products/{index}/info"},
                    },
                ]
            )
 
            # Customizable meals get the customize button first
            if product.get("customizable"):
                label, button = customize_button_components(
                    f"{prefix}_add", product, arabic
                )
                components.extend([label, button])
                text_children.append(button["id"])
 
            cart_context = {
                "productId": product["id"],
                "name": product["name"],
                "price": float(product["price"]),
            }
            # The image is sent only when it exists (null is not allowed)
            if product.get("image_url"):
                cart_context["imageUrl"] = product["image_url"]
 
            components.extend(
                [
                    {
                        "id": f"{prefix}_add_label",
                        "component": "Text",
                        "text": add_label,
                    },
                    {
                        "id": f"{prefix}_add",
                        "component": "Button",
                        "variant": "primary",
                        "child": f"{prefix}_add_label",
                        "action": {
                            "event": {
                                "name": "add_to_cart",
                                "context": cart_context,
                            }
                        },
                    },
                    {
                        "id": f"{prefix}_text",
                        "component": "Column",
                        "children": text_children + [f"{prefix}_add"],
                    },
                    {
                        "id": f"{prefix}_row",
                        "component": "Row",
                        "align": "center",
                        "children": row_children + [f"{prefix}_text"],
                    },
                    {
                        "id": f"{prefix}_card",
                        "component": "Card",
                        "child": f"{prefix}_row",
                    },
                ]
            )
            content_children.append(f"{prefix}_card")
            data_products.append(entry)
            index += 1
 
    components.insert(
        1,
        {
            "id": "content",
            "component": "Column",
            "children": content_children,
        },
    )
 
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
                "components": components,
            },
        },
        {
            "version": "v0.9",
            "updateDataModel": {
                "surfaceId": surface_id,
                "value": {"products": data_products},
            },
        },
    ]
 
