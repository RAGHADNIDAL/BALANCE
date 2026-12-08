import base64
import sys
 
import voice_service as v
 
 
def check(name, condition):
    print(("PASS " if condition else "FAIL ") + name)
    if not condition:
        sys.exit(1)
 
 
raw = b"hello-audio"
b64 = base64.b64encode(raw).decode()
 
check("mime with codecs", v.clean_mime_type("audio/webm;codecs=opus") == "audio/webm")
check("mime upper case", v.clean_mime_type("AUDIO/WAV") == "audio/wav")
check("mime none -> mp4", v.clean_mime_type(None) == "audio/mp4")
check("mime unknown -> mp4", v.clean_mime_type("video/x") == "audio/mp4")
check("decode raw", v.decode_audio(b64) == raw)
check("decode data url", v.decode_audio("data:audio/mp4;base64," + b64) == raw)
 
try:
    v.decode_audio("")
    check("empty rejected", False)
except ValueError:
    check("empty rejected", True)
 
big = base64.b64encode(b"a" * (v.MAX_AUDIO_BYTES + 1)).decode()
try:
    v.decode_audio(big)
    check("too big rejected", False)
except ValueError:
    check("too big rejected", True)
 
print("ALL VOICE TESTS PASSED")
