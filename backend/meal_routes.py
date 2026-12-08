"""Meal customization: the server calculates everything.
 
The customer changes how many portions of each ingredient the meal has.
This file recalculates calories, protein, carbs, fat, weight and price
from the ingredients table. The AI never calculates a number.
 
Endpoints:
  GET  /meals/{product_id}/customization   ingredients + limits + defaults
  POST /meals/{product_id}/customize       new totals for chosen portions
"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session
 
from database import SessionLocal
from models import Ingredient, Product, ProductIngredient
 
router = APIRouter(prefix="/meals", tags=["meals"])
 
 
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
 
 
class CustomizeRequest(BaseModel):
    # ingredient_id -> number of portions (0 = removed)
    portions: dict[int, int] = {}
 
 
def _load_recipe(db: Session, product_id: int):
    product = db.get(Product, product_id)
    if product is None or not product.is_available:
        raise HTTPException(status_code=404, detail="Meal not found.")
 
    rows = db.execute(
        select(ProductIngredient, Ingredient)
        .join(Ingredient, ProductIngredient.ingredient_id == Ingredient.id)
        .where(ProductIngredient.product_id == product_id)
        .order_by(ProductIngredient.id)
    ).all()
 
    if not rows:
        raise HTTPException(
            status_code=404,
            detail="This product cannot be customized.",
        )
    return product, rows
 
 
def _min_portions(link: ProductIngredient) -> int:
    # An ingredient that cannot be removed keeps at least 1 portion
    return 0 if link.is_removable else 1
 
 
def _calculate(product: Product, rows, chosen: dict[int, int]) -> dict:
    grams = kcal = protein = carbs = fat = 0.0
    price = float(product.price)
    items = []
 
    for link, ingredient in rows:
        portions = chosen.get(ingredient.id, link.default_portions)
 
        weight = ingredient.portion_g * portions
        grams += weight
        kcal += float(ingredient.calories_per_100g) * weight / 100
        protein += float(ingredient.protein_per_100g) * weight / 100
        carbs += float(ingredient.carbs_per_100g) * weight / 100
        fat += float(ingredient.fat_per_100g) * weight / 100
 
        # Price moves up or down from the base price
        price += (
            (portions - link.default_portions)
            * float(ingredient.price_per_portion)
        )
 
        items.append(
            {
                "ingredient_id": ingredient.id,
                "name": ingredient.name,
                "portions": portions,
                "grams": weight,
            }
        )
 
    return {
        "ingredients": items,
        "totals": {
            "serving_size_g": round(grams),
            "calories": round(kcal),
            "protein_g": round(protein, 1),
            "carbs_g": round(carbs, 1),
            "fat_g": round(fat, 1),
            "price": round(price, 2),
        },
        "price_change": round(price - float(product.price), 2),
    }
 
 
@router.get("/{product_id}/customization")
def get_customization(product_id: int, db: Session = Depends(get_db)):
    product, rows = _load_recipe(db, product_id)
 
    defaults = {
        ingredient.id: link.default_portions for link, ingredient in rows
    }
    result = _calculate(product, rows, defaults)
 
    return {
        "product": {
            "id": product.id,
            "name": product.name,
            "image_url": product.image_url,
            "base_price": float(product.price),
        },
        "ingredients": [
            {
                "ingredient_id": ingredient.id,
                "name": ingredient.name,
                "portion_g": ingredient.portion_g,
                "default_portions": link.default_portions,
                "min_portions": _min_portions(link),
                "max_portions": link.max_portions,
                "price_per_portion": float(ingredient.price_per_portion),
            }
            for link, ingredient in rows
        ],
        "totals": result["totals"],
    }
 
 
@router.post("/{product_id}/customize")
def customize_meal(
    product_id: int,
    request: CustomizeRequest,
    db: Session = Depends(get_db),
):
    product, rows = _load_recipe(db, product_id)
 
    links = {ingredient.id: link for link, ingredient in rows}
 
    # Never trust the phone: check every value against the database
    for ingredient_id, portions in request.portions.items():
        link = links.get(ingredient_id)
        if link is None:
            raise HTTPException(
                status_code=422,
                detail=f"Ingredient {ingredient_id} is not in this meal.",
            )
        if portions < _min_portions(link) or portions > link.max_portions:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"Ingredient {ingredient_id}: portions must be "
                    f"between {_min_portions(link)} and "
                    f"{link.max_portions}."
                ),
            )
 
    return _calculate(product, rows, request.portions)
 
