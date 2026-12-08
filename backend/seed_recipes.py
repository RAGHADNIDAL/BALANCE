"""Give EVERY meal a real recipe, so Customize can add / remove ingredients.

For each meal that has no recipe yet, this script reads the meal's
`ingredients` text (for example "Fresh mozzarella, tomato, basil ..."),
matches every word to the TABLE below, and builds the recipe rows
(product_ingredients). Then the meal's serving size, calories,
protein, carbs and fat are CALCULATED from the recipe, the same way
as the tuna salads.

Rules
  * A meal that already has a real recipe (the tuna salads) is skipped.
  * Spices (cumin, paprika ...) are skipped: they add almost no calories.
  * The first matched ingredient is the "main" one and cannot be removed.
  * Nutrition values are rounded ESTIMATES per 100 g (USDA-style),
    portions and prices are demo values you can edit.

Usage (from the backend folder)
  python seed_recipes.py            dry run: prints old -> new, saves nothing
  python seed_recipes.py --apply    saves the recipes and new numbers

Safe to run again: meals that already have a recipe are skipped.
"""
import sys

from sqlalchemy import delete, select

from database import SessionLocal
from models import Ingredient, Product, ProductIngredient

# price (JOD) of one portion, by group
PRICE = {"P": 0.50, "D": 0.25, "G": 0.20, "V": 0.10, "F": 0.20, "N": 0.30, "S": 0.10}

# (words in the meal text, display name, portion_g,
#  kcal, protein, carbs, fat per 100 g, price group, typical grams in a meal)
TABLE = [
    # --- proteins
    (("chicken breast", "grilled chicken", "grilled chicken breast", "spiced chicken"),
     "Grilled chicken", 50, 165, 31, 0, 3.6, "P", 120),
    (("beef kofta",), "Beef kofta", 50, 240, 18, 3, 17, "P", 120),
    (("beef strips",), "Beef strips", 50, 250, 26, 0, 15, "P", 110),
    (("ground beef",), "Ground beef", 50, 250, 26, 0, 15, "P", 100),
    (("ground turkey",), "Ground turkey", 50, 200, 27, 0, 10, "P", 120),
    (("sliced turkey",), "Sliced turkey", 30, 110, 17, 2, 3, "P", 60),
    (("grilled salmon", "salmon steak"), "Salmon", 50, 206, 22, 0, 12, "P", 130),
    (("smoked salmon",), "Smoked salmon", 30, 117, 18, 0, 4.3, "P", 50),
    (("cod fillet",), "Cod fillet", 50, 105, 23, 0, 0.9, "P", 150),
    (("shrimp", "grilled shrimp"), "Shrimp", 40, 99, 24, 0.2, 0.3, "P", 110),
    (("falafel",), "Falafel", 30, 333, 13, 32, 18, "P", 80),
    (("grilled halloumi",), "Grilled halloumi", 30, 321, 21, 2, 25, "D", 60),
    (("eggs", "boiled egg", "poached egg"), "Egg", 50, 155, 13, 1.1, 11, "P", 50),
    (("egg whites",), "Egg whites", 33, 52, 11, 0.7, 0.2, "P", 100),
    (("whey protein",), "Whey protein", 30, 400, 80, 8, 6, "P", 30),
    # --- dairy and sauces
    (("fresh mozzarella", "mozzarella"), "Mozzarella", 30, 280, 18, 3, 22, "D", 80),
    (("feta",), "Feta", 20, 264, 14, 4, 21, "D", 30),
    (("parmesan",), "Parmesan", 10, 431, 38, 4, 29, "D", 10),
    (("blue cheese",), "Blue cheese", 15, 353, 21, 2, 29, "D", 20),
    (("cheese",), "Cheese", 20, 400, 25, 1.3, 33, "D", 25),
    (("light cream cheese",), "Light cream cheese", 20, 140, 7, 6, 10, "D", 25),
    (("herb cream cheese",), "Herb cream cheese", 20, 250, 6, 5, 24, "D", 25),
    (("greek yogurt", "yogurt"), "Greek yogurt", 60, 73, 10, 4, 2, "D", 120),
    (("yogurt sauce",), "Yogurt sauce", 30, 70, 4, 5, 4, "S", 40),
    (("garlic sauce",), "Garlic sauce", 15, 450, 1, 3, 48, "S", 20),
    (("sour cream",), "Sour cream", 20, 198, 2.4, 4.6, 19, "D", 30),
    (("light cream",), "Light cream", 15, 195, 3, 4, 19, "D", 40),
    (("milk",), "Milk", 100, 61, 3.2, 4.8, 3.3, "D", 120),
    (("almond milk",), "Almond milk", 100, 15, 0.6, 0.3, 1.2, "D", 150),
    (("coconut milk",), "Coconut milk", 50, 197, 2, 3, 21, "D", 60),
    (("hummus",), "Hummus", 30, 166, 8, 14, 10, "S", 60),
    (("tahini sauce",), "Tahini sauce", 20, 200, 6, 8, 17, "S", 25),
    (("guacamole",), "Guacamole", 30, 155, 2, 9, 14, "S", 60),
    (("tomato salsa",), "Tomato salsa", 30, 36, 1.5, 7, 0.2, "S", 50),
    (("tomato sauce",), "Tomato sauce", 50, 29, 1.3, 6.6, 0.2, "S", 80),
    (("light caesar dressing",), "Caesar dressing (light)", 15, 150, 2, 10, 12, "S", 20),
    (("soy sauce",), "Soy sauce", 5, 53, 8, 5, 0.6, "S", 8),
    (("balsamic glaze",), "Balsamic glaze", 10, 270, 0.5, 65, 0, "S", 10),
    (("balsamic vinegar",), "Balsamic vinegar", 10, 88, 0.5, 17, 0, "S", 10),
    (("olive oil",), "Olive oil", 5, 883, 0, 0, 99.9, "S", 8),
    (("coconut oil",), "Coconut oil", 5, 892, 0, 0, 99, "S", 5),
    (("honey",), "Honey", 10, 304, 0.3, 82, 0, "S", 10),
    (("peanut butter",), "Peanut butter", 15, 588, 25, 20, 50, "N", 20),
    (("almond butter",), "Almond butter", 15, 614, 21, 19, 56, "N", 15),
    (("bacon",), "Bacon", 10, 541, 37, 1.4, 42, "P", 15),
    # --- grains, bread, beans
    (("whole grain bread",), "Whole grain bread", 35, 250, 12, 43, 4, "G", 70),
    (("whole grain bagel",), "Whole grain bagel", 45, 250, 10, 48, 2, "G", 90),
    (("sesame bagel",), "Sesame bagel", 45, 270, 10, 52, 2, "G", 90),
    (("whole grain wrap", "whole wheat tortillas"), "Whole grain wrap", 60, 290, 9, 48, 7, "G", 70),
    (("pita bread",), "Pita bread", 60, 275, 9, 56, 1.2, "G", 60),
    (("toasted pita",), "Toasted pita", 15, 340, 11, 64, 4, "G", 20),
    (("croutons",), "Croutons", 10, 407, 11, 74, 6, "G", 15),
    (("basmati rice", "rice", "white rice"), "Cooked rice", 60, 130, 2.7, 28, 0.3, "G", 150),
    (("quinoa",), "Cooked quinoa", 60, 120, 4.4, 21.3, 1.92, "G", 100),
    (("bulgur",), "Cooked bulgur", 50, 83, 3, 18.6, 0.2, "G", 100),
    (("baby potatoes",), "Roasted baby potatoes", 50, 110, 2.5, 22, 1.5, "G", 150),
    (("oats", "rolled oats"), "Rolled oats", 20, 379, 13, 67, 6.5, "G", 40),
    (("granola", "almond granola", "oat granola"), "Granola", 20, 450, 10, 64, 18, "G", 30),
    (("spiced oat crumble",), "Oat crumble", 15, 430, 7, 65, 16, "G", 20),
    (("puffed quinoa",), "Puffed quinoa", 10, 375, 13, 68, 6, "G", 10),
    (("red lentils",), "Cooked red lentils", 60, 116, 9, 20, 0.4, "G", 100),
    (("chickpeas",), "Chickpeas", 50, 164, 8.9, 27, 2.6, "G", 80),
    (("black beans",), "Black beans", 50, 132, 8.9, 24, 0.5, "G", 70),
    (("corn",), "Sweet corn", 30, 96, 3.41, 21.0, 1.5, "G", 40),
    (("vegetable broth",), "Vegetable broth", 100, 6, 0.3, 1, 0.1, "V", 120),
    (("chia seeds",), "Chia seeds", 10, 486, 17, 42, 31, "N", 12),
    # --- fruit, nuts, seeds
    (("avocado",), "Avocado", 40, 160, 2.0, 8.53, 14.7, "F", 60),
    (("banana", "ripe bananas"), "Banana", 60, 89, 1.1, 23, 0.3, "F", 60),
    (("strawberries",), "Strawberries", 40, 32, 0.7, 7.7, 0.3, "F", 50),
    (("blueberries",), "Blueberries", 30, 57, 0.7, 14, 0.3, "F", 40),
    (("raspberries",), "Raspberries", 30, 52, 1.2, 12, 0.7, "F", 30),
    (("frozen berries",), "Frozen berries", 50, 50, 0.8, 12, 0.4, "F", 100),
    (("mango",), "Mango", 50, 60, 0.8, 15, 0.4, "F", 80),
    (("apple",), "Apple", 60, 52, 0.3, 14, 0.2, "F", 100),
    (("orange",), "Orange", 60, 47, 0.9, 12, 0.1, "F", 80),
    (("grapefruit",), "Grapefruit", 60, 42, 0.8, 11, 0.1, "F", 80),
    (("dried cranberries",), "Dried cranberries", 15, 308, 0.1, 82, 1.4, "F", 15),
    (("lemon",), "Lemon wedge", 15, 29, 1.1, 9.32, 0.3, "F", 15),
    (("lime",), "Lime wedge", 15, 30, 0.7, 10, 0.2, "F", 15),
    (("shredded coconut",), "Shredded coconut", 10, 660, 6.9, 24, 65, "N", 10),
    (("walnuts",), "Walnuts", 15, 654, 15, 14, 65, "N", 20),
    (("almonds",), "Almonds", 15, 579, 21, 22, 50, "N", 20),
    (("peanuts",), "Peanuts", 15, 567, 26, 16, 49, "N", 15),
    (("pine nuts",), "Pine nuts", 10, 673, 14, 13, 68, "N", 8),
    (("pumpkin seeds",), "Pumpkin seeds", 10, 559, 30, 11, 49, "N", 12),
    (("sesame seeds",), "Sesame seeds", 5, 573, 18, 23, 50, "N", 5),
    (("almond flour",), "Almond flour", 15, 571, 21, 21, 50, "N", 30),
    (("cocoa powder",), "Cocoa powder", 5, 228, 20, 58, 14, "N", 10),
    (("dark chocolate", "dark chocolate chips"), "Dark chocolate", 10, 546, 5, 61, 31, "N", 15),
    # --- vegetables and herbs
    (("tomato",), "Tomato", 40, 18, 0.9, 3.9, 0.2, "V", 60),
    (("cherry tomatoes",), "Cherry tomatoes", 40, 18, 0.88, 3.89, 0.2, "V", 50),
    (("sun-dried tomatoes",), "Sun-dried tomatoes", 10, 258, 14, 56, 3, "V", 15),
    (("cucumber",), "Cucumber", 40, 15, 0.65, 3.63, 0.11, "V", 60),
    (("lettuce",), "Green leaf lettuce", 30, 15, 1.36, 2.87, 0.15, "V", 50),
    (("romaine lettuce",), "Romaine lettuce", 30, 17, 1.2, 3.3, 0.3, "V", 50),
    (("arugula",), "Arugula", 15, 25, 2.6, 3.7, 0.7, "V", 20),
    (("spinach", "baby spinach"), "Spinach", 20, 23, 2.9, 3.6, 0.4, "V", 30),
    (("red onion",), "Red onion", 15, 44, 0.94, 9.93, 0.1, "V", 20),
    (("onion",), "Onion", 20, 40, 1.1, 9.3, 0.1, "V", 25),
    (("spring onion",), "Spring onion", 10, 32, 1.83, 7.34, 0.19, "V", 10),
    (("bell pepper", "bell peppers", "red bell pepper"), "Bell pepper", 30, 31, 1, 6, 0.3, "V", 40),
    (("zucchini",), "Zucchini", 50, 17, 1.2, 3.1, 0.3, "V", 100),
    (("broccoli",), "Broccoli", 50, 35, 2.4, 7, 0.4, "V", 80),
    (("brussels sprouts",), "Brussels sprouts", 50, 43, 3.4, 9, 0.3, "V", 100),
    (("asparagus",), "Asparagus", 40, 22, 2.4, 4, 0.2, "V", 100),
    (("carrot", "carrots", "roasted carrots"), "Carrot", 40, 41, 0.9, 10, 0.2, "V", 60),
    (("celery",), "Celery", 20, 14, 0.7, 3, 0.2, "V", 30),
    (("radish",), "Radish", 15, 16, 0.7, 3.4, 0.1, "V", 25),
    (("mushrooms", "grilled mushrooms"), "Mushrooms", 40, 22, 3.1, 3.3, 0.3, "V", 80),
    (("roasted beetroot",), "Roasted beetroot", 50, 44, 1.7, 10, 0.2, "V", 100),
    (("artichoke hearts",), "Artichoke hearts", 30, 50, 3, 11, 0.3, "V", 40),
    (("olives",), "Olives", 10, 115, 0.8, 6, 11, "V", 30),
    (("capers",), "Capers", 5, 23, 2.4, 4.9, 0.9, "V", 5),
    (("garlic", "roasted garlic"), "Garlic", 5, 149, 6.4, 33, 0.5, "V", 5),
    (("ginger",), "Ginger", 3, 80, 1.8, 18, 0.8, "V", 3),
    (("microgreens",), "Microgreens", 5, 31, 3, 5, 0.4, "V", 5),
    (("basil",), "Fresh basil", 5, 23, 3.15, 2.65, 0.64, "V", 5),
    (("parsley",), "Parsley", 5, 36, 3, 6.3, 0.8, "V", 8),
    (("mint",), "Mint", 3, 44, 3.3, 8, 0.7, "V", 5),
    (("cilantro",), "Cilantro", 3, 23, 2.1, 3.7, 0.5, "V", 5),
    (("dill",), "Dill", 3, 43, 3.5, 7, 1.1, "V", 3),
]

# Spices: almost no calories, not worth a customize row
SKIP_WORDS = {
    "cumin", "paprika", "black pepper", "cinnamon", "vanilla", "oregano",
    "rosemary", "thyme", "sumac", "chili flakes", "chili",
}

ALIASES = {word: row for row in TABLE for word in row[0]}


def build_recipe(text: str):
    """Ordered list of matched table rows + the words not matched."""
    rows, unmatched = [], []
    for word in (w.strip().lower() for w in text.split(",")):
        if not word or word in SKIP_WORDS:
            continue
        row = ALIASES.get(word)
        if row is None:
            unmatched.append(word)
        elif row not in rows:
            rows.append(row)
    return rows, unmatched


def main() -> None:
    apply = "--apply" in sys.argv
    db = SessionLocal()
    try:
        ingredients = {i.name: i for i in db.scalars(select(Ingredient)).all()}
        links = db.execute(
            select(ProductIngredient.product_id, Ingredient.name)
            .join(Ingredient, ProductIngredient.ingredient_id == Ingredient.id)
        ).all()
        names_by_product: dict[int, list[str]] = {}
        for product_id, name in links:
            names_by_product.setdefault(product_id, []).append(name)

        done = 0
        for product in db.scalars(
            select(Product).where(Product.is_available.is_(True))
            .order_by(Product.id)
        ).all():
            current = names_by_product.get(product.id, [])
            # real recipe (tuna salads) -> keep. Only the old
            # "(serving)" placeholder is replaced.
            if current and not all(n.endswith(" (serving)") for n in current):
                continue
            if not product.ingredients:
                print(f"SKIP (no ingredients text): {product.name}")
                continue

            rows, unmatched = build_recipe(product.ingredients)
            if not rows:
                print(f"SKIP (nothing matched): {product.name}")
                continue

            # Scale the typical amounts so the meal lands close to its
            # current calories (typical amounts are only a first guess)
            scale = 1.0
            if product.calories:
                guess = 0.0
                for row in rows:
                    o = ingredients.get(row[1])
                    k = float(o.calories_per_100g) if o else row[3]
                    guess += k * row[8] / 100
                if guess > 0:
                    scale = min(1.6, max(0.5, product.calories / guess))

            plan = []  # (table row, portions, removable)
            grams = kcal = protein = carbs = fat = 0.0
            for index, row in enumerate(rows):
                _w, name, portion_g, k, p, c, f, group, typical = row
                # an ingredient that already exists keeps its own values
                old = ingredients.get(name)
                if old is not None:
                    portion_g = old.portion_g
                    k, p, c, f = (float(old.calories_per_100g),
                                  float(old.protein_per_100g),
                                  float(old.carbs_per_100g),
                                  float(old.fat_per_100g))
                portions = max(1, round(typical * scale / portion_g))
                weight = portion_g * portions
                grams += weight
                kcal += k * weight / 100
                protein += p * weight / 100
                carbs += c * weight / 100
                fat += f * weight / 100
                plan.append((row, portions, index > 0))

            new = {
                "serving_size_g": round(grams),
                "calories": round(kcal),
                "protein_g": round(protein, 1),
                "carbs_g": round(carbs, 1),
                "fat_g": round(fat, 1),
            }
            print(
                f"{product.name}: {product.calories} kcal -> "
                f"{new['calories']} | P {product.protein_g} -> "
                f"{new['protein_g']} | {len(plan)} ingredients"
                + (f" | not matched: {', '.join(unmatched)}" if unmatched else "")
            )

            if not apply:
                continue

            # remove the old "(serving)" placeholder of this meal
            db.execute(delete(ProductIngredient).where(
                ProductIngredient.product_id == product.id))
            db.flush()

            for row, portions, removable in plan:
                _w, name, portion_g, k, p, c, f, group, _typ = row
                ingredient = ingredients.get(name)
                if ingredient is None:
                    ingredient = Ingredient(
                        name=name, portion_g=portion_g,
                        calories_per_100g=k, protein_per_100g=p,
                        carbs_per_100g=c, fat_per_100g=f,
                        price_per_portion=PRICE[group],
                    )
                    db.add(ingredient)
                    db.flush()
                    ingredients[name] = ingredient
                db.add(ProductIngredient(
                    product_id=product.id,
                    ingredient_id=ingredient.id,
                    default_portions=portions,
                    max_portions=portions + 2,
                    is_removable=removable,
                ))
            for key, value in new.items():
                setattr(product, key, value)
            done += 1

        if apply:
            # drop the unused "(serving)" placeholder ingredients
            used = set(db.scalars(select(ProductIngredient.ingredient_id)).all())
            for name, ingredient in list(ingredients.items()):
                if name.endswith(" (serving)") and ingredient.id not in used:
                    db.delete(ingredient)
            db.commit()
            print(f"\nSaved. {done} meals now have real recipes.")
        else:
            print("\nDry run only - nothing was saved. Add --apply to save.")
    finally:
        db.close()


if __name__ == "__main__":
    main()