import base64
import sys
 
import inbody_service as ib
 
failures = 0
 
 
def check(name, condition):
    global failures
    print(("[OK]   " if condition else "[FAIL] ") + name)
    if not condition:
        failures += 1
 
 
# A normal, complete reading
full = ib.sanitize_reading(
    ib.InBodyReading(
        is_inbody_report=True, weight_kg=82, muscle_kg=34, fat_percent=27,
        right_arm=92, left_arm=88, trunk=104, right_leg=97, left_leg=101,
    )
)
check("complete reading has nothing missing", full["missing"] == [])
check("values are kept", full["values"]["trunk"] == 104)
 
# Impossible numbers are dropped, not trusted
bad = ib.sanitize_reading(
    ib.InBodyReading(
        is_inbody_report=True, weight_kg=820, muscle_kg=34, fat_percent=0.5,
        right_arm=9, left_arm=88, trunk=104, right_leg=97, left_leg=101,
    )
)
check("weight 820 is rejected", bad["values"]["weight_kg"] is None)
check("fat 0.5 is rejected", bad["values"]["fat_percent"] is None)
check("arm 9 is rejected", bad["values"]["right_arm"] is None)
check("rejected fields are listed as missing",
      set(bad["missing"]) == {"weight_kg", "fat_percent", "right_arm"})
 
# Not an InBody sheet
other = ib.sanitize_reading(ib.InBodyReading(is_inbody_report=False))
check("non-InBody flag is kept", other["is_inbody_report"] is False)
 
# Rounding
r = ib.sanitize_reading(
    ib.InBodyReading(is_inbody_report=True, weight_kg=81.96)
)
check("rounded to one decimal", r["values"]["weight_kg"] == 82.0)
 
# Image helpers
raw = b"fake-image"
b64 = base64.b64encode(raw).decode()
check("decode raw", ib.decode_image(b64) == raw)
check("decode data url", ib.decode_image("data:image/png;base64," + b64) == raw)
check("jpg -> jpeg", ib.clean_image_type("image/jpg") == "image/jpeg")
check("unknown type -> jpeg", ib.clean_image_type("text/plain") == "image/jpeg")
try:
    ib.decode_image("")
    check("empty image rejected", False)
except ValueError:
    check("empty image rejected", True)
 
print("\nRESULT:", "ALL TESTS PASSED" if failures == 0 else f"{failures} FAILED")
sys.exit(1 if failures else 0)
 
