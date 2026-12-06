"""Seed ingredients + 4 customizable tuna meals.
 
Nutrition per 100 g comes from USDA FoodData Central (see the FDC id
next to each ingredient). Portion weights, recipes (how many portions
of each ingredient) and prices are DEMO estimates that you can edit.
 
Meal calories / protein / carbs / fat / serving size are CALCULATED
from the ingredients, never typed by hand.
 
Safe to run many times: it updates instead of duplicating.
"""
from sqlalchemy import select
 
from database import SessionLocal
from models import Category, Ingredient, Product, ProductIngredient
 
# name: (portion_g, kcal, protein, carbs, fat per 100 g, price_per_portion JOD, source)
INGREDIENTS = {
    "Canned light tuna": (40, 116, 25.5, 0.0, 0.82, 0.60, "USDA SR Legacy FDC 171986"),
    "Cooked quinoa": (60, 120, 4.40, 21.3, 1.92, 0.40, "USDA SR Legacy FDC 168917"),
    "Cooked white beans": (50, 139, 9.73, 25.1, 0.35, 0.25, "USDA SR Legacy FDC 175203"),
    "Cooked green beans": (40, 35, 1.89, 7.88, 0.28, 0.20, "USDA NBD 11053 (snap green beans, boiled)"),
    "Boiled egg (half)": (25, 155, 12.6, 1.12, 10.6, 0.20, "USDA SR Legacy FDC 173424"),
    "Red onion": (15, 44, 0.94, 9.93, 0.10, 0.05, "USDA Foundation FDC 790577"),
    "Fresh basil": (5, 23, 3.15, 2.65, 0.64, 0.05, "USDA SR Legacy FDC 172232"),
    "Olive oil": (5, 883, 0.0, 0.0, 99.9, 0.10, "USDA SR Legacy (olive oil, salad or cooking)"),
    "Green leaf lettuce": (30, 15, 1.36, 2.87, 0.15, 0.15, "USDA SR Legacy FDC 169249"),
    "Cucumber": (40, 15, 0.65, 3.63, 0.11, 0.15, "USDA SR Legacy FDC 168409"),
    "Avocado": (40, 160, 2.00, 8.53, 14.7, 0.50, "USDA SR Legacy FDC 171705"),
    "Cherry tomatoes": (40, 18, 0.88, 3.89, 0.20, 0.20, "USDA SR Legacy FDC 170457 (red ripe tomatoes)"),
    "Sweet corn": (30, 96, 3.41, 21.0, 1.50, 0.15, "USDA SR Legacy FDC 169999"),
    "Lemon wedge": (15, 29, 1.10, 9.32, 0.30, 0.05, "USDA SR Legacy FDC 167746"),
    "Yogurt dressing": (20, 59, 10.2, 3.60, 0.39, 0.15, "USDA SR Legacy FDC 170894 (plain nonfat Greek yogurt, approximation)"),
    "Red chili": (5, 40, 1.9, 8.8, 0.44, 0.05, "USDA SR Legacy (hot chili peppers, red, raw)"),
    "Spring onion": (10, 32, 1.83, 7.34, 0.19, 0.05, "USDA SR Legacy FDC 170005"),
    "Green bell pepper": (20, 20, 0.86, 4.64, 0.17, 0.10, "USDA SR Legacy FDC 170427"),
}
 
# recipe: ingredient -> (default_portions, is_removable)
MEALS = [
    {
        "name": "Tuna White Bean Salad",
        "slug": "tuna-white-bean-salad",
        "description": (
            "Flaked tuna with white beans, green beans, boiled egg, "
            "red onion and fresh basil - demo product"
        ),
        "price": 4.50,
        "meal_type": "lunch",
        "recipe": {
            "Canned light tuna": (2, False),
            "Cooked white beans": (2, True),
            "Cooked green beans": (2, True),
            "Boiled egg (half)": (4, True),
            "Red onion": (1, True),
            "Fresh basil": (1, True),
            "Olive oil": (2, True),
        },
    },
    {
        "name": "Tuna Avocado Garden Salad",
        "slug": "tuna-avocado-garden-salad",
        "description": (
            "Fresh lettuce with tuna, avocado, cucumber, cherry "
            "tomatoes, sweet corn, boiled egg and a creamy "
            "dressing - demo product"
        ),
        "price": 5.50,
        "meal_type": "lunch",
        "recipe": {
            "Green leaf lettuce": (2, True),
            "Canned light tuna": (2, False),
            "Boiled egg (half)": (3, True),
            "Cucumber": (2, True),
            "Avocado": (2, True),
            "Cherry tomatoes": (2, True),
            "Sweet corn": (2, True),
            "Red onion": (1, True),
            "Lemon wedge": (1, True),
            "Yogurt dressing": (2, True),
        },
    },
    {
        "name": "Spicy Thai Tuna Salad",
        "slug": "spicy-thai-tuna-salad",
        "description": (
            "Spicy flaked tuna with red chili, onion, fresh herbs, "
            "crisp lettuce and boiled egg - demo product"
        ),
        "price": 4.25,
        "meal_type": "dinner",
        "recipe": {
            "Canned light tuna": (3, False),
            "Red chili": (1, True),
            "Red onion": (1, True),
            "Spring onion": (1, True),
            "Fresh basil": (1, True),
            "Green leaf lettuce": (3, True),
            "Boiled egg (half)": (3, True),
        },
    },
    {
        "name": "Tuna Quinoa Bowl",
        "slug": "tuna-quinoa-bowl",
        "description": (
            "Tri-color quinoa with flaked tuna, lettuce, cucumber, "
            "green pepper and spring onion - demo product"
        ),
        "price": 5.00,
        "meal_type": "dinner",
        "recipe": {
            "Cooked quinoa": (3, False),
            "Canned light tuna": (2, False),
            "Green leaf lettuce": (2, True),
            "Cucumber": (2, True),
            "Green bell pepper": (1, True),
            "Spring onion": (1, True),
        },
    },
]
 
SALADS_CATEGORY = {"name": "Salads & Bowls", "slug": "salads-bowls"}
 
# Existing products get a meal type from their category (only if empty)
MEAL_TYPE_BY_CATEGORY = {
    "breakfast-lunchbox": "breakfast",
    "healthy-desserts": "snack",
}
 
 
def calculate_defaults(recipe: dict) -> dict:
    """Totals of the default recipe, calculated from ingredients."""
    grams = kcal = protein = carbs = fat = 0.0
    for name, (portions, _removable) in recipe.items():
        portion_g, k, p, c, f, _price, _src = INGREDIENTS[name]
        weight = portion_g * portions
        grams += weight
        kcal += k * weight / 100
        protein += p * weight / 100
        carbs += c * weight / 100
        fat += f * weight / 100
    return {
        "serving_size_g": round(grams),
        "calories": round(kcal),
        "protein_g": round(protein, 1),
        "carbs_g": round(carbs, 1),
        "fat_g": round(fat, 1),
    }
 
 
def main() -> None:
    db = SessionLocal()
 
    try:
        # 1) Ingredients (update values if the row already exists)
        ingredient_ids = {}
        for name, (portion_g, k, p, c, f, price, _src) in INGREDIENTS.items():
            row = db.scalar(select(Ingredient).where(Ingredient.name == name))
            if row is None:
                row = Ingredient(name=name)
                db.add(row)
                print(f"CREATED ingredient: {name}")
            row.portion_g = portion_g
            row.calories_per_100g = k
            row.protein_per_100g = p
            row.carbs_per_100g = c
            row.fat_per_100g = f
            row.price_per_portion = price
            db.flush()
            ingredient_ids[name] = row.id
 
        # 2) Category for the new meals
        category = db.scalar(
            select(Category).where(Category.slug == SALADS_CATEGORY["slug"])
        )
        if category is None:
            category = Category(**SALADS_CATEGORY)
            db.add(category)
            db.flush()
            print(f"CREATED category: {category.name}")
 
        # 3) Meals
        for meal in MEALS:
            totals = calculate_defaults(meal["recipe"])
            product = db.scalar(
                select(Product).where(Product.name == meal["name"])
            )
            if product is None:
                product = Product(name=meal["name"], category_id=category.id)
                db.add(product)
                print(f"CREATED meal: {meal['name']}")
            else:
                print(f"UPDATED meal: {meal['name']}")
 
            product.category_id = category.id
            product.description = meal["description"]
            product.image_url = f"/product-images/{meal['slug']}.png"
            product.price = meal["price"]
            product.meal_type = meal["meal_type"]
            product.is_available = True
            product.ingredients = ", ".join(meal["recipe"].keys())
            product.serving_size_g = totals["serving_size_g"]
            product.calories = totals["calories"]
            product.protein_g = totals["protein_g"]
            product.carbs_g = totals["carbs_g"]
            product.fat_g = totals["fat_g"]
            db.flush()
 
            # Rebuild the recipe rows so reruns never duplicate
            for old in db.scalars(
                select(ProductIngredient).where(
                    ProductIngredient.product_id == product.id
                )
            ).all():
                db.delete(old)
            db.flush()
 
            for name, (portions, removable) in meal["recipe"].items():
                db.add(
                    ProductIngredient(
                        product_id=product.id,
                        ingredient_id=ingredient_ids[name],
                        default_portions=portions,
                        max_portions=portions + 2,
                        is_removable=removable,
                    )
                )
 
            print(
                f"   {totals['serving_size_g']} g | "
                f"{totals['calories']} kcal | P {totals['protein_g']} | "
                f"C {totals['carbs_g']} | F {totals['fat_g']} | "
                f"{meal['price']} JOD"
            )
 
        # 4) Fill meal_type for existing products that have none
        for slug, meal_type in MEAL_TYPE_BY_CATEGORY.items():
            cat = db.scalar(select(Category).where(Category.slug == slug))
            if cat is None:
                continue
            for product in db.scalars(
                select(Product).where(
                    Product.category_id == cat.id,
                    Product.meal_type.is_(None),
                )
            ).all():
                product.meal_type = meal_type
                print(f"meal_type={meal_type}: {product.name}")
 
        db.commit()
    finally:
        db.close()
 
 
if __name__ == "__main__":
    main()
 
