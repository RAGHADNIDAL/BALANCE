from sqlalchemy import select

from database import SessionLocal
from models import Category, Product

CATEGORY = {"name": "Healthy Lunch", "slug": "healthy-lunch"}

# All values are DEMO values (approximate, not lab-verified).
LUNCH = [
    {
        "name": "Grilled Chicken Rice Bowl",
        "description": (
            "Grilled chicken over rice with a fresh cucumber tomato "
            "salad and yogurt sauce - demo product"
        ),
        "image": "grilled-chicken-rice-bowl",
        "price": 4.50, "calories": 480, "protein_g": 38,
        "carbs_g": 50, "fat_g": 12, "serving_size_g": 380,
        "ingredients": (
            "Basmati rice, grilled chicken breast, yogurt sauce, "
            "cucumber, tomato, sumac, parsley"
        ),
    },
    {
        "name": "Salmon Quinoa Bowl",
        "description": (
            "Grilled salmon on quinoa with avocado, roasted "
            "vegetables and lemon - demo product"
        ),
        "image": "salmon-quinoa-bowl",
        "price": 6.25, "calories": 540, "protein_g": 36,
        "carbs_g": 38, "fat_g": 24, "serving_size_g": 360,
        "ingredients": (
            "Grilled salmon, quinoa, avocado, roasted carrots, broccoli, "
            "cherry tomatoes, red onion, arugula, lemon"
        ),
    },
    {
        "name": "Chicken Cobb Salad",
        "description": (
            "Crisp lettuce with grilled chicken, egg, avocado, "
            "tomatoes and blue cheese - demo product"
        ),
        "image": "chicken-cobb-salad",
        "price": 4.75, "calories": 480, "protein_g": 38,
        "carbs_g": 12, "fat_g": 30, "serving_size_g": 320,
        "ingredients": (
            "Lettuce, grilled chicken, boiled egg, avocado, bacon, "
            "cherry tomatoes, blue cheese, olive oil"
        ),
    },
    {
        "name": "Beef Kofta Veggie Plate",
        "description": (
            "Grilled beef kofta with fresh vegetables and "
            "a creamy yogurt sauce - demo product"
        ),
        "image": "beef-kofta-veggie-plate",
        "price": 5.25, "calories": 470, "protein_g": 33,
        "carbs_g": 22, "fat_g": 26, "serving_size_g": 340,
        "ingredients": (
            "Beef kofta, cucumber, tomato, arugula, red onion, "
            "yogurt sauce, parsley, chili flakes"
        ),
    },
    {
        "name": "Falafel Hummus Bowl",
        "description": (
            "Crispy falafel with hummus, quinoa salad and "
            "a tahini drizzle - demo product"
        ),
        "image": "falafel-hummus-bowl",
        "price": 3.75, "calories": 480, "protein_g": 17,
        "carbs_g": 56, "fat_g": 20, "serving_size_g": 350,
        "ingredients": (
            "Falafel, hummus, quinoa, cherry tomatoes, red onion, "
            "cucumber, tahini sauce, parsley"
        ),
    },
    {
        "name": "Turkey Avocado Bagel",
        "description": (
            "Sesame bagel with turkey, avocado, tomato, arugula "
            "and herb cream cheese - demo product"
        ),
        "image": "turkey-avocado-bagel",
        "price": 3.95, "calories": 400, "protein_g": 27,
        "carbs_g": 40, "fat_g": 14, "serving_size_g": 260,
        "ingredients": (
            "Sesame bagel, sliced turkey, avocado, tomato, arugula, "
            "herb cream cheese"
        ),
    },
    {
        "name": "Shrimp Stir-Fry Bowl",
        "description": (
            "Spicy shrimp stir-fried with peppers, served on rice "
            "and topped with peanuts - demo product"
        ),
        "image": "shrimp-stir-fry-bowl",
        "price": 5.75, "calories": 430, "protein_g": 31,
        "carbs_g": 46, "fat_g": 12, "serving_size_g": 370,
        "ingredients": (
            "Shrimp, rice, bell peppers, spring onion, peanuts, "
            "garlic, soy sauce, chili"
        ),
    },
    {
        "name": "Creamy Lentil Carrot Soup",
        "description": (
            "Smooth lentil and carrot soup with a hummus swirl "
            "and fresh parsley - demo product"
        ),
        "image": "creamy-lentil-carrot-soup",
        "price": 2.75, "calories": 260, "protein_g": 15,
        "carbs_g": 42, "fat_g": 4, "serving_size_g": 350,
        "ingredients": (
            "Red lentils, carrot, onion, celery, hummus, cumin, "
            "lemon, parsley"
        ),
    },
    {
        "name": "Chicken Burrito Bowl",
        "description": (
            "Rice, grilled chicken, black beans, corn, guacamole "
            "and fresh salsa - demo product"
        ),
        "image": "chicken-burrito-bowl",
        "price": 4.75, "calories": 510, "protein_g": 36,
        "carbs_g": 58, "fat_g": 14, "serving_size_g": 400,
        "ingredients": (
            "Rice, grilled chicken, black beans, corn, guacamole, "
            "tomato salsa, red onion, cheese, sour cream"
        ),
    },
    {
        "name": "Mediterranean Chicken Pita",
        "description": (
            "Warm pita filled with spiced chicken, cucumber, "
            "tomato, parsley and garlic sauce - demo product"
        ),
        "image": "mediterranean-chicken-pita",
        "price": 3.75, "calories": 420, "protein_g": 30,
        "carbs_g": 44, "fat_g": 12, "serving_size_g": 270,
        "ingredients": (
            "Pita bread, spiced chicken, cucumber, tomato, parsley, "
            "garlic sauce, onion"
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

        for item in LUNCH:
            data = {k: v for k, v in item.items() if k != "image"}
            data["image_url"] = f"/product-images/{item['image']}.png"
            data["meal_type"] = "lunch"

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