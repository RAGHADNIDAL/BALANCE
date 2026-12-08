import sys
 
from inbody_report import build_report, fat_category, segment_status
 
failures = 0
 
 
def check(name, condition):
    global failures
    print(("[OK]   " if condition else "[FAIL] ") + name)
    if not condition:
        failures += 1
 
 
VALUES = {
    "weight_kg": 82, "muscle_kg": 34, "fat_percent": 27,
    "right_arm": 92, "left_arm": 88, "trunk": 104,
    "right_leg": 97, "left_leg": 101,
}
 
r = build_report(VALUES, "male", "lose_fat")
check("strongest is the trunk", r["strongest"]["key"] == "trunk")
check("weakest is the left arm", r["weakest"]["key"] == "left_arm")
check("left arm (88) is low", [s for s in r["segments"] if s["key"] == "left_arm"][0]["status"] == "low")
check("trunk (104) is normal", [s for s in r["segments"] if s["key"] == "trunk"][0]["status"] == "normal")
check("arm exercise mentions left arm", "left arm" in r["exercises"][0])
check("fat 27% male is high", r["fat"]["category"] == "high")
check("fat note is a warning", r["nutrition"]["notes"][0]["kind"] == "warn")
 
n = r["nutrition"]
check("protein = 2 g/kg", n["protein_g"] == 164)
check("macros add up to the calories (within rounding)",
      abs(n["protein_g"] * 4 + n["carbs_g"] * 4 + n["fat_g"] * 9 - n["calories"]) <= 15)
 
# Goal changes the calories in the right direction
lose = build_report(VALUES, "male", "lose_fat")["nutrition"]["calories"]
keep = build_report(VALUES, "male", "maintain")["nutrition"]["calories"]
gain = build_report(VALUES, "male", "build_muscle")["nutrition"]["calories"]
check("lose < maintain < build", lose < keep < gain)
 
# Thresholds
check("89.9 is low", segment_status(89.9) == "low")
check("90 is normal", segment_status(90) == "normal")
check("110 is normal", segment_status(110) == "normal")
check("110.1 is high", segment_status(110.1) == "high")
check("female 22% is healthy", fat_category(22, "female") == "healthy")
check("male 22% is slightly high", fat_category(22, "male") == "slightly_high")
 
# Balanced person
even = dict(VALUES, right_arm=100, left_arm=100, trunk=100, right_leg=100, left_leg=100, fat_percent=15)
e = build_report(even, "male", "maintain")
check("balanced person gets the general plan", "balance looks good" in e["exercises"][0])
check("healthy fat note is good", e["nutrition"]["notes"][0]["kind"] == "good")
 
# Uneven arms are reported
check("uneven legs/arms noted", any("uneven" in i["text"] for i in build_report(dict(VALUES, right_arm=100, left_arm=85), "male", "maintain")["insights"]))
 
# Bad input
for label, args in [
    ("missing value", (dict(VALUES, trunk=None), "male", "maintain")),
    ("out of range", (dict(VALUES, weight_kg=900), "male", "maintain")),
    ("bad sex", (VALUES, "x", "maintain")),
    ("bad goal", (VALUES, "male", "fly")),
]:
    try:
        build_report(*args)
        check(label + " rejected", False)
    except ValueError:
        check(label + " rejected", True)
 
print("\nRESULT:", "ALL TESTS PASSED" if failures == 0 else f"{failures} FAILED")
sys.exit(1 if failures else 0)
 
