import json
def build_product_a2ui(product: dict) -> list[dict]:
    surface_id = f"product_{product['id']}"

    return [
        {
            "version": "v0.9",
            "createSurface": {
                "surfaceId": surface_id,
                "catalogId": (
                    "https://a2ui.org/specification/"
                    "v0_9/catalogs/basic/catalog.json"
                ),
            },
        },
        {
            "version": "v0.9",
            "updateComponents": {
                "surfaceId": surface_id,
                "components": [
                    {
                        "id": "root",
                        "component": "Card",
                        "child": "content",
                    },
                    {
                        "id": "content",
                        "component": "Column",
                        "children": [
                            "product_name",
                            "product_price",
                        ],
                    },
                    {
                        "id": "product_name",
                        "component": "Text",
                        "text": {"path": "/product/name"},
                    },
                    {
                        "id": "product_price",
                        "component": "Text",
                        "text": {"path": "/product/priceLabel"},
                    },
                ],
            },
        },
        {
            "version": "v0.9",
            "updateDataModel": {
                "surfaceId": surface_id,
                "value": {
                    "product": {
                        "id": product["id"],
                        "name": product["name"],
                        "priceLabel": (
                            f"{product['price']:.2f} JOD"
                        ),
                    }
                },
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
