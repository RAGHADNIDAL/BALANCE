"""Speech to text for the voice button, using Gemini.
The app records a short clip, sends it here, and gets plain text back.
That text then goes through the normal chat flow (intent routing,
database search, A2UI cards), exactly like a typed message.
"""
 
import base64
import os
 
from google import genai
from google.genai import types
 
from ai_service import MODEL_NAME
 
# About 8 MB of audio is far more than a spoken request needs
MAX_AUDIO_BYTES = 8 * 1024 * 1024
 
ALLOWED_MIME_TYPES = {
    "audio/mp4",
    "audio/m4a",
    "audio/x-m4a",
    "audio/aac",
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/x-wav",
    "audio/webm",
    "audio/ogg",
    "audio/flac",
}
 
TRANSCRIBE_PROMPT = (
    "Transcribe this audio exactly as spoken. "
    "The speaker is a customer of a healthy food store in Jordan. "
    "They may speak Arabic (Jordanian dialect), English, or a mix. "
    "Write Arabic in Arabic script and English in English. "
    "Reply with the transcript only: no quotes, no labels, no "
    "explanations. If there is no clear speech, reply with an "
    "empty string."
)
 
 
def clean_mime_type(mime_type: str | None) -> str:
    """'audio/webm;codecs=opus' -> 'audio/webm'. Unknown -> audio/mp4."""
    base = (mime_type or "").split(";")[0].strip().lower()
    return base if base in ALLOWED_MIME_TYPES else "audio/mp4"
 
 
def decode_audio(audio_base64: str) -> bytes:
    # Accept both raw base64 and a data URL
    if "," in audio_base64[:80]:
        audio_base64 = audio_base64.split(",", 1)[1]
    data = base64.b64decode(audio_base64, validate=False)
    if not data:
        raise ValueError("The audio is empty")
    if len(data) > MAX_AUDIO_BYTES:
        raise ValueError("The audio is too long")
    return data
 
 
def transcribe_audio(audio: bytes, mime_type: str | None) -> str:
    key = os.getenv("GEMINI_API_KEY")
 
    if not key:
        raise RuntimeError("GEMINI_API_KEY is missing")
 
    client = genai.Client(api_key=key)
    mime = clean_mime_type(mime_type)
 
    response = client.models.generate_content(
        model=MODEL_NAME,
        contents=[
            TRANSCRIBE_PROMPT,
            types.Part.from_bytes(data=audio, mime_type=mime),
        ],
    )
 
    return (response.text or "").strip().strip('"').strip()
 
