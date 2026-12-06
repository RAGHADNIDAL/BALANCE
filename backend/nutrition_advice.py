"""Food advice for the InBody report: plain code, no AI.

It looks at the report (goal, weakest muscle, body fat) and the daily
targets, decides what the person should eat more of, and picks meals from
the store that help. The same input always gives the same advice.
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from inbody_report import LOW_BELOW
from models import Product

MEALS_PER_DAY = 3
MAX_PRODUCTS = 6
MIN_MEAL_PROTEIN_G = 15  # a meal needs this much protein to count as "high protein"


def choose_focus(report: dict) -> str:
    """What the person should eat more of: protein, energy or balance."""
    if report["fat"]["category"] == "low":
        return "energy"

    goal = report["nutrition"]["goal"]
    if goal in ("build_muscle", "lose_fat"):
        return "protein"
    if report["weakest"]["value"] < LOW_BELOW:
        return "protein"
    return "balance"


def advice_text(focus: str, report: dict) -> tuple[str, str]:
    """(headline, reason) for the card at the top."""
    n = report["nutrition"]
    per_meal_protein = round(n["protein_g"] / MEALS_PER_DAY)

    if focus == "protein":
        reasons = []
        weakest = report["weakest"]
        if weakest["value"] < LOW_BELOW:
            reasons.append(
                f"your {weakest['label'].lower()} is at "
                f"{weakest['value']:.0f}% of normal"
            )
        if n["goal"] == "build_muscle":
            reasons.append("you want to build muscle")
        elif n["goal"] == "lose_fat":
            reasons.append("protein protects your muscle while you lose fat")

        because = ""
        if reasons:
            joined = " and ".join(reasons)
            because = f"Because {joined}. "
        return (
            "Your body needs more protein.",
            f"{because}Aim for about {n['protein_g']} g of protein a day, "
            f"roughly {per_meal_protein} g in each meal.",
        )

    if focus == "energy":
        return (
            "Your body needs more energy.",
            "Your body fat is on the low side, so do not cut calories. "
            f"Aim for about {n['calories']} kcal a day with meals that "
            "also carry protein.",
        )

    return (
        "Your nutrition looks balanced.",
        f"Keep about {n['calories']} kcal and {n['protein_g']} g of protein "
        "a day. These meals fit your plan.",
    )


def _score(focus: str, goal: str, p: dict, per_meal_cal: float) -> float:
    """Higher is better."""
    density = p["protein_g"] / p["calories"] * 100  # g of protein per 100 kcal

    if focus == "protein":
        # Building muscle: the most protein. Otherwise: the leanest protein.
        return p["protein_g"] if goal == "build_muscle" else density
    if focus == "energy":
        return p["calories"] + p["protein_g"] * 4
    # balance: close to one third of the daily calories
    return -abs(p["calories"] - per_meal_cal)


def _passes(focus: str, goal: str, p: dict, per_meal_cal: float, per_meal_protein: float) -> bool:
    if focus == "protein":
        if p["protein_g"] < MIN_MEAL_PROTEIN_G:
            return False
        limit = 1.6 if goal == "build_muscle" else 1.25
        return p["calories"] <= per_meal_cal * limit
    if focus == "energy":
        return p["protein_g"] >= 10 and p["calories"] >= per_meal_cal * 0.8
    return p["protein_g"] >= per_meal_protein * 0.8


def recommend_products(db: Session, report: dict) -> dict:
    n = report["nutrition"]
    focus = choose_focus(report)
    headline, reason = advice_text(focus, report)

    per_meal_cal = n["calories"] / MEALS_PER_DAY
    per_meal_protein = n["protein_g"] / MEALS_PER_DAY

    rows = db.scalars(
        select(Product).where(
            Product.is_available.is_(True),
            Product.calories.is_not(None),
            Product.calories > 0,
            Product.protein_g.is_not(None),
        )
    ).all()

    candidates = [
        {
            "id": r.id,
            "name": r.name,
            "image_url": r.image_url,
            "price": float(r.price),
            "calories": int(r.calories),
            "protein_g": float(r.protein_g),
            "carbs_g": float(r.carbs_g) if r.carbs_g is not None else None,
            "fat_g": float(r.fat_g) if r.fat_g is not None else None,
        }
        for r in rows
    ]

    goal = n["goal"]
    good = [p for p in candidates if _passes(focus, goal, p, per_meal_cal, per_meal_protein)]
    if not good:
        # Nothing fits the strict rules: still show the best protein sources
        good = [p for p in candidates if p["protein_g"] > 0]
        goal_for_score, focus_for_score = goal, "protein"
    else:
        goal_for_score, focus_for_score = goal, focus

    good.sort(
        key=lambda p: (-_score(focus_for_score, goal_for_score, p, per_meal_cal), p["name"])
    )

    products = []
    seen = set()
    for p in good:
        if p["name"] in seen:
            continue
        seen.add(p["name"])

        daily_share = round(p["protein_g"] / n["protein_g"] * 100) if n["protein_g"] else 0
        products.append({
            **p,
            "highlight": (
                f"{p['calories']} kcal"
                if focus == "energy"
                else f"+{p['protein_g']:.0f}g protein"
            ),
            "protein_share_percent": daily_share,
        })
        if len(products) == MAX_PRODUCTS:
            break

    return {
        "focus": focus,
        "headline": headline,
        "reason": reason,
        "daily": {"protein_g": n["protein_g"], "calories": n["calories"]},
        "per_meal": {
            "protein_g": round(per_meal_protein),
            "calories": round(per_meal_cal),
        },
        "products": products,
    }