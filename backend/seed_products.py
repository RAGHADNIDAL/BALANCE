from sqlalchemy import select

from database import SessionLocal
from models import Category, Product

# All values below are DEMO values (approximate, not lab-verified).
PRODUCTS = [
    {
        "name": "Protein Brownie",
        "category_slug": "healthy-desserts",
        "ingredients": (
            "Almond flour, cocoa powder, whey protein, "
            "egg whites, dark chocolate, honey, walnuts"
        ),
    },
    {
        "name": "Greek Yogurt Berry Parfait",
        "category_slug": "healthy-desserts",
        "description": (
            "Layered Greek yogurt parfait with fresh berries "
            "and crunchy granola - demo product"
        ),
        "image_url": "/product-images/greek-yogurt-berry-parfait.png",
        "price": 3.25,
        "calories": 280,
        "protein_g": 18,
        "carbs_g": 38,
        "fat_g": 6,
        "serving_size_g": 250,
        "ingredients": (
            "Greek yogurt, blueberries, raspberries, "
            "strawberries, oat granola, honey"
        ),
    },
        {
        "name": "Banana Oat Cookies",
        "category_slug": "healthy-desserts",
        "description": (
            "Soft baked oat cookies topped with banana "
            "slices and cinnamon - demo product"
        ),
        "image_url": "/product-images/banana-oat-cookies.png",
        "price": 2.25,
        "calories": 190,
        "protein_g": 5,
        "carbs_g": 31,
        "fat_g": 5,
        "serving_size_g": 60,
        "ingredients": (
            "Rolled oats, ripe bananas, almond butter, "
            "honey, cinnamon, vanilla"
        ),
    },
    {
        "name": "Cranberry Pumpkin Seed Oat Cookies",
        "category_slug": "healthy-desserts",
        "description": (
            "Chewy oat cookies with cranberries, pumpkin "
            "seeds and pine nuts - demo product"
        ),
        "image_url": (
            "/product-images/cranberry-pumpkin-seed-oat-cookies.png"
        ),
        "price": 2.50,
        "calories": 225,
        "protein_g": 6,
        "carbs_g": 30,
        "fat_g": 9,
        "serving_size_g": 60,
        "ingredients": (
            "Rolled oats, dried cranberries, pumpkin seeds, "
            "pine nuts, honey, coconut oil, cinnamon"
        ),
    },
    {
        "name": "Almond Seed Crunch Cookies",
        "category_slug": "healthy-desserts",
        "description": (
            "Crunchy almond and seed cookies with a dark "
            "chocolate drizzle - demo product"
        ),
        "image_url": "/product-images/almond-seed-crunch-cookies.png",
        "price": 2.95,
        "calories": 255,
        "protein_g": 8,
        "carbs_g": 22,
        "fat_g": 15,
        "serving_size_g": 55,
        "ingredients": (
            "Almonds, pumpkin seeds, sesame seeds, "
            "puffed quinoa, honey, dark chocolate"
        ),
    },
        {
        "name": "Chocolate Banana Overnight Oats",
        "category_slug": "breakfast-lunchbox",
        "description": (
            "Creamy cocoa overnight oats topped with banana "
            "slices and dark chocolate chips - demo product"
        ),
        "image_url": "/product-images/chocolate-banana-overnight-oats.png",
        "price": 2.95,
        "calories": 320,
        "protein_g": 12,
        "carbs_g": 46,
        "fat_g": 10,
        "serving_size_g": 250,
        "ingredients": (
            "Rolled oats, milk, chia seeds, cocoa powder, "
            "banana, dark chocolate chips, honey"
        ),
    },
    {
        "name": "Blueberry Overnight Oats",
        "category_slug": "breakfast-lunchbox",
        "description": (
            "Overnight oats swirled with blueberry compote "
            "and topped with crunchy granola - demo product"
        ),
        "image_url": "/product-images/blueberry-overnight-oats.png",
        "price": 2.95,
        "calories": 290,
        "protein_g": 11,
        "carbs_g": 44,
        "fat_g": 8,
        "serving_size_g": 250,
        "ingredients": (
            "Rolled oats, Greek yogurt, milk, blueberries, "
            "chia seeds, granola, honey"
        ),
    },
    {
        "name": "Cinnamon Spice Overnight Oats",
        "category_slug": "breakfast-lunchbox",
        "description": (
            "Warmly spiced overnight oats with a crunchy "
            "cinnamon crumble - demo product"
        ),
        "image_url": "/product-images/cinnamon-spice-overnight-oats.png",
        "price": 2.75,
        "calories": 280,
        "protein_g": 10,
        "carbs_g": 42,
        "fat_g": 8,
        "serving_size_g": 250,
        "ingredients": (
            "Rolled oats, milk, chia seeds, cinnamon, honey, "
            "vanilla, spiced oat crumble"
        ),
    },
    {
        "name": "Apple Walnut Overnight Oats",
        "category_slug": "breakfast-lunchbox",
        "description": (
            "Overnight oats layered with apple pieces and "
            "toasted walnuts - demo product"
        ),
        "image_url": "/product-images/apple-walnut-overnight-oats.png",
        "price": 3.25,
        "calories": 330,
        "protein_g": 11,
        "carbs_g": 40,
        "fat_g": 14,
        "serving_size_g": 250,
        "ingredients": (
            "Rolled oats, milk, apple, walnuts, chia seeds, "
            "cinnamon, honey"
        ),
    },
]


def main() -> None:
    db = SessionLocal()

    try:
        for item in PRODUCTS:
            existing = db.scalar(
                select(Product).where(Product.name == item["name"])
            )

            # Existing product: only fill ingredients if still empty
            if existing is not None:
                if existing.ingredients is None and item.get("ingredients"):
                    existing.ingredients = item["ingredients"]
                    print(f"UPDATED ingredients: {existing.name}")
                else:
                    print(f"SKIPPED (exists): {existing.name}")
                continue

            category = db.scalar(
                select(Category).where(
                    Category.slug == item["category_slug"]
                )
            )

            if category is None:
                print(
                    f"ERROR: category '{item['category_slug']}' "
                    f"not found for {item['name']}"
                )
                continue

            data = {
                key: value
                for key, value in item.items()
                if key != "category_slug"
            }

            db.add(
                Product(
                    category_id=category.id,
                    is_available=True,
                    **data,
                )
            )
            print(f"CREATED: {item['name']}")

        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    main()