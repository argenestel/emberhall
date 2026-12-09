"""Builds out/emberhall-demo.mp4 from recorded scene frames and the narration track."""
import json
import os
import subprocess
import sys

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
AUDIO = sys.argv[1] if len(sys.argv) > 1 else "audio/v2a.mp3"
timing = json.load(open(os.path.join(OUT, "timing.json")))
OFFSET = {"01-hero": 0.8}  # skip the first moments of page load
FPS = 30


def scene_clip(sid, dur):
    d = json.load(open(os.path.join(OUT, "scenes", sid, "frames.json")))
    frames, end = d["frames"], d["end"]
    off = OFFSET.get(sid, 0.0)
    segs = [(off, off + dur)]
    if sid == "05-live" and d.get("fillAt"):
        # jump cut over the wait for the block: keep the command and broadcast, then resume just before the fill lands
        first = 4.2
        resume = max(first, d["fillAt"] - 1.0)
        segs = [(0, first), (resume, resume + dur - first)]
    lst = []
    for lo, hi in segs:
        for i, f in enumerate(frames):
            t0 = f["t"]
            t1 = frames[i + 1]["t"] if i + 1 < len(frames) else end
            a, b = max(t0, lo), min(t1, hi)
            if b <= a:
                continue
            lst.append((f["file"], b - a))
    covered = sum(x[1] for x in lst)
    if covered < dur:  # hold the last frame
        lst[-1] = (lst[-1][0], lst[-1][1] + dur - covered)
    path = os.path.join(OUT, "scenes", sid, "list.txt")
    with open(path, "w") as fh:
        for name, dd in lst:
            fh.write(f"file '{name}'\nduration {dd:.4f}\n")
        fh.write(f"file '{lst[-1][0]}'\n")
    clip = os.path.join(OUT, f"{sid}.mp4")
    subprocess.run([
        "ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", path,
        "-vf", f"scale=1920:1080:flags=lanczos,fps={FPS},format=yuv420p",
        "-t", f"{dur:.3f}", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-r", str(FPS), clip,
    ], check=True)
    return clip


clips = [scene_clip(sid, dur) for sid, dur in timing.items()]
total = sum(timing.values())
with open(os.path.join(OUT, "clips.txt"), "w") as fh:
    for c in clips:
        fh.write(f"file '{c}'\n")
final = os.path.join(OUT, "emberhall-demo.mp4")
subprocess.run([
    "ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", os.path.join(OUT, "clips.txt"), "-i", AUDIO,
    "-filter_complex",
    f"[0:v]fade=t=in:st=0:d=0.5,fade=t=out:st={total - 0.8:.2f}:d=0.8[v];"
    f"[1:a]apad,atrim=0:{total:.2f},afade=t=out:st={total - 1.0:.2f}:d=1.0,loudnorm=I=-16:TP=-1.5:LRA=11[a]",
    "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", final,
], check=True)
print(final, round(total, 2), "s")
