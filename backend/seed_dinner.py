from sqlalchemy import select

from database import SessionLocal
from models import Category, Product

CATEGORY = {"name": "Healthy Dinner", "slug": "healthy-dinner"}

# All values are DEMO values (approximate, not lab-verified).
DINNER = [
    {
        "name": "Baked Salmon & Asparagus",
        "description": (
            "Pan-seared salmon steak with asparagus, roasted garlic "
            "and lemon - demo product"
        ),
        "image": "baked-salmon-asparagus",
        "price": 6.25, "calories": 420, "protein_g": 34,
        "carbs_g": 10, "fat_g": 27, "serving_size_g": 300,
        "ingredients": (
            "Salmon steak, asparagus, roasted garlic, cherry tomatoes, "
            "lemon, olive oil, parsley"
        ),
    },
    {
        "name": "Baked Cod with Roasted Vegetables",
        "description": (
            "Golden baked cod with roasted Brussels sprouts, broccoli "
            "and lemon - demo product"
        ),
        "image": "baked-cod-roasted-vegetables",
        "price": 5.75, "calories": 340, "protein_g": 32,
        "carbs_g": 16, "fat_g": 14, "serving_size_g": 340,
        "ingredients": (
            "Cod fillet, Brussels sprouts, broccoli, lemon, olive oil, "
            "basil, parsley"
        ),
    },
    {
        "name": "Herb Roasted Chicken & Potatoes",
        "description": (
            "Herb-seasoned chicken breast with roasted potatoes, "
            "carrots and broccoli - demo product"
        ),
        "image": "herb-roasted-chicken-potatoes",
        "price": 4.75, "calories": 460, "protein_g": 38,
        "carbs_g": 40, "fat_g": 14, "serving_size_g": 400,
        "ingredients": (
            "Chicken breast, baby potatoes, carrots, broccoli, olive oil, "
            "rosemary, thyme, garlic"
        ),
    },
    {
        "name": "Shish Tawook Plate",
        "description": (
            "Grilled chicken skewers with rice, hummus and a fresh "
            "tomato cucumber salad - demo product"
        ),
        "image": "shish-tawook-plate",
        "price": 4.95, "calories": 480, "protein_g": 40,
        "carbs_g": 40, "fat_g": 16, "serving_size_g": 400,
        "ingredients": (
            "Chicken breast, basmati rice, hummus, tomato, cucumber, "
            "garlic, yogurt, paprika"
        ),
    },
    {
        "name": "Turkey Meatballs Zucchini Noodles",
        "description": (
            "Herby turkey meatballs on zucchini noodles in a light "
            "tomato sauce - demo product"
        ),
        "image": "turkey-meatballs-zucchini-noodles",
        "price": 4.50, "calories": 360, "protein_g": 32,
        "carbs_g": 18, "fat_g": 17, "serving_size_g": 340,
        "ingredients": (
            "Ground turkey, zucchini, tomato sauce, garlic, parsley, "
            "parmesan, lemon"
        ),
    },
    {
        "name": "Beef Broccoli Stir-Fry",
        "description": (
            "Tender beef strips and broccoli in a savory sauce over "
            "steamed rice - demo product"
        ),
        "image": "beef-broccoli-stir-fry",
        "price": 5.50, "calories": 470, "protein_g": 34,
        "carbs_g": 42, "fat_g": 18, "serving_size_g": 360,
        "ingredients": (
            "Beef strips, broccoli, white rice, soy sauce, garlic, "
            "ginger, sesame seeds"
        ),
    },
    {
        "name": "Stuffed Bell Peppers",
        "description": (
            "Oven-baked peppers stuffed with seasoned meat, rice and "
            "feta - demo product"
        ),
        "image": "stuffed-bell-peppers",
        "price": 4.25, "calories": 380, "protein_g": 24,
        "carbs_g": 40, "fat_g": 14, "serving_size_g": 350,
        "ingredients": (
            "Bell peppers, ground beef, rice, feta, tomato, onion, "
            "parsley, olive oil"
        ),
    },
    {
        "name": "Stuffed Zucchini Boats",
        "description": (
            "Roasted zucchini filled with a savory meat sauce and "
            "melted mozzarella - demo product"
        ),
        "image": "stuffed-zucchini-boats",
        "price": 4.50, "calories": 390, "protein_g": 28,
        "carbs_g": 20, "fat_g": 22, "serving_size_g": 320,
        "ingredients": (
            "Zucchini, ground beef, tomato sauce, mozzarella, onion, "
            "garlic, oregano"
        ),
    },
    {
        "name": "Veggie Fajita Tacos",
        "description": (
            "Grilled mushroom and pepper fajita tacos with guacamole "
            "and lime - demo product"
        ),
        "image": "veggie-fajita-tacos",
        "price": 3.95, "calories": 380, "protein_g": 14,
        "carbs_g": 46, "fat_g": 16, "serving_size_g": 300,
        "ingredients": (
            "Whole wheat tortillas, grilled mushrooms, bell peppers, "
            "onion, guacamole, yogurt, lime, cilantro"
        ),
    },
    {
        "name": "Creamy Mushroom Soup",
        "description": (
            "Warm and creamy mushroom soup with fresh herbs "
            "and a touch of chili - demo product"
        ),
        "image": "creamy-mushroom-soup",
        "price": 3.25, "calories": 240, "protein_g": 9,
        "carbs_g": 16, "fat_g": 15, "serving_size_g": 350,
        "ingredients": (
            "Mushrooms, light cream, onion, garlic, vegetable broth, "
            "thyme, parsley, chili flakes"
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

        for item in DINNER:
            data = {k: v for k, v in item.items() if k != "image"}
            data["image_url"] = f"/product-images/{item['image']}.png"
            data["meal_type"] = "dinner"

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