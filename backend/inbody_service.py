"""Read an InBody result sheet from a photo, using Gemini vision.
 
Only reading happens here. Gemini copies the numbers that are printed
on the sheet; every later calculation (strongest/weakest part,
calories, colours) is done in plain code, never by the AI.
"""
 
import base64
import os
 
from google import genai
from google.genai import types
from pydantic import BaseModel, Field
 
from ai_service import MODEL_NAME
 
MAX_IMAGE_BYTES = 8 * 1024 * 1024
 
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/heic"}
 
# Plausible ranges. A number outside its range is a reading mistake,
# so it is dropped and the user is asked to type it.
LIMITS = {
    "weight_kg": (20, 300),
    "muscle_kg": (5, 120),
    "fat_percent": (2, 70),
    "right_arm": (30, 250),
    "left_arm": (30, 250),
    "trunk": (30, 250),
    "right_leg": (30, 250),
    "left_leg": (30, 250),
}
 
FIELDS = list(LIMITS.keys())
 
 
class InBodyReading(BaseModel):
    is_inbody_report: bool = Field(
        description="True only if the image is an InBody body-composition result sheet."
    )
    weight_kg: float | None = Field(default=None, description="Body weight in kg.")
    muscle_kg: float | None = Field(
        default=None, description="Skeletal muscle mass (SMM) in kg."
    )
    fat_percent: float | None = Field(
        default=None, description="Percent body fat (PBF), in %."
    )
    right_arm: float | None = Field(
        default=None, description="Segmental lean analysis, right arm, % of normal."
    )
    left_arm: float | None = Field(
        default=None, description="Segmental lean analysis, left arm, % of normal."
    )
    trunk: float | None = Field(
        default=None, description="Segmental lean analysis, trunk, % of normal."
    )
    right_leg: float | None = Field(
        default=None, description="Segmental lean analysis, right leg, % of normal."
    )
    left_leg: float | None = Field(
        default=None, description="Segmental lean analysis, left leg, % of normal."
    )
 
 
READ_PROMPT = (
    "You read InBody body-composition result sheets. "
    "First decide whether this image is an InBody result sheet and set "
    "is_inbody_report. If it is not, leave every other field empty. "
    "If it is, copy ONLY numbers that are clearly printed on the sheet: "
    "weight (kg), skeletal muscle mass (kg), percent body fat (%), and "
    "the five segmental lean values (right arm, left arm, trunk, right "
    "leg, left leg) as a percentage of normal. "
    "If a number is missing, blurry or you are not sure, leave it empty. "
    "Never estimate, calculate or invent a number. The sheet may be in "
    "English or Arabic."
)
 
 
def clean_image_type(mime_type: str | None) -> str:
    base = (mime_type or "").split(";")[0].strip().lower()
    if base == "image/jpg":
        base = "image/jpeg"
    return base if base in ALLOWED_IMAGE_TYPES else "image/jpeg"
 
 
def decode_image(image_base64: str) -> bytes:
    if "," in image_base64[:80]:
        image_base64 = image_base64.split(",", 1)[1]
    data = base64.b64decode(image_base64, validate=False)
    if not data:
        raise ValueError("The image is empty")
    if len(data) > MAX_IMAGE_BYTES:
        raise ValueError("The image is too large")
    return data
 
 
def sanitize_reading(reading: InBodyReading) -> dict:
    """Keep only plausible numbers. Returns the values for the form and
    the list of fields the user still needs to fill in."""
    values: dict[str, float | None] = {}
 
    for name in FIELDS:
        value = getattr(reading, name)
        low, high = LIMITS[name]
        if value is not None and low <= value <= high:
            values[name] = round(float(value), 1)
        else:
            values[name] = None
 
    return {
        "is_inbody_report": reading.is_inbody_report,
        "values": values,
        "missing": [name for name in FIELDS if values[name] is None],
    }
 
 
def read_inbody_image(image: bytes, mime_type: str | None) -> dict:
    key = os.getenv("GEMINI_API_KEY")
 
    if not key:
        raise RuntimeError("GEMINI_API_KEY is missing")
 
    client = genai.Client(api_key=key)
 
    response = client.models.generate_content(
        model=MODEL_NAME,
        contents=[
            READ_PROMPT,
            types.Part.from_bytes(
                data=image, mime_type=clean_image_type(mime_type)
            ),
        ],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=InBodyReading,
            temperature=0,
        ),
    )
 
    if response.parsed is None:
        raise ValueError("Gemini did not return a valid reading")
 
    return sanitize_reading(InBodyReading.model_validate(response.parsed))
 
