"""InBody progress: compare a new scan with the previous scan.

The numbers and the good/bad decisions are plain code, so the same two
scans always give the same result and the rules can be tested.
The AI only writes a short friendly note from those finished numbers.
If the AI is not available, the app still shows the comparison.
"""

import json
import os
from datetime import datetime

from inbody_report import SEGMENTS

# Changes smaller than this are treated as "no real change"
# (the machine itself has a small measurement error).
MIN_CHANGE = {
    "weight_kg": 0.3,
    "muscle_kg": 0.2,
    "fat_percent": 0.3,
    "segment": 1.0,
}

METRICS = [
    ("weight_kg", "Weight", "kg"),
    ("muscle_kg", "Muscle mass", "kg"),
    ("fat_percent", "Body fat", "%"),
] + [(key, label, "%") for key, label in SEGMENTS]


def _threshold(key: str) -> float:
    return MIN_CHANGE.get(key, MIN_CHANGE["segment"])


def _judge(key: str, change: float, goal: str) -> str:
    """good / bad / same for one metric, depending on the user's goal."""
    if abs(change) < _threshold(key):
        return "same"

    if key == "fat_percent":
        return "good" if change < 0 else "bad"

    if key == "weight_kg":
        if goal == "lose_fat":
            return "good" if change < 0 else "bad"
        if goal == "build_muscle":
            return "good" if change > 0 else "bad"
        return "bad"  # maintain: any real weight change is a drift

    # muscle mass and the five segments: more is better
    return "good" if change > 0 else "bad"


def _days_between(older: datetime | None, newer: datetime | None) -> int | None:
    if older is None or newer is None:
        return None
    # the database may give time zones and tests may not: compare plainly
    return max(0, (newer.replace(tzinfo=None) - older.replace(tzinfo=None)).days)


def compare_scans(
    previous: dict,
    current: dict,
    goal: str,
    previous_date: datetime | None = None,
    current_date: datetime | None = None,
) -> dict:
    """Compare two sets of confirmed InBody values."""
    changes = []

    for key, label, unit in METRICS:
        old = previous.get(key)
        new = current.get(key)
        if old is None or new is None:
            continue
        change = round(float(new) - float(old), 1)
        changes.append({
            "key": key,
            "label": label,
            "unit": unit,
            "previous": float(old),
            "current": float(new),
            "change": change,
            "verdict": _judge(key, change, goal),
        })

    good = [c for c in changes if c["verdict"] == "good"]
    bad = [c for c in changes if c["verdict"] == "bad"]

    # The biggest win and the biggest worry (by relative size)
    def size(c):
        return abs(c["change"]) / _threshold(c["key"])

    best = max(good, key=size) if good else None
    worst = max(bad, key=size) if bad else None

    if len(good) > len(bad):
        overall = "improving"
    elif len(bad) > len(good):
        overall = "needs_attention"
    else:
        overall = "steady"

    return {
        "days_between": _days_between(previous_date, current_date),
        "changes": changes,
        "good_count": len(good),
        "bad_count": len(bad),
        "overall": overall,
        "best": best["key"] if best else None,
        "worst": worst["key"] if worst else None,
        "summary": summary_lines(changes, best, worst, overall),
        "coach_note": None,  # filled later by the AI (optional)
    }


def _fmt(change: dict) -> str:
    sign = "+" if change["change"] > 0 else ""
    return f"{change['label']} {sign}{change['change']:g} {change['unit']}"


def summary_lines(changes, best, worst, overall) -> list[str]:
    """Plain-code sentences, used when the AI note is not available."""
    if not changes:
        return ["Not enough data to compare yet."]

    lines = {
        "improving": "Good progress since your last scan.",
        "needs_attention": "Some numbers moved the wrong way since your last scan.",
        "steady": "Your numbers are mostly steady since your last scan.",
    }
    result = [lines[overall]]
    if best:
        result.append("Best change: " + _fmt(best))
    if worst:
        result.append("Needs attention: " + _fmt(worst))
    return result


# ---- the AI note (optional) ---------------------------------------------

NOTE_PROMPT = (
    "You are a friendly nutrition coach inside the BALANCE app. You get "
    "the finished comparison of two InBody scans of the same person, "
    "already calculated. Write 2 or 3 short, encouraging sentences in "
    "simple English that explain what changed and one practical tip for "
    "the next weeks. Use ONLY the numbers given. Never invent numbers, "
    "never diagnose, never give medical advice."
)


def ai_coach_note(comparison: dict, goal: str) -> str | None:
    """Ask Gemini for a short note. Returns None if anything fails."""
    key = os.getenv("GEMINI_API_KEY")
    if not key or not comparison["changes"]:
        return None

    try:
        from google import genai
        from google.genai import types

        from ai_service import MODEL_NAME

        facts = {
            "goal": goal,
            "days_between_scans": comparison["days_between"],
            "overall": comparison["overall"],
            "changes": [
                {
                    "metric": c["label"],
                    "from": c["previous"],
                    "to": c["current"],
                    "unit": c["unit"],
                    "verdict": c["verdict"],
                }
                for c in comparison["changes"]
            ],
        }

        client = genai.Client(api_key=key)
        response = client.models.generate_content(
            model=MODEL_NAME,
            contents=json.dumps(facts),
            config=types.GenerateContentConfig(
                system_instruction=NOTE_PROMPT,
                temperature=0.4,
            ),
        )
        text = (response.text or "").strip()
        return text[:600] or None
    except Exception as error:
        print("InBody coach note failed:", repr(error))
        return None