from sqlalchemy import delete, select

from database import SessionLocal
from models import Category, Product, ProductIngredient

CATEGORY_SLUG = "breakfast-lunchbox"

# The old breakfast products that are being replaced
OLD_NAMES = [
    "Chocolate Banana Overnight Oats",
    "Blueberry Overnight Oats",
    "Cinnamon Spice Overnight Oats",
    "Apple Walnut Overnight Oats",
]

# All values are DEMO values (approximate, not lab-verified).
BREAKFAST = [
    {
        "name": "Avocado Egg Toast",
        "description": (
            "Whole grain toast with smashed avocado, a poached egg "
            "and cherry tomatoes - demo product"
        ),
        "image": "avocado-egg-toast",
        "price": 3.50, "calories": 340, "protein_g": 15,
        "carbs_g": 30, "fat_g": 18, "serving_size_g": 220,
        "ingredients": (
            "Whole grain bread, avocado, poached egg, cherry tomatoes, "
            "microgreens, chili flakes"
        ),
    },
    {
        "name": "Greek Yogurt Granola Bowl",
        "description": (
            "Greek yogurt topped with almond granola, banana, berries "
            "and chia seeds - demo product"
        ),
        "image": "greek-yogurt-granola-bowl",
        "price": 3.25, "calories": 350, "protein_g": 20,
        "carbs_g": 46, "fat_g": 10, "serving_size_g": 280,
        "ingredients": (
            "Greek yogurt, almond granola, banana, strawberries, "
            "blueberries, chia seeds, honey"
        ),
    },
    {
        "name": "Veggie Egg White Omelette",
        "description": (
            "Fluffy egg white omelette with spinach, peppers and "
            "zucchini, served with avocado and greens - demo product"
        ),
        "image": "veggie-egg-white-omelette",
        "price": 3.75, "calories": 270, "protein_g": 24,
        "carbs_g": 9, "fat_g": 15, "serving_size_g": 260,
        "ingredients": (
            "Egg whites, spinach, red bell pepper, zucchini, parsley, "
            "avocado, arugula, olive oil"
        ),
    },
    {
        "name": "Peanut Butter Banana Toast",
        "description": (
            "Whole grain toast with peanut butter, banana slices "
            "and chia seeds - demo product"
        ),
        "image": "peanut-butter-banana-toast",
        "price": 2.50, "calories": 330, "protein_g": 12,
        "carbs_g": 42, "fat_g": 13, "serving_size_g": 180,
        "ingredients": (
            "Whole grain bread, peanut butter, banana, chia seeds, honey"
        ),
    },
    {
        "name": "Chia Pudding Mango",
        "description": (
            "Creamy chia pudding layered with coconut yogurt and "
            "fresh mango - demo product"
        ),
        "image": "chia-pudding-mango",
        "price": 3.00, "calories": 260, "protein_g": 8,
        "carbs_g": 32, "fat_g": 11, "serving_size_g": 240,
        "ingredients": (
            "Chia seeds, coconut milk, Greek yogurt, mango, mint, honey"
        ),
    },
    {
        "name": "Protein Pancakes",
        "description": (
            "Oat protein pancakes with fresh berries and a peanut "
            "butter drizzle - demo product"
        ),
        "image": "protein-pancakes",
        "price": 3.75, "calories": 380, "protein_g": 26,
        "carbs_g": 42, "fat_g": 12, "serving_size_g": 270,
        "ingredients": (
            "Oats, egg whites, banana, whey protein, blueberries, "
            "raspberries, peanut butter, honey"
        ),
    },
    {
        "name": "Smoked Salmon Bagel",
        "description": (
            "Whole grain bagel with light cream cheese, smoked salmon, "
            "capers and a boiled egg - demo product"
        ),
        "image": "smoked-salmon-bagel",
        "price": 4.75, "calories": 420, "protein_g": 28,
        "carbs_g": 40, "fat_g": 15, "serving_size_g": 270,
        "ingredients": (
            "Whole grain bagel, light cream cheese, smoked salmon, "
            "red onion, capers, cucumber, boiled egg, dill"
        ),
    },
    {
        "name": "Shakshuka Bowl",
        "description": (
            "Eggs baked in a spiced tomato sauce with fresh spinach "
            "and basil - demo product"
        ),
        "image": "shakshuka-bowl",
        "price": 3.50, "calories": 280, "protein_g": 16,
        "carbs_g": 18, "fat_g": 15, "serving_size_g": 300,
        "ingredients": (
            "Eggs, tomato sauce, spinach, bell pepper, onion, "
            "olive oil, cumin, paprika, basil"
        ),
    },
    {
        "name": "Grilled Chicken Caesar Wrap",
        "description": (
            "Grilled wrap with chicken, romaine lettuce and light "
            "Caesar dressing, served with a side salad - demo product"
        ),
        "image": "chicken-caesar-wrap",
        "price": 3.95, "calories": 420, "protein_g": 32,
        "carbs_g": 38, "fat_g": 16, "serving_size_g": 280,
        "ingredients": (
            "Whole grain wrap, grilled chicken, romaine lettuce, "
            "parmesan, light Caesar dressing, croutons"
        ),
    },
    {
        "name": "Berry Smoothie Bowl",
        "description": (
            "Thick berry smoothie bowl topped with granola, fresh "
            "berries and coconut flakes - demo product"
        ),
        "image": "berry-smoothie-bowl",
        "price": 3.75, "calories": 310, "protein_g": 10,
        "carbs_g": 50, "fat_g": 8, "serving_size_g": 300,
        "ingredients": (
            "Frozen berries, banana, almond milk, granola, strawberries, "
            "blueberries, shredded coconut, mint"
        ),
    },
]


def main() -> None:
    db = SessionLocal()

    try:
        category = db.scalar(
            select(Category).where(Category.slug == CATEGORY_SLUG)
        )
        if category is None:
            print(f"ERROR: category '{CATEGORY_SLUG}' not found")
            return

        # 1) Remove the old breakfast products
        old_ids = db.scalars(
            select(Product.id).where(Product.name.in_(OLD_NAMES))
        ).all()
        if old_ids:
            db.execute(
                delete(ProductIngredient).where(
                    ProductIngredient.product_id.in_(old_ids)
                )
            )
            db.execute(delete(Product).where(Product.id.in_(old_ids)))
            print(f"DELETED {len(old_ids)} old breakfast products")

        # 2) Add the new ones (or update them if they already exist)
        for item in BREAKFAST:
            data = {k: v for k, v in item.items() if k != "image"}
            data["image_url"] = f"/product-images/{item['image']}.png"
            data["meal_type"] = "breakfast"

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