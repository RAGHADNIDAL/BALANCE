import base64
import io
import sys
import wave
from types import SimpleNamespace

import tts_service as t

failures = 0


def check(name, condition):
    global failures
    print(("[OK]   " if condition else "[FAIL] ") + name)
    if not condition:
        failures += 1


# --- text cleaning ---
check("emoji and markdown removed",
      t.clean_for_speech("Hello 👋 **world** #1") == "Hello world 1")
check("empty after cleaning", t.clean_for_speech("👋👋") == "")
cut = t.clean_for_speech("جملة طويلة. " * 100)
check("long text is cut", len(cut) <= t.MAX_SPEECH_CHARS)
check("cut ends at a full sentence", cut.endswith("."))

# --- audio decoding ---
wav = b"RIFF....WAVEfake"
check("base64 text decoded", t.audio_bytes_from(base64.b64encode(wav).decode()) == wav)
check("base64 bytes decoded", t.audio_bytes_from(base64.b64encode(wav)) == wav)
check("raw wav bytes kept", t.audio_bytes_from(wav) == wav)

# --- PCM -> WAV ---
pcm = b"\x00\x01" * 2400
w = t.pcm_to_wav(pcm, 24000)
with wave.open(io.BytesIO(w)) as f:
    check("wav header: 24 kHz mono 16-bit",
          (f.getframerate(), f.getnchannels(), f.getsampwidth()) == (24000, 1, 2))
    check("wav keeps all frames", f.getnframes() == 2400)
check("rate read from mime", t._rate_from_mime("audio/L16;codec=pcm;rate=16000") == 16000)
check("default rate", t._rate_from_mime(None) == 24000)


# --- fake Gemini: the 3.8 models do NOT exist for this key (404) ---
class FakeClient:
    def __init__(self, working):
        self.working = working
        self.tried = []
        self.interactions = SimpleNamespace(create=self._interact)

    def _interact(self, **kw):
        self.tried.append(kw["model"])
        if kw["model"] not in self.working:
            raise RuntimeError("404 Model not found")
        return SimpleNamespace(
            output_audio=SimpleNamespace(data=base64.b64encode(wav).decode()))


class FakePost:
    """Stands in for the HTTP call used by the older voice models."""

    def __init__(self, working):
        self.working = working
        self.calls = []

    def __call__(self, url, headers=None, json=None, timeout=None):
        self.calls.append((url, headers, json))
        model = url.split("/models/")[1].split(":")[0]
        if model not in self.working:
            return SimpleNamespace(status_code=404, text="not found", json=lambda: {})
        body = {"candidates": [{"content": {"parts": [{"inlineData": {
            "mimeType": "audio/L16;codec=pcm;rate=24000",
            "data": base64.b64encode(pcm).decode()}}]}}]}
        return SimpleNamespace(status_code=200, text="ok", json=lambda: body)


# Only the 2.5 model works (like a key without 3.x access)
c1, p1 = FakeClient(set()), FakePost({"gemini-2.5-flash-preview-tts"})
audio = t.synthesize_speech("مرحبا 👋 كيف حالك", client=c1, http_post=p1)
check("3.8 models tried first through the library",
      c1.tried == ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"])
check("then the older models over HTTP in order",
      [c[0].split("/models/")[1].split(":")[0] for c in p1.calls]
      == ["gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts"])
check("PCM from the old model became a WAV", audio[:4] == b"RIFF")

url, headers, body = p1.calls[-1]
check("API key sent in the header", "x-goog-api-key" in headers)
check("asks for AUDIO output", body["generationConfig"]["responseModalities"] == ["AUDIO"])
check("voice is configured",
      body["generationConfig"]["speechConfig"]["voiceConfig"]["prebuiltVoiceConfig"]["voiceName"] == "Kore")
check("emoji not sent", "👋" not in body["contents"][0]["parts"][0]["text"])

# Second call: goes straight to the model that worked
c1.tried.clear()
p1.calls.clear()
t.synthesize_speech("مرحبا", client=c1, http_post=p1)
check("remembers the working model", c1.tried == [] and len(p1.calls) == 1)

# 3.8 works -> used first, no HTTP
t._preferred_model = None
c2, p2 = FakeClient({"gemini-3.8-flash-tts"}), FakePost(set())
check("3.8 used when available",
      t.synthesize_speech("hi", client=c2, http_post=p2) == wav and p2.calls == [])

# Nothing works -> clear error listing every model
t._preferred_model = None
c3, p3 = FakeClient(set()), FakePost(set())
try:
    t.synthesize_speech("hi", client=c3, http_post=p3)
    check("all fail raises", False)
except RuntimeError as e:
    check("all fail raises with every model listed",
          all(m in str(e) for m, _ in t.TTS_MODELS))

try:
    t.synthesize_speech("👋", client=c3, http_post=p3)
    check("empty text rejected", False)
except ValueError:
    check("empty text rejected", True)

# --- Range requests (needed by the iPhone audio player) ---
check("no header -> no range", t.parse_range(None, 100) is None)
check("bytes=0-1", t.parse_range("bytes=0-1", 100) == (0, 1))
check("bytes=10- (to the end)", t.parse_range("bytes=10-", 100) == (10, 99))
check("end is clamped", t.parse_range("bytes=90-500", 100) == (90, 99))
check("suffix bytes=-20", t.parse_range("bytes=-20", 100) == (80, 99))
check("suffix longer than file", t.parse_range("bytes=-500", 100) == (0, 99))
for bad in ["bytes=100-", "bytes=50-10", "bytes=abc-", "bytes=-0"]:
    try:
        t.parse_range(bad, 100)
        check("rejects " + bad, False)
    except ValueError:
        check("rejects " + bad, True)

# --- store ---
store = t.AudioStore(ttl=100, max_items=2)
a = store.put(b"a", now=0)
check("stored audio is found", store.get(a, now=50) == b"a")
check("expired audio is gone", store.get(a, now=200) is None)
k1, k2, k3 = store.put(b"1", now=0), store.put(b"2", now=0), store.put(b"3", now=0)
check("oldest removed when full", store.get(k1, now=1) is None and store.get(k3, now=1) == b"3")
check("unknown id", store.get("nope") is None)
print("\nRESULT:", "ALL TESTS PASSED" if failures == 0 else f"{failures} FAILED")
sys.exit(1 if failures else 0)