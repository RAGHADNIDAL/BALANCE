"""InBody report: every number and decision here is plain code.
 
Nothing in this file calls an AI model, so the same input always gives
the same report and the rules can be tested.
"""
 
from inbody_service import LIMITS
 
LOW_BELOW = 90      # segment under 90% of normal = weak
HIGH_ABOVE = 110    # segment over 110% of normal = very strong
 
SEGMENTS = [
    ("right_arm", "Right arm"),
    ("left_arm", "Left arm"),
    ("trunk", "Trunk"),
    ("right_leg", "Right leg"),
    ("left_leg", "Left leg"),
]
 
GOALS = {"lose_fat", "build_muscle", "maintain"}
SEXES = {"male", "female"}
 
# Body-fat ranges (%): (upper limit, category)
FAT_RANGES = {
    "male": [(71, "low"), (20, "healthy"), (25, "slightly_high"), (100, "high")],
    "female": [(15, "low"), (28, "healthy"), (33, "slightly_high"), (100, "high")],
}
 
 
def segment_status(value: float) -> str:
    if value < LOW_BELOW:
        return "low"
    if value > HIGH_ABOVE:
        return "high"
    return "normal"
 
 
def fat_category(percent: float, sex: str) -> str:
    for upper, name in FAT_RANGES[sex]:
        if percent < upper:
            return name
    return "high"
 
 
def validate_input(values: dict, sex: str, goal: str) -> dict:
    if sex not in SEXES:
        raise ValueError("sex must be male or female")
    if goal not in GOALS:
        raise ValueError("goal is not valid")
 
    clean = {}
    for name, (low, high) in LIMITS.items():
        raw = values.get(name)
        if raw is None:
            raise ValueError(f"{name} is missing")
        number = float(raw)
        if not low <= number <= high:
            raise ValueError(f"{name} is out of range")
        clean[name] = number
    return clean
 
 
def exercises_for(weakest_key: str, weakest_value: float, segs: dict) -> list[str]:
    if weakest_value >= LOW_BELOW:
        return [
            "Your muscle balance looks good. Keep a full-body routine "
            "with squats, rows and presses, 3 times a week."
        ]
 
    if weakest_key in ("right_arm", "left_arm"):
        side = "right" if weakest_key == "right_arm" else "left"
        return [
            f"Arm focus: biceps curls and triceps extensions (3x12) with "
            f"one dumbbell per arm, always starting with your {side} arm."
        ]
    if weakest_key in ("right_leg", "left_leg"):
        side = "right" if weakest_key == "right_leg" else "left"
        return [
            f"Leg focus: Bulgarian split squats and lunges (3x10 each "
            f"side), always starting with your {side} leg."
        ]
    return [
        "Trunk focus: planks, dead bugs and rows (3 sets each), "
        "then add deadlifts when your form is solid."
    ]
 
 
def imbalance_notes(segs: dict) -> list[dict]:
    notes = []
    for label, left, right in (
        ("arms", "left_arm", "right_arm"),
        ("legs", "left_leg", "right_leg"),
    ):
        gap = abs(segs[left] - segs[right])
        if gap >= 8:
            weaker = "left" if segs[left] < segs[right] else "right"
            notes.append({
                "kind": "warn",
                "text": f"Your {label} are uneven by {gap:.0f} points: "
                        f"the {weaker} side is weaker.",
            })
    return notes
 
 
def nutrition_for(weight: float, fat_percent: float, goal: str, fat_cat: str) -> dict:
    # Katch-McArdle: needs only lean body mass, which InBody gives us
    lean_mass = weight * (1 - fat_percent / 100)
    bmr = 370 + 21.6 * lean_mass
    maintenance = bmr * 1.4  # light-to-moderate activity
 
    factor = {"lose_fat": 0.80, "build_muscle": 1.10, "maintain": 1.0}[goal]
    calories = round(maintenance * factor / 10) * 10
 
    protein_per_kg = 1.6 if goal == "maintain" else 2.0
    protein = round(weight * protein_per_kg)
    fat = round(calories * 0.25 / 9)
    carbs = max(0, round((calories - protein * 4 - fat * 9) / 4))
 
    notes = []
    if fat_cat in ("high", "slightly_high"):
        notes.append({
            "kind": "warn",
            "text": f"Your body fat ({fat_percent:.0f}%) is above the "
                    "healthy range. Choose high-protein meals and keep "
                    "sweets low.",
        })
    elif fat_cat == "low":
        notes.append({
            "kind": "warn",
            "text": f"Your body fat ({fat_percent:.0f}%) is on the low "
                    "side. Do not cut calories further.",
        })
    else:
        notes.append({
            "kind": "good",
            "text": f"Your body fat ({fat_percent:.0f}%) is in the "
                    "healthy range.",
        })
 
    return {
        "goal": goal,
        "calories": calories,
        "protein_g": protein,
        "carbs_g": carbs,
        "fat_g": fat,
        "notes": notes,
        "disclaimer": "These are estimates, not medical advice.",
    }
 
 
def build_report(values: dict, sex: str, goal: str) -> dict:
    v = validate_input(values, sex, goal)
    segs = {key: v[key] for key, _ in SEGMENTS}
    labels = dict(SEGMENTS)
 
    segments = [
        {"key": key, "label": labels[key], "value": segs[key],
         "status": segment_status(segs[key])}
        for key, _ in SEGMENTS
    ]
 
    strongest_key = max(segs, key=lambda k: segs[k])
    weakest_key = min(segs, key=lambda k: segs[k])
 
    insights = [
        {"kind": "good",
         "text": f"Strongest part: {labels[strongest_key]} "
                 f"({segs[strongest_key]:.0f}%)"},
        {"kind": "warn" if segs[weakest_key] < LOW_BELOW else "good",
         "text": f"Weakest part: {labels[weakest_key]} "
                 f"({segs[weakest_key]:.0f}%)"},
    ]
    insights += imbalance_notes(segs)
 
    category = fat_category(v["fat_percent"], sex)
 
    return {
        "segments": segments,
        "strongest": {"key": strongest_key, "label": labels[strongest_key],
                      "value": segs[strongest_key]},
        "weakest": {"key": weakest_key, "label": labels[weakest_key],
                    "value": segs[weakest_key]},
        "insights": insights,
        "exercises": exercises_for(weakest_key, segs[weakest_key], segs),
        "fat": {"percent": v["fat_percent"], "category": category},
        "nutrition": nutrition_for(
            v["weight_kg"], v["fat_percent"], goal, category
        ),
    }
 
