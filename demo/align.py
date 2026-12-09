import json, sys, re
from faster_whisper import WhisperModel
take = sys.argv[1]
m = WhisperModel("base.en", device="cpu", compute_type="int8")
import subprocess, numpy as np
raw = subprocess.run(["ffmpeg","-v","error","-i",f"audio/{take}.mp3","-ac","1","-ar","16000","-f","f32le","-"],capture_output=True).stdout
audio = np.frombuffer(raw, np.float32)
segs, _ = m.transcribe(audio, word_timestamps=True, beam_size=5)
words = [(w.word.strip(), w.start, w.end) for s in segs for w in s.words]
json.dump(words, open(f"audio/{take}.words.json", "w"))
script = json.load(open("script.json"))
norm = lambda t: re.sub(r"[^a-z0-9]", "", t.lower())
# first two words of each scene -> find start
out = []; wi = 0
for k, sc in enumerate(script):
    first = [norm(x) for x in sc["text"].split()[:2]]
    best = None
    for j in range(wi, len(words) - 1):
        if norm(words[j][0]) == first[0] and norm(words[j+1][0]) == first[1]:
            best = j; break
    out.append((sc["id"], best, words[best][1] if best is not None else None))
    if best is not None: wi = best + 1
for o in out: print(o)
print("words:", len(words), "end", words[-1][2])
