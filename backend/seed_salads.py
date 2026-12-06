from sqlalchemy import select

from database import SessionLocal
from models import Category, Product

CATEGORY = {"name": "Salads & Bowls", "slug": "salads-bowls"}

# All values are DEMO values (approximate, not lab-verified).
SALADS = [
    {
        "name": "Fattoush Salad",
        "description": (
            "Crunchy Levantine salad with toasted pita, radish, "
            "tomato and a sumac lemon dressing - demo product"
        ),
        "image": "fattoush-salad",
        "price": 2.75, "calories": 210, "protein_g": 4,
        "carbs_g": 26, "fat_g": 11, "serving_size_g": 280,
        "ingredients": (
            "Romaine lettuce, cucumber, cherry tomatoes, radish, "
            "toasted pita, mint, sumac, olive oil, lemon"
        ),
    },
    {
        "name": "Mediterranean Chicken Salad",
        "description": (
            "Grilled chicken over crisp greens with artichoke hearts, "
            "avocado, sun-dried tomatoes and feta - demo product"
        ),
        "image": "mediterranean-chicken-salad",
        "price": 4.75, "calories": 400, "protein_g": 34,
        "carbs_g": 14, "fat_g": 24, "serving_size_g": 340,
        "ingredients": (
            "Grilled chicken breast, romaine lettuce, artichoke hearts, "
            "avocado, cucumber, cherry tomatoes, sun-dried tomatoes, "
            "feta, dill, olive oil"
        ),
    },
    {
        "name": "Quinoa Tabbouleh",
        "description": (
            "Fresh parsley and mint salad with quinoa, tomato "
            "and lemon - demo product"
        ),
        "image": "quinoa-tabbouleh",
        "price": 3.00, "calories": 240, "protein_g": 7,
        "carbs_g": 32, "fat_g": 10, "serving_size_g": 260,
        "ingredients": (
            "Quinoa, parsley, mint, tomato, cucumber, red onion, "
            "lemon, olive oil"
        ),
    },
    {
        "name": "Caprese Salad",
        "description": (
            "Fresh mozzarella with ripe tomatoes, basil and "
            "olive oil - demo product"
        ),
        "image": "caprese-salad",
        "price": 3.50, "calories": 290, "protein_g": 16,
        "carbs_g": 8, "fat_g": 21, "serving_size_g": 250,
        "ingredients": (
            "Fresh mozzarella, tomato, basil, baby spinach, olive oil, "
            "balsamic glaze, black pepper"
        ),
    },
    {
        "name": "Halloumi Tabbouleh Salad",
        "description": (
            "Grilled halloumi on a bed of parsley bulgur tabbouleh "
            "with lemon - demo product"
        ),
        "image": "halloumi-tabbouleh-salad",
        "price": 4.50, "calories": 400, "protein_g": 20,
        "carbs_g": 30, "fat_g": 22, "serving_size_g": 300,
        "ingredients": (
            "Grilled halloumi, bulgur, parsley, tomato, cucumber, "
            "mint, lemon, olive oil"
        ),
    },
    {
        "name": "Beet Feta Walnut Salad",
        "description": (
            "Roasted beetroot with feta, walnuts, avocado and "
            "peppery arugula - demo product"
        ),
        "image": "beet-feta-walnut-salad",
        "price": 3.95, "calories": 340, "protein_g": 11,
        "carbs_g": 22, "fat_g": 24, "serving_size_g": 300,
        "ingredients": (
            "Roasted beetroot, feta, walnuts, avocado, arugula, "
            "red onion, olive oil, balsamic vinegar"
        ),
    },
    {
        "name": "Shrimp Avocado Citrus Salad",
        "description": (
            "Grilled shrimp with avocado, orange and grapefruit "
            "segments on fresh greens - demo product"
        ),
        "image": "shrimp-avocado-citrus-salad",
        "price": 5.50, "calories": 350, "protein_g": 28,
        "carbs_g": 16, "fat_g": 20, "serving_size_g": 300,
        "ingredients": (
            "Grilled shrimp, avocado, orange, grapefruit, arugula, "
            "baby spinach, cherry tomatoes, red onion, olive oil"
        ),
    },
    {
        "name": "Chickpea Cucumber Salad",
        "description": (
            "Chickpeas with cucumber, tomato, peppers, olives and "
            "feta in a lemon dressing - demo product"
        ),
        "image": "chickpea-cucumber-salad",
        "price": 2.95, "calories": 290, "protein_g": 12,
        "carbs_g": 34, "fat_g": 11, "serving_size_g": 280,
        "ingredients": (
            "Chickpeas, cucumber, tomato, red bell pepper, olives, "
            "feta, parsley, lemon, olive oil"
        ),
    },
]


def main() -> None:
    db = SessionLocal()

    try:
        category = db.scalar(
            select(Category).where(Category.slug == CATEGORY["slug"])
        )
        if category is None:
            category = Category(**CATEGORY)
            db.add(category)
            db.flush()
            print(f"CREATED category: {category.name}")

        for item in SALADS:
            data = {k: v for k, v in item.items() if k != "image"}
            data["image_url"] = f"/product-images/{item['image']}.png"
            data["meal_type"] = "salad"

            product = db.scalar(
                select(Product).where(Product.name == item["name"])
            )
            if product is None:
                db.add(
                    Product(
                        category_id=category.id, is_available=True, **data
                    )
                )
                print(f"CREATED: {item['name']}")
            else:
                for key, value in data.items():
                    setattr(product, key, value)
                product.category_id = category.id
                print(f"UPDATED: {item['name']}")

        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    main()