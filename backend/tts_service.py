"""Text to speech with Gemini (gemini-3.8-flash-tts).

The app sends the assistant's short reply text. We ask Gemini to read
it aloud, keep the WAV audio for a few minutes, and give the app a
short link to play it. The audio is kept in memory only.
"""

import base64
import io
import os
import re
import time
import uuid
import wave
from collections import OrderedDict

from google import genai

# Gemini TTS models, best first. Not every API key can use every model,
# so the server tries them in order and remembers the first that works.
# "interactions" = new 3.8 request style (through the library),
# "rest" = the official HTTP request, sent directly. The newer library
# versions change the classic request in a way the voice models reject,
# so the older models are called over plain HTTP.
TTS_MODELS = [
    ("gemini-3.8-flash-tts", "interactions"),
    ("gemini-3.8-flash-lite-tts", "interactions"),
    ("gemini-3.1-flash-tts-preview", "rest"),
    ("gemini-2.5-flash-preview-tts", "rest"),
]
REST_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
TTS_MODEL = TTS_MODELS[0][0]  # kept for older code and tests
TTS_VOICE = "Kore"
TTS_STYLE = "warm, calm and friendly, like a helpful nutrition coach"

# A spoken summary must stay short: less text = the voice is ready sooner
MAX_SPEECH_CHARS = 320

AUDIO_TTL_SECONDS = 10 * 60
MAX_STORED_AUDIO = 50


def clean_for_speech(text: str) -> str:
    """Remove emoji and markdown symbols and cut very long text."""
    text = re.sub(r"[\U0001F000-\U0001FAFF☀-➿️]", " ", text)
    text = re.sub(r"[*_`#>~|]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > MAX_SPEECH_CHARS:
        cut = text[:MAX_SPEECH_CHARS]
        # Stop at the last full sentence when there is one
        end = max(cut.rfind("."), cut.rfind("!"), cut.rfind("?"), cut.rfind("؟"))
        text = cut[: end + 1] if end > 120 else cut
    return text


def audio_bytes_from(data) -> bytes:
    """Gemini returns the audio as base64 text (or bytes)."""
    if isinstance(data, (bytes, bytearray)):
        # Either already raw WAV (starts with RIFF) or base64 bytes
        if bytes(data[:4]) == b"RIFF":
            return bytes(data)
        return base64.b64decode(bytes(data))
    return base64.b64decode(data)


def pcm_to_wav(pcm: bytes, sample_rate: int = 24000) -> bytes:
    """Older TTS models return raw PCM (16-bit, mono). Add a WAV header."""
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(sample_rate)
        wav.writeframes(pcm)
    return buffer.getvalue()


def _rate_from_mime(mime: str | None) -> int:
    match = re.search(r"rate=(\d+)", mime or "")
    return int(match.group(1)) if match else 24000


def _speak_interactions(client, model: str, text: str) -> bytes:
    # Same request shape as the official Gemini 3.8 TTS example.
    # The text is read word for word, so the style goes in metadata.
    interaction = client.interactions.create(
        model=model,
        input=[{
            "type": "user_input",
            "content": [{
                "type": "text",
                "text": text,
                "annotations": [{
                    "type": "speech_metadata",
                    "style": TTS_STYLE,
                }],
            }],
        }],
        response_format={"type": "audio"},
        generation_config={"speech_config": [{"voice": TTS_VOICE}]},
    )
    return audio_bytes_from(interaction.output_audio.data)


def _speak_rest(model: str, text: str, api_key: str, http_post=None) -> bytes:
    """Official REST request used by Gemini 2.5 and 3.1 TTS models."""
    if http_post is None:
        import httpx  # installed together with google-genai

        http_post = httpx.post

    response = http_post(
        REST_URL.format(model=model),
        headers={
            "x-goog-api-key": api_key,
            "Content-Type": "application/json",
        },
        json={
            "contents": [{
                "parts": [{
                    "text": (
                        "Read the following in a warm, calm and friendly "
                        f"voice, like a helpful nutrition coach: {text}"
                    )
                }]
            }],
            "generationConfig": {
                "responseModalities": ["AUDIO"],
                "speechConfig": {
                    "voiceConfig": {
                        "prebuiltVoiceConfig": {"voiceName": TTS_VOICE}
                    }
                },
            },
        },
        timeout=60,
    )

    if response.status_code != 200:
        raise RuntimeError(f"HTTP {response.status_code}: {response.text[:300]}")

    part = response.json()["candidates"][0]["content"]["parts"][0]["inlineData"]
    data = base64.b64decode(part["data"])
    if data[:4] == b"RIFF":
        return data
    return pcm_to_wav(data, _rate_from_mime(part.get("mimeType")))


# The model that worked last time, so we do not retry broken ones
_preferred_model: str | None = None


def synthesize_speech(text: str, client=None, models=None, http_post=None) -> bytes:
    """Return WAV bytes (24 kHz, mono) of the text read aloud."""
    global _preferred_model

    clean = clean_for_speech(text)
    if not clean:
        raise ValueError("Nothing to say")

    key = os.getenv("GEMINI_API_KEY")
    if client is None:
        if not key:
            raise RuntimeError("GEMINI_API_KEY is missing")
        client = genai.Client(api_key=key)

    models = list(models or TTS_MODELS)
    # Start with the model that worked before
    models.sort(key=lambda item: item[0] != _preferred_model)

    errors = []
    for name, style in models:
        try:
            if style == "interactions":
                audio = _speak_interactions(client, name, clean)
            else:
                audio = _speak_rest(name, clean, key or "", http_post)
            if _preferred_model != name:
                print("TTS model in use:", name)
            _preferred_model = name
            return audio
        except Exception as error:
            errors.append(f"{name}: {str(error)[:300]}")
            if name == _preferred_model:
                _preferred_model = None  # it stopped working

    raise RuntimeError("No TTS model worked. " + " | ".join(errors))


def parse_range(header: str | None, total: int):
    """Read an HTTP 'Range: bytes=a-b' header.

    iPhone players ask for audio in pieces and refuse to play from a
    server that cannot answer with 206 Partial Content.
    Returns (start, end) inclusive, or None when there is no range.
    Raises ValueError when the range cannot be served.
    """
    if not header or not header.startswith("bytes="):
        return None

    spec = header[len("bytes="):].split(",")[0].strip()
    first, _, last = spec.partition("-")

    try:
        if first == "":                      # "-500" = the last 500 bytes
            length = int(last)
            if length <= 0:
                raise ValueError("bad range")
            start, end = max(0, total - length), total - 1
        else:
            start = int(first)
            end = int(last) if last else total - 1
    except ValueError:
        raise ValueError("bad range")

    end = min(end, total - 1)
    if start < 0 or start >= total or end < start:
        raise ValueError("range not satisfiable")
    return start, end


class AudioStore:
    """Keeps recent audio in memory; old items expire."""

    def __init__(self, ttl=AUDIO_TTL_SECONDS, max_items=MAX_STORED_AUDIO):
        self.ttl = ttl
        self.max_items = max_items
        self._items: "OrderedDict[str, tuple[float, bytes]]" = OrderedDict()

    def _purge(self, now: float) -> None:
        for key in [k for k, (t, _) in self._items.items() if now - t > self.ttl]:
            del self._items[key]
        while len(self._items) > self.max_items:
            self._items.popitem(last=False)

    def put(self, audio: bytes, now: float | None = None) -> str:
        now = time.time() if now is None else now
        self._purge(now)
        key = uuid.uuid4().hex
        self._items[key] = (now, audio)
        self._purge(now)
        return key

    def get(self, key: str, now: float | None = None) -> bytes | None:
        now = time.time() if now is None else now
        self._purge(now)
        item = self._items.get(key)
        return item[1] if item else None


audio_store = AudioStore()