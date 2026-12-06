"""Quick check: does the Gemini key work for text, and for the voice?
 
Run from the backend folder:   python check_tts.py
It prints which step fails and why. If the voice works it saves
test_voice.wav, double-click it to hear Gemini's voice.
"""
 
import os
import traceback
 
from dotenv import load_dotenv
 
load_dotenv(dotenv_path=".env")
 
key = os.getenv("GEMINI_API_KEY", "")
 
 
def show(error: Exception) -> None:
    text = repr(error)
    if key:
        text = text.replace(key, "<key>")
    print("   ERROR:", text[:1200])
 
 
print("1) Key found:", bool(key), "| starts with:", key[:3], "| length:", len(key))
 
try:
    import google.genai as g
    from importlib.metadata import version
 
    print("2) google-genai version:", version("google-genai"))
except Exception as e:
    show(e)
 
print("3) Text model test (the normal chat)...")
try:
    from google import genai
    from ai_service import MODEL_NAME
 
    client = genai.Client(api_key=key)
    r = client.models.generate_content(model=MODEL_NAME, contents="Say hi in one word")
    print("   OK:", (r.text or "").strip()[:40])
except Exception as e:
    show(e)
 
print("3b) Voice models your key can see:")
try:
    names = [m.name for m in client.models.list() if "tts" in (m.name or "").lower()]
    print("   ", names if names else "none found")
except Exception as e:
    show(e)
 
print("4) Voice model test (Gemini TTS, tries every model)...")
try:
    from tts_service import synthesize_speech, TTS_MODEL
 
    import tts_service
 
    wav = synthesize_speech("مرحبا، أنا مساعد بالانس. كيف أقدر أساعدك؟")
    with open("test_voice.wav", "wb") as f:
        f.write(wav)
    print("   OK: saved test_voice.wav,", len(wav), "bytes, model:", tts_service._preferred_model)
except Exception as e:
    show(e)
    traceback.print_exc(limit=2)
 
