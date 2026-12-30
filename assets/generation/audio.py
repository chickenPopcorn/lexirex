"""Split timed Sound masters. Always audit the encoded clips the learner will hear."""

import re
import subprocess
import wave
from itertools import pairwise
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfilt


def pcm(data):
    return np.frombuffer(data, dtype="<i2").astype(float) / 32768


def master(path, duration=None):
    with wave.open(str(path), "rb") as src:
        if src.getsampwidth() != 2 or src.getframerate() < 8000:
            raise ValueError(f"{path.name} needs PCM16 at 8 kHz or higher")
        rate = src.getframerate()
        raw = pcm(src.readframes(src.getnframes())).reshape(-1, src.getnchannels()).mean(axis=1)
    if duration is not None and abs(len(raw) / rate - duration) > 0.15:
        raise ValueError(f"{path.name} duration differs from the timed script")
    return rate, sosfilt(butter(4, 80, fs=rate, btype="highpass", output="sos"), raw)


def trim(raw, rate, start, end):
    """Trim within a non-overlapping window, retaining consonants and a short tail."""
    if not 0 <= start < end <= len(raw) / rate or end - start < 0.1:
        raise ValueError("Invalid or out-of-range clip window")
    a, b = round(start * rate), round(end * rate)
    chunk = raw[a:b]
    step = rate // 100
    frames = chunk[: len(chunk) // step * step].reshape(-1, step)
    energy = np.sqrt(np.mean(frames**2, axis=1))
    voiced = np.flatnonzero(energy > max(0.00085, energy.max() * 0.0045))
    if not voiced.size:
        raise ValueError("Silent clip")
    left, right = int(voiced[0]) * step, (int(voiced[-1]) + 1) * step
    flags = []
    if min(left, len(chunk) - right) < rate * 0.065:
        flags.append("speech near cut")
    if right - left < 0.16 * rate:
        flags.append("very short speech")
    a, b = a + max(0, left - round(0.1 * rate)), a + min(len(chunk), right + round(0.16 * rate))
    segment = raw[a:b].copy()
    segment *= 0.78 / max(0.01, np.abs(segment).max())
    fade = np.linspace(0, 1, round(0.007 * rate))
    segment[: len(fade)] *= fade
    segment[-len(fade) :] *= fade[::-1]
    return np.rint(segment * 32767).astype("<i2").tobytes(), a / rate, b / rate, flags


def encode(path, data, rate):
    ffmpeg = ["ffmpeg", "-v", "error", "-nostdin"]
    fmt = ["-f", "s16le", "-ar", str(rate), "-ac", "1"]
    subprocess.run(
        [*ffmpeg, *fmt, "-i", "-", "-c:a", "libmp3lame", "-q:a", "2", str(path)],
        input=data,
        check=True,
    )
    decoded = subprocess.check_output([*ffmpeg, "-i", str(path), *fmt, "-"])
    # MPEG-2 Layer III may leave 529 padding samples after decoding at 16 kHz.
    # Permit up to one MP3 frame of trailing padding, never a truncated clip.
    if not -2 <= len(decoded) - len(data) <= 2 * 1152 or np.abs(pcm(decoded)).max(initial=0) < 0.01:
        raise ValueError(f"Failed MP3 readback for {path.name}")
    return decoded


def recognizer(model_dir):
    from faster_whisper import WhisperModel

    model = WhisperModel(
        str(Path(model_dir).resolve()), device="cpu", compute_type="int8", local_files_only=True
    )

    def hear(path):
        data = subprocess.check_output(
            [
                "ffmpeg",
                "-v",
                "error",
                "-i",
                str(path),
                "-ar",
                "16000",
                "-ac",
                "1",
                "-f",
                "f32le",
                "-",
            ]
        )
        segments, _ = model.transcribe(
            np.frombuffer(data, dtype="<f4"),
            language="en",
            beam_size=4,
            condition_on_previous_text=False,
        )
        return " ".join(s.text.strip() for s in segments)

    return hear


def tokens(text):
    return re.findall(r"[a-z0-9]+", text.casefold())


def shared_pause(samples, rate, left, right):
    """Move a split through speech to a nearby sustained pause, if one exists."""
    midpoint = (left["end"] + right["start"]) / 2
    start = max(left["start"] + 0.15, midpoint - 0.85)
    end = min(right["end"] - 0.15, midpoint + 0.85)
    step = round(rate * 0.01)
    chunk = samples[round(start * rate):round(end * rate)]
    if len(chunk) < 15 * step:
        return None
    frames = chunk[:len(chunk) // step * step].reshape(-1, step)
    quiet = np.sqrt(np.mean(frames**2, axis=1)) < 0.00085
    center = round((midpoint - start) * rate / step)
    # Preserve ordinary timed cuts. Only intervene if there is sound on
    # both sides of the 100 ms gap between the default windows.
    if center < 8 or center + 8 > len(quiet):
        return None
    if quiet[center - 8:center - 4].all() or quiet[center + 4:center + 8].all():
        return None
    edges = np.flatnonzero(np.diff(np.r_[False, quiet, False]))
    # A brief stop inside a word can be nearer than the actual pause.
    gaps = [(b - a, (a + b) / 2) for a, b in edges.reshape(-1, 2) if b - a >= 18]
    if not gaps:
        return None
    _, mid = max(gaps, key=lambda gap: (gap[0], -abs(gap[1] - center)))
    return float(start + mid * step / rate)


def split(job, folder, out, overrides, hear=None):
    name, kind = job["name"], job["kind"]
    request = job["request"]
    wav = folder / (name + ".wav")
    source_rate, raw = master(wav, request["seconds"])
    clips = []
    lines = request["transcript"]
    pauses = {}
    for i, (left, right) in enumerate(pairwise(lines)):
        if any(f"{name}/{sid}" in overrides for sid in job["ids"][i:i + 2]):
            continue
        if abs(right["start"] - left["end"] - 1) < 0.001:
            pause = shared_pause(raw, source_rate, left, right)
            if pause is not None:
                pauses[i] = pause
    with wave.open(str(out / (name + "-review.wav")), "wb") as reel:
        reel.setparams((1, 2, source_rate, 0, "NONE", ""))
        for i, (sid, row) in enumerate(zip(job["ids"], lines, strict=True)):
            key = f"{name}/{sid}"
            rate, samples, source = source_rate, raw, wav
            start, end = max(0, row["start"] - 0.43), min(len(raw) / rate, row["end"] + 0.47)
            if i:
                start = max(start, (lines[i - 1]["end"] + row["start"]) / 2)
            elif row["start"] <= 0.5:
                # A short opening cue can start at sample zero. Let trim inspect
                # the whole lead-in and flag speech at the edge for listening.
                start = 0
            if i + 1 < len(lines):
                end = min(end, (row["end"] + lines[i + 1]["start"]) / 2)
            start = pauses.get(i - 1, start)
            end = pauses.get(i, end)
            if key in overrides:
                take = overrides[key]
                if not re.fullmatch(r"[A-Za-z0-9_-]+\.wav", take["wav"]):
                    raise ValueError(f"Expected a local WAV filename for {key}")
                source = folder / take["wav"]
                rate, samples = master(source)
                start, end = take["start"], take["end"]
                if rate != source_rate:
                    raise ValueError(f"Match the master sample rate for {key}")
            try:
                data, start, end, flags = trim(samples, rate, start, end)
            except ValueError as e:
                raise ValueError(f"{key}: {e}") from e
            path = out / f"{kind}-{sid}.mp3"
            decoded = encode(path, data, rate)
            offset = reel.getnframes() / rate
            reel.writeframes(decoded)
            reel.writeframes(bytes(round(rate * 0.25) * 2))
            spoken = hear(path) if hear else None
            if hear and tokens(spoken) != tokens(row["text"]):
                flags.append("transcript mismatch")
            clips.append(
                {
                    "id": sid,
                    "kind": kind,
                    "file": path.name,
                    "master": source.name,
                    "start": start,
                    "end": end,
                    "reel": name + "-review.wav",
                    "offset": offset,
                    "expected": row["text"],
                    "heard": spoken,
                    "flags": flags,
                }
            )
    return clips
