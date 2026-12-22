#!/usr/bin/env python3
"""Aakhiri Train — 3D Hindi Horror Reel Generator (75-120s, 1080x1920 MP4).

Pipeline:
1. Synthesizes Hindi voices via edge-tts with dark horror pacing:
   - narrator: hi-IN-MadhurNeural (-8%, -5Hz)
   - protagonist: hi-IN-MadhurNeural (+1%, +1Hz)
   - maa (girl): hi-IN-SwaraNeural (-14%, -8Hz, subtle ghost echo)
   - watchman (announcer): tests multilingual male voice first, falls back to Madhur
   - whisper: protagonist's voice (-22%, -14Hz, chilling dual-tap echo)
2. Trims leading/trailing silence from each TTS clip
3. Generates dark horror train ambience and full SFX bank (whooshes, breath, scream)
4. Ducks ambience and SFX under speech via sidechaincompress
5. Normalizes final audio with loudnorm (-14 LUFS)
6. Burns Hinglish ASS subtitles onto headless Three.js 3D frames via ffmpeg
7. Verifies video stream, duration (min_duration_sec-max_duration_sec), and audible AAC audio
"""

from __future__ import annotations

import asyncio
import json
import math
import random
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import wave
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
STORY_PATH = ROOT / "chaabi_story.json"
RENDER_SCRIPT = ROOT / "scripts" / "render_chaabi_3d.mjs"
OUTPUT_DIR = ROOT / "output"
CUSTOM_SFX_DIR = ROOT / "sfx"
BUNDLED_SFX_DIR = ROOT / "public" / "sfx"
OUT_MP4 = OUTPUT_DIR / "aakhiri_train_3d.mp4"

W, H = 1080, 1920
FPS = 24
SR = 44100

VOICE_CONFIG: dict[str, tuple[str, str, str]] = {
    "narrator": ("hi-IN-MadhurNeural", "-8%", "-5Hz"),
    "protagonist": ("hi-IN-MadhurNeural", "+1%", "+1Hz"),
    "maa": ("hi-IN-SwaraNeural", "-14%", "-8Hz"),
    "watchman": ("en-US-AndrewMultilingualNeural", "-2%", "-2Hz"),
    "whisper": ("hi-IN-MadhurNeural", "-22%", "-14Hz"),
}

WATCHMAN_CANDIDATES: list[tuple[str, str, str]] = [
    ("en-US-AndrewMultilingualNeural", "-2%", "-2Hz"),
    ("en-US-BrianMultilingualNeural", "-2%", "-2Hz"),
    ("hi-IN-MadhurNeural", "-3%", "-2Hz"),
]

SPEAKER_FALLBACKS: dict[str, list[tuple[str, str, str]]] = {
    "narrator": [
        ("hi-IN-MadhurNeural", "-8%", "-5Hz"),
        ("en-US-AndrewMultilingualNeural", "-6%", "-4Hz"),
        ("en-US-BrianMultilingualNeural", "-6%", "-4Hz"),
    ],
    "protagonist": [
        ("hi-IN-MadhurNeural", "+1%", "+1Hz"),
        ("en-US-AndrewMultilingualNeural", "+1%", "+1Hz"),
        ("en-US-BrianMultilingualNeural", "+1%", "+1Hz"),
    ],
    "maa": [
        ("hi-IN-SwaraNeural", "-14%", "-8Hz"),
        ("en-US-AvaMultilingualNeural", "-10%", "-6Hz"),
        ("en-US-EmmaMultilingualNeural", "-10%", "-6Hz"),
    ],
    "watchman": WATCHMAN_CANDIDATES,
    "whisper": [
        ("hi-IN-MadhurNeural", "-22%", "-14Hz"),
        ("en-US-AndrewMultilingualNeural", "-18%", "-10Hz"),
        ("en-US-BrianMultilingualNeural", "-18%", "-10Hz"),
    ],
}

SPEAKER_TAGS = {
    "narrator": "",
    "protagonist": "MAIN",
    "watchman": "ANNOUNCER",
    "maa": "LADKI",
    "whisper": "",
}

# ASS BGR hex colors
SPEAKER_COLORS_ASS = {
    "narrator": "&H00F8F4F2",     # moonlight white
    "protagonist": "&H00B8D4FF",  # warm peach
    "watchman": "&H0082E0FF",     # amber
    "maa": "&H00DCC8F8",          # soft rose
    "whisper": "&H00726BFF",      # chilling crimson-red
}

SPEAKER_TAG_COLORS = {
    "protagonist": "&H003C92FB",
    "watchman": "&H0024BFFB",
    "maa": "&H00B672F4",
}


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def load_story() -> dict[str, Any]:
    if not STORY_PATH.is_file():
        raise FileNotFoundError(f"Story file not found: {STORY_PATH}")
    with STORY_PATH.open("r", encoding="utf-8") as f:
        story = json.load(f)
    lines = story.get("lines")
    if not isinstance(lines, list) or not lines:
        raise ValueError("chaabi_story.json must contain a non-empty 'lines' array.")
    for line in lines:
        if line.get("speaker") not in VOICE_CONFIG:
            raise ValueError(f"Invalid speaker: {line.get('speaker')!r}")
        if not str(line.get("tts", "")).strip():
            raise ValueError(f"Empty tts text in line {line.get('id')}")
        if not str(line.get("caption", "")).strip():
            raise ValueError(f"Empty caption text in line {line.get('id')}")
    return story


def require_binary(name: str) -> str:
    found = shutil.which(name)
    if not found:
        raise RuntimeError(f"Required binary not found: {name}")
    return found


def run_cmd(cmd: list[str], desc: str, cwd: Path | None = None) -> subprocess.CompletedProcess[str]:
    proc = subprocess.run(cmd, capture_output=True, text=True, cwd=str(cwd) if cwd else None)
    if proc.returncode != 0:
        raise RuntimeError(f"{desc} failed (exit {proc.returncode}):\n{proc.stderr.strip()}")
    return proc


def probe_duration(path: Path) -> float:
    out = run_cmd(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        f"ffprobe duration for {path.name}",
    )
    dur = float(out.stdout.strip())
    if dur <= 0.05:
        raise RuntimeError(f"Invalid duration ({dur}s) for {path}")
    return dur


# ---------------------------------------------------------------------------
# Hindi TTS synthesis (edge-tts) with multilingual watchman fallback
# ---------------------------------------------------------------------------


async def try_tts_voice(
    text: str, voice: str, rate: str, pitch: str, out_mp3: Path, max_attempts: int = 6
) -> None:
    import edge_tts

    delays = [2.5, 5.0, 8.5, 13.0, 18.0]
    last_err: Exception | None = None
    for attempt in range(1, max_attempts + 1):
        try:
            comm = edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch=pitch)
            await comm.save(str(out_mp3))
            if out_mp3.is_file() and out_mp3.stat().st_size > 250:
                return
            raise RuntimeError(f"edge-tts produced empty output for voice={voice}")
        except Exception as exc:
            last_err = exc
            if attempt < max_attempts:
                wait = delays[min(attempt - 1, len(delays) - 1)] + random.uniform(0.2, 1.2)
                print(f"    [retry {attempt}/{max_attempts - 1}] {voice} failed ({exc}); waiting {wait:.1f}s...")
                await asyncio.sleep(wait)
    raise RuntimeError(f"edge-tts failed for voice={voice}: {last_err}")


async def synthesize_tts(text: str, speaker: str, out_mp3: Path) -> str:
    candidates = SPEAKER_FALLBACKS.get(speaker, [VOICE_CONFIG[speaker]])
    last_err: Exception | None = None
    for ci, (voice, rate, pitch) in enumerate(candidates):
        attempts = 6 if ci == 0 else 3
        try:
            await try_tts_voice(text, voice, rate, pitch, out_mp3, max_attempts=attempts)
            return voice
        except Exception as exc:
            last_err = exc
            if ci < len(candidates) - 1:
                print(f"    [voice fallback] {voice} failed ({exc}), trying next candidate...")
    raise RuntimeError(f"All voice candidates failed for speaker={speaker}: {last_err}")


def mp3_to_trimmed_wav(mp3_path: Path, wav_path: Path, whisper: bool = False, ghost: bool = False) -> None:
    """Convert MP3 to mono WAV, trim leading/trailing silence, and apply echo for whisper/ghost lines."""
    filters = [
        "silenceremove=start_periods=1:start_silence=0.05:start_threshold=-42dB",
        "areverse",
        "silenceremove=start_periods=1:start_silence=0.08:start_threshold=-42dB",
        "areverse",
    ]
    if whisper:
        # Chilling dual-tap echo for the final whisper twist
        filters.append("aecho=0.8:0.88:60|140:0.35|0.22")
    elif ghost:
        # Subtle ghostly echo for the mysterious girl's voice
        filters.append("aecho=0.8:0.85:90|180:0.28|0.16")
    run_cmd(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(mp3_path),
            "-af",
            ",".join(filters),
            "-ac",
            "1",
            "-ar",
            str(SR),
            "-c:a",
            "pcm_s16le",
            str(wav_path),
        ],
        f"Convert and trim {mp3_path.name}",
    )


# ---------------------------------------------------------------------------
# Procedural Horror Train Ambience & SFX Synthesis
# ---------------------------------------------------------------------------


def write_wav_mono(path: Path, samples: list[float]) -> None:
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        clamped = (max(-0.98, min(0.98, s)) for s in samples)
        wf.writeframes(struct.pack(f"<{len(samples)}h", *(int(s * 32767) for s in clamped)))


def gen_ambience(path: Path, duration: float) -> None:
    rng = random.Random(42)
    total = int(duration * SR)
    out = [0.0] * total
    lp1 = lp2 = 0.0
    two_pi = 2.0 * math.pi
    for i in range(total):
        t = i / SR
        progress = t / max(1.0, duration)
        tension = 0.52 + 0.48 * (progress ** 1.4)
        swell = 0.62 + 0.26 * math.sin(two_pi * 0.095 * t)
        drone = (
            0.46 * math.sin(two_pi * 46.0 * t)
            + 0.26 * math.sin(two_pi * 69.3 * t + 0.4)
            + 0.16 * math.sin(two_pi * 92.5 * t)
        )
        white = rng.uniform(-1.0, 1.0)
        lp1 = lp1 * 0.96 + white * 0.04
        lp2 = lp2 * 0.935 + lp1 * 0.065
        wind = lp2 * (2.5 + 0.9 * math.sin(two_pi * 0.16 * t))
        eerie = 0.04 * progress * math.sin(two_pi * (293.66 + 3.0 * math.sin(two_pi * 0.25 * t)) * t)
        fade = min(1.0, t / 1.0) * min(1.0, (duration - t) / 1.4)
        out[i] = (drone * 0.35 + wind * 0.38 + eerie) * swell * tension * fade * 0.56
    write_wav_mono(path, out)


def gen_whoosh(path: Path) -> None:
    dur = 0.95
    total = int(dur * SR)
    out = [0.0] * total
    rng = random.Random(41)
    lp = 0.0
    for i in range(total):
        t = i / SR
        p = t / dur
        env = math.sin(p * math.pi) ** 1.4
        cutoff = 0.03 + 0.22 * math.sin(p * math.pi)
        lp = lp * (1.0 - cutoff) + rng.uniform(-1.0, 1.0) * cutoff
        sub = math.sin(2.0 * math.pi * (90.0 + 110.0 * (1.0 - p)) * t) * 0.16
        out[i] = (lp * 2.4 + sub) * env * 0.72
    write_wav_mono(path, out)


def gen_clock_tick(path: Path) -> None:
    dur = 2.4
    total = int(dur * SR)
    out = [0.0] * total
    rng = random.Random(11)
    for k_idx, start in enumerate([0.1, 1.05, 2.0]):
        s0 = int(start * SR)
        f = 1850.0 if k_idx % 2 == 0 else 1520.0
        for k in range(int(0.05 * SR)):
            idx = s0 + k
            if idx >= total:
                break
            t = k / SR
            out[idx] += (math.sin(2.0 * math.pi * f * t) + 0.5 * rng.uniform(-1.0, 1.0)) * math.exp(-t * 140.0) * 0.4
    write_wav_mono(path, out)


def gen_light_flicker(path: Path) -> None:
    dur = 1.4
    total = int(dur * SR)
    out = [0.0] * total
    rng = random.Random(71)
    for i in range(total):
        t = i / SR
        zap = (
            rng.uniform(-1.0, 1.0) * 0.55 + math.sin(2.0 * math.pi * 120.0 * t) * 0.4
            if (t < 0.12 or 0.22 < t < 0.31 or 0.44 < t < 0.5)
            else 0.0
        )
        drop = (
            math.sin(2.0 * math.pi * (140.0 * math.exp(-(t - 0.5) * 4.5) + 32.0) * t)
            * math.exp(-(t - 0.5) * 3.5)
            * 0.55
            if t > 0.5
            else 0.0
        )
        out[i] = zap * 0.45 + drop
    write_wav_mono(path, out)


def gen_paper_rustle(path: Path) -> None:
    dur = 1.0
    total = int(dur * SR)
    out = [0.0] * total
    rng = random.Random(84)
    prev = 0.0
    for i in range(total):
        t = i / SR
        raw = rng.uniform(-1.0, 1.0)
        hp = raw - prev
        prev = raw * 0.72 + prev * 0.28
        wave_mod = 0.35 + 0.65 * (math.sin(t * 28.0) ** 2)
        env = math.sin((t / dur) * math.pi)
        out[i] = hp * wave_mod * env * 0.36
    write_wav_mono(path, out)


def gen_brake_screech(path: Path) -> None:
    dur = 1.9
    total = int(dur * SR)
    out = [0.0] * total
    rng = random.Random(53)
    for i in range(total):
        t = i / SR
        p = t / dur
        env = min(1.0, t / 0.08) * max(0.0, 1.0 - p * 0.9)
        squeal = (
            math.sin(2.0 * math.pi * (1620.0 - 420.0 * p + math.sin(t * 42.0) * 28.0) * t) * 0.22
            + math.sin(2.0 * math.pi * (2410.0 - 650.0 * p) * t) * 0.12
        )
        hiss = rng.uniform(-1.0, 1.0) * 0.14 * (1.0 - p * 0.6)
        thump = (
            math.sin(2.0 * math.pi * (68.0 * math.exp(-t * 8.0) + 28.0) * t) * math.exp(-t * 9.0) * 0.65
            if t < 0.35
            else 0.0
        )
        out[i] = (squeal + hiss) * env + thump
    write_wav_mono(path, out)


def gen_phone_static(path: Path) -> None:
    rng = random.Random(23)
    dur = 1.1
    total = int(dur * SR)
    out = [0.0] * total
    prev = 0.0
    for i in range(total):
        t = i / SR
        raw = rng.uniform(-1.0, 1.0)
        hp = raw - prev
        prev = raw * 0.62 + prev * 0.38
        env = min(1.0, t / 0.04) * min(1.0, (dur - t) / 0.12)
        chime = math.sin(2.0 * math.pi * 880.0 * t) * math.exp(-t * 14.0) * 0.28 if t < 0.25 else 0.0
        out[i] = hp * env * 0.24 + chime
    write_wav_mono(path, out)


def gen_door_slide(path: Path) -> None:
    dur = 1.6
    total = int(dur * SR)
    out = [0.0] * total
    rng = random.Random(107)
    lp = 0.0
    for i in range(total):
        t = i / SR
        p = t / dur
        env = math.sin(p * math.pi) ** 0.85
        lp = lp * 0.88 + rng.uniform(-1.0, 1.0) * 0.12
        scrape = math.sin(2.0 * math.pi * (180.0 + math.sin(t * 16.0) * 20.0) * t) * 0.18
        out[i] = (lp * 1.4 + scrape) * env * 0.5
    write_wav_mono(path, out)


def gen_footsteps(path: Path) -> None:
    rng = random.Random(37)
    dur = 2.4
    total = int(dur * SR)
    out = [0.0] * total
    for start, amp in [(0.08, 0.52), (0.62, 0.66), (1.16, 0.78), (1.72, 0.90)]:
        s0 = int(start * SR)
        prev = 0.0
        for k in range(int(0.18 * SR)):
            idx = s0 + k
            if idx >= total:
                break
            t = k / SR
            thud = math.sin(2.0 * math.pi * (82.0 * math.exp(-t * 16.0) + 38.0) * t) * math.exp(-t * 32.0)
            prev = prev * 0.5 + rng.uniform(-1.0, 1.0) * 0.5
            scuff = prev * math.exp(-t * 95.0) * 0.52
            out[idx] += amp * (thud * 0.72 + scuff) * 0.65
    write_wav_mono(path, out)


def gen_bulb_buzz(path: Path) -> None:
    rng = random.Random(63)
    dur = 2.1
    total = int(dur * SR)
    out = [0.0] * total
    for i in range(total):
        t = i / SR
        flick = 0.25 if (0.55 < t < 0.72 or 1.32 < t < 1.48) else 1.0
        hum = 0.4 * math.sin(2.0 * math.pi * 100.0 * t) + 0.22 * math.sin(2.0 * math.pi * 200.0 * t)
        zap = rng.uniform(-1.0, 1.0) * (0.45 if flick < 0.5 else 0.05)
        env = min(1.0, t / 0.1) * min(1.0, (dur - t) / 0.25)
        out[i] = (hum + zap) * flick * env * 0.28
    write_wav_mono(path, out)


def _biquad_bandpass(samples: list[float], freq: float, q: float) -> list[float]:
    """Simple zero-dependency biquad bandpass filter for formant vocal/breath shaping."""
    w0 = 2.0 * math.pi * freq / SR
    alpha = math.sin(w0) / (2.0 * max(0.2, q))
    b0 = alpha
    b2 = -alpha
    a0 = 1.0 + alpha
    a1 = -2.0 * math.cos(w0)
    a2 = 1.0 - alpha
    b0 /= a0
    b2 /= a0
    a1 /= a0
    a2 /= a0
    x1 = x2 = y1 = y2 = 0.0
    out = [0.0] * len(samples)
    for i, x0 in enumerate(samples):
        y0 = b0 * x0 + b2 * x2 - a1 * y1 - a2 * y2
        x2 = x1
        x1 = x0
        y2 = y1
        y1 = y0
        out[i] = y0
    return out


def gen_heartbeat(path: Path, fast: bool = False) -> None:
    """Heavy chest-thumping lub-DUB heartbeat with sub-bass, valve body, and blood-rush pulse."""
    rng = random.Random(101 if fast else 97)
    dur = 2.4 if fast else 3.2
    total = int(dur * SR)
    out = [0.0] * total

    if fast:
        # Panicked racing heartbeat accelerating slightly
        cycles = [(0.04, 1.0), (0.64, 1.05), (1.18, 1.12), (1.68, 1.18)]
        gap = 0.165
    else:
        # Slow ominous heavy heartbeat
        cycles = [(0.06, 0.96), (1.14, 1.02), (2.22, 1.08)]
        gap = 0.25

    two_pi = 2.0 * math.pi
    for c_start, gain in cycles:
        for is_dub, offset, base_f, amp in (
            (False, 0.0, 62.0, 0.92),
            (True, gap, 76.0, 1.12),
        ):
            s0 = int((c_start + offset) * SR)
            beat_len = int(0.32 * SR)
            lp = 0.0
            lp2 = 0.0
            ph = 0.0
            for k in range(beat_len):
                idx = s0 + k
                if idx >= total:
                    break
                t = k / SR
                # Realistic muscle attack + resonant decay
                atk = min(1.0, t / (0.011 if is_dub else 0.018))
                env = atk * math.exp(-t * (15.5 if is_dub else 12.5))

                # Pitch drops down into chest sub-bass (audible on phone speakers via 2nd harmonic)
                freq = base_f * math.exp(-t * 14.0) + (34.0 if is_dub else 29.0)
                ph += two_pi * freq / SR
                sub = math.sin(ph) * 0.85 + math.sin(ph * 2.0) * 0.32

                # Muffled blood-valve lowpass transient
                raw = rng.uniform(-1.0, 1.0)
                lp = lp * 0.91 + raw * 0.09
                lp2 = lp2 * 0.88 + lp * 0.12
                valve = lp2 * math.exp(-t * 24.0) * 2.8

                # Soft tanh saturation gives thick cinematic punch without harsh clipping
                sample = math.tanh((sub + valve) * 1.45) * env * amp * gain * 0.82
                out[idx] += sample

    # Subtle internal ear blood-whoosh bed
    write_wav_mono(path, [math.tanh(s * 1.15) * 0.95 for s in out])


def gen_door_bang(path: Path) -> None:
    rng = random.Random(79)
    dur = 1.65
    total = int(dur * SR)
    out = [0.0] * total
    for start, amp in [(0.04, 1.0), (0.34, 0.92), (0.68, 1.08), (1.04, 0.96)]:
        s0 = int(start * SR)
        for k in range(int(0.28 * SR)):
            idx = s0 + k
            if idx >= total:
                break
            t = k / SR
            freq = 104.0 * math.exp(-t * 17.0) + 36.0
            body = math.sin(2.0 * math.pi * freq * t) * math.exp(-t * 21.0)
            rattle = math.sin(2.0 * math.pi * (240.0 + math.sin(t * 75.0) * 35.0) * t) * math.exp(-t * 28.0) * 0.32
            crack = rng.uniform(-1.0, 1.0) * math.exp(-t * 120.0) * 0.72
            out[idx] += math.tanh((body * 1.1 + rattle + crack) * 1.3) * amp * 0.85
    write_wav_mono(path, out)


def gen_sting(path: Path, climax: bool = False) -> None:
    dur = 3.0 if climax else 2.1
    total = int(dur * SR)
    out = [0.0] * total
    for i in range(total):
        t = i / SR
        attack = min(1.0, t / (0.05 if climax else 0.12))
        decay = math.exp(-t * (0.85 if climax else 1.35))
        env = attack * decay
        f1 = 370.0 + math.sin(t * 9.0) * 6.0
        f2 = 523.25 if climax else 554.37
        dissonance = 0.24 * math.sin(2.0 * math.pi * f1 * t) + 0.20 * math.sin(2.0 * math.pi * f2 * t)
        sub = 0.72 * math.sin(2.0 * math.pi * (58.0 * math.exp(-t * 0.7) + 30.0) * t)
        out[i] = (dissonance + sub) * env * (0.95 if climax else 0.72)
    write_wav_mono(path, out)


def gen_breath(path: Path) -> None:
    """Close-mic terrified human breathing: tense trembling inhale, silence hold, raspy exhale."""
    rng = random.Random(13)
    dur = 2.35
    total = int(dur * SR)
    raw = [rng.uniform(-1.0, 1.0) for _ in range(total)]

    # Vocal-tract formant bands (throat resonance + mouth air + nostril hiss)
    chest = _biquad_bandpass(raw, 330.0, 2.2)
    mouth = _biquad_bandpass(raw, 1120.0, 1.9)
    air = _biquad_bandpass(raw, 2650.0, 1.5)

    out = [0.0] * total
    for i in range(total):
        t = i / SR
        if t < 0.88:
            # Tense gasping inhale (rising intensity with subtle throat tremor)
            p = t / 0.88
            env = (math.sin(math.pi * p) ** 1.3) * (0.72 + 0.28 * math.sin(t * 36.0) ** 2)
            # Inhale carries stronger upper nostril/mouth air
            sig = chest[i] * 0.65 + mouth[i] * 1.45 + air[i] * 0.95
            out[i] = math.tanh(sig * env * 4.2) * 0.88
        elif t < 1.14:
            # Eerie held-breath dead silence gap right before exhale
            out[i] = 0.0
        else:
            # Long shaky raspy exhale close to ear
            p = (t - 1.14) / (dur - 1.14)
            tremor = 0.82 + 0.18 * math.sin(t * 48.0)
            env = (min(1.0, p / 0.12) * math.exp(-p * 2.15)) * tremor
            # Exhale carries deeper warm chest resonance + raspy whisper
            sig = chest[i] * 1.9 + mouth[i] * 1.25 + air[i] * 0.45
            out[i] = math.tanh(sig * env * 4.8) * 0.94

    write_wav_mono(path, out)


def gen_scream(path: Path) -> None:
    """Sharp layered horror shriek with sub-drop impact."""
    rng = random.Random(5)
    total = int(1.35 * SR)
    out = [0.0] * total
    ph = 0.0
    for i in range(total):
        t = i / SR
        ph += (860 + 780 * min(1.0, t * 7) + 110 * math.sin(t * 175)) / SR
        saw = sum(2.0 * ((ph * m) % 1.0) - 1.0 for m in (1.0, 1.06, 1.49)) / 3
        sub = math.sin(2.0 * math.pi * (95.0 * math.exp(-t * 4.5) + 32.0) * t) * 0.55
        env = min(1.0, t / 0.008) * math.exp(-t * 2.2)
        out[i] = math.tanh((saw * 0.72 + rng.uniform(-1, 1) * 0.28 + sub) * env * 1.4) * 0.92
    write_wav_mono(path, out)


def resolve_custom_sfx(name: str) -> Path | None:
    """Resolve curated real recordings: sfx/ (override) takes precedence over public/sfx/."""
    for folder in (CUSTOM_SFX_DIR, BUNDLED_SFX_DIR):
        if not folder.is_dir():
            continue
        for ext in (".wav", ".mp3", ".m4a", ".ogg"):
            candidate = folder / f"{name}{ext}"
            if candidate.is_file() and candidate.stat().st_size > 1000:
                return candidate
    return None


def build_sfx_bank(work_dir: Path) -> dict[str, Path]:
    generators: dict[str, tuple[str, Any]] = {
        "whoosh": ("sfx_whoosh.wav", gen_whoosh),
        "clock_tick": ("sfx_clock.wav", gen_clock_tick),
        "light_flicker": ("sfx_flicker.wav", gen_light_flicker),
        "paper_rustle": ("sfx_paper.wav", gen_paper_rustle),
        "brake_screech": ("sfx_brake.wav", gen_brake_screech),
        "phone_static": ("sfx_static.wav", gen_phone_static),
        "door_slide": ("sfx_slide.wav", gen_door_slide),
        "footsteps": ("sfx_steps.wav", gen_footsteps),
        "bulb_buzz": ("sfx_bulb.wav", gen_bulb_buzz),
        "heartbeat_soft": ("sfx_hb_soft.wav", lambda p: gen_heartbeat(p, fast=False)),
        "heartbeat_fast": ("sfx_hb_fast.wav", lambda p: gen_heartbeat(p, fast=True)),
        "door_bang": ("sfx_bang.wav", gen_door_bang),
        "drone_swell": ("sfx_swell.wav", lambda p: gen_sting(p, climax=False)),
        "eerie_sting": ("sfx_sting.wav", lambda p: gen_sting(p, climax=False)),
        "climax_boom": ("sfx_climax.wav", lambda p: gen_sting(p, climax=True)),
    }
    bank: dict[str, Path] = {}
    for name, (filename, gen_fn) in generators.items():
        custom = resolve_custom_sfx(name)
        if custom is not None:
            print(f"  [custom SFX] Using {custom.name} for '{name}'")
            bank[name] = custom
        else:
            out_path = work_dir / filename
            gen_fn(out_path)
            bank[name] = out_path
    return bank


def mix_audio_track(
    line_wavs: list[Path],
    segments: list[dict[str, Any]],
    total_dur: float,
    work_dir: Path,
    out_wav: Path,
) -> None:
    """Mix speech bus + ambience/SFX bed, duck bed under speech, normalize to -14 LUFS."""
    ambience = work_dir / "ambience.wav"
    gen_ambience(ambience, total_dur)
    sfx_bank = build_sfx_bank(work_dir)

    inputs = ["-i", str(ambience)]
    bed_filters = ["[0:a]volume=0.34[amb]"]
    bed_labels = ["[amb]"]
    speech_filters: list[str] = []
    speech_labels: list[str] = []
    idx = 1

    for wav, seg in zip(line_wavs, segments):
        delay_ms = int(round(seg["start"] * 1000))
        inputs.extend(["-i", str(wav)])
        vlbl = f"[v{idx}]"
        vol = "1.22" if seg["speaker"] == "whisper" else "1.12"
        speech_filters.append(f"[{idx}:a]adelay={delay_ms}|{delay_ms},volume={vol}{vlbl}")
        speech_labels.append(vlbl)
        idx += 1

        sfx = seg.get("sfx")
        if sfx and sfx in sfx_bank:
            sfx_delay = max(0, delay_ms - (260 if sfx in ("whoosh", "door_bang", "brake_screech") else 40))
            if sfx == "climax_boom":
                sfx_delay = max(0, int(round((seg["end"] - 0.5) * 1000)))
            sfx_vol = {
                "door_bang": "0.74",
                "climax_boom": "0.88",
                "brake_screech": "0.58",
                "whoosh": "0.62",
                "drone_swell": "0.58",
                "eerie_sting": "0.52",
                "heartbeat_fast": "0.76",
                "heartbeat_soft": "0.66",
                "footsteps": "0.54",
            }.get(sfx, "0.44")
            inputs.extend(["-i", str(sfx_bank[sfx])])
            slbl = f"[s{idx}]"
            bed_filters.append(f"[{idx}:a]adelay={sfx_delay}|{sfx_delay},volume={sfx_vol}{slbl}")
            bed_labels.append(slbl)
            idx += 1

    custom_breath = resolve_custom_sfx("breath")
    custom_breath_panic = resolve_custom_sfx("breath_panic")
    custom_scream = resolve_custom_sfx("scream")
    if custom_breath is not None:
        print(f"  [custom SFX] Using {custom_breath} for 'breath'")
        breath = custom_breath
    else:
        breath = work_dir / "sfx_breath.wav"
        gen_breath(breath)
    if custom_breath_panic is not None:
        print(f"  [custom SFX] Using {custom_breath_panic} for 'breath_panic'")
        breath_panic = custom_breath_panic
    else:
        breath_panic = breath
    if custom_scream is not None:
        print(f"  [custom SFX] Using {custom_scream} for 'scream'")
        scream = custom_scream
    else:
        scream = work_dir / "sfx_scream.wav"
        gen_scream(scream)
    extras: list[tuple[Path, float, str]] = []
    for seg in segments:
        if seg["gap_after"] >= 1.4:  # scary pause: heavy close-mic breathing
            extras.append((breath, seg["end"] + 0.02, "0.96"))
        if seg["shot"] in ("girl_feet", "girl_closeup"):
            extras.append((breath_panic, max(0.0, seg["start"] - 0.4), "0.74"))
    last = segments[-1]
    lunge = last["shotStart"] + 0.69 * (last["shotEnd"] - last["shotStart"])
    extras.append((scream, lunge, "0.82"))
    for path, at, vol in extras:
        ms = int(round(at * 1000))
        inputs.extend(["-i", str(path)])
        bed_filters.append(f"[{idx}:a]adelay={ms}|{ms},volume={vol}[x{idx}]")
        bed_labels.append(f"[x{idx}]")
        idx += 1

    # Combine speech bus and bed bus, split speech to drive sidechain ducking on the bed
    filter_parts = [
        *bed_filters,
        *speech_filters,
        f"{''.join(speech_labels)}amix=inputs={len(speech_labels)}:normalize=0:dropout_transition=0[speech_raw]",
        f"{''.join(bed_labels)}amix=inputs={len(bed_labels)}:normalize=0:dropout_transition=0[bed_raw]",
        "[speech_raw]asplit=2[speech_main][speech_sc]",
        "[bed_raw][speech_sc]sidechaincompress=threshold=0.03:ratio=4.5:attack=35:release=320[bed_ducked]",
        f"[speech_main][bed_ducked]amix=inputs=2:normalize=0:dropout_transition=0,"
        f"atrim=0:{total_dur:.3f},loudnorm=I=-14:TP=-1.5:LRA=11[out]",
    ]

    run_cmd(
        [
            "ffmpeg", "-y", *inputs,
            "-filter_complex", ";".join(filter_parts),
            "-map", "[out]",
            "-c:a", "pcm_s16le",
            "-ar", str(SR),
            "-ac", "2",
            str(out_wav),
        ],
        "Mix voices with ducking and -14 LUFS loudnorm",
    )


# ---------------------------------------------------------------------------
# Hinglish ASS Subtitles
# ---------------------------------------------------------------------------


def fmt_ass_time(sec: float) -> str:
    sec = max(0.0, sec)
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    s = int(sec % 60)
    cs = min(99, int(round((sec - math.floor(sec)) * 100)))
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def esc_ass(text: str) -> str:
    return text.replace("{", "(").replace("}", ")").replace("\n", "\\N")


def split_hinglish_chunks(text: str, max_chars: int = 44) -> list[str]:
    words = text.split()
    if len(text) <= max_chars or len(words) <= 6:
        return [text]
    chunks: list[str] = []
    cur: list[str] = []
    cur_len = 0
    for w in words:
        add = len(w) + (1 if cur else 0)
        if cur and cur_len + add > max_chars:
            chunks.append(" ".join(cur))
            cur = [w]
            cur_len = len(w)
        else:
            cur.append(w)
            cur_len += add
        if cur and w[-1] in (".", "?", "!", "…") and cur_len >= 18:
            chunks.append(" ".join(cur))
            cur = []
            cur_len = 0
    if cur:
        if chunks and len(" ".join(cur)) < 12:
            chunks[-1] += " " + " ".join(cur)
        else:
            chunks.append(" ".join(cur))
    return chunks


def write_ass_subtitles(story: dict[str, Any], segments: list[dict[str, Any]], total_dur: float, out_ass: Path) -> None:
    header = f"""[Script Info]
Title: {story['title']} - 3D Hindi Horror Reel
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Brand,DejaVu Sans,34,&H40D8E4F8,&H000000FF,&H9005070D,&H00000000,1,0,0,0,100,100,3.5,0,1,2,0,8,80,80,100,1
Style: EpTitle,DejaVu Sans,88,&H00FFFFFF,&H000000FF,&H00060812,&HA0000000,1,0,0,0,100,100,6.0,0,1,5,4,8,80,80,210,1
Style: EpSub,DejaVu Sans,40,&H00CFD8EA,&H000000FF,&H00060812,&H90000000,0,1,0,0,100,100,1.2,0,1,3,2,8,80,80,330,1
Style: Speaker,DejaVu Sans,38,&H00FFFFFF,&H000000FF,&H0005070D,&H90000000,1,0,0,0,100,100,2.5,0,1,3,2,2,90,90,465,1
Style: Main,DejaVu Sans,58,&H00FFFFFF,&H000000FF,&H0005070D,&HC0000000,1,0,0,0,100,100,0.4,0,1,5,3,2,85,85,270,1
Style: Whisper,DejaVu Sans,66,&H006B6BFF,&H000000FF,&H000B0610,&HD0000000,1,1,0,0,100,100,1.2,0,1,6,4,2,85,85,275,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    events: list[str] = [
        f"Dialogue: 1,{fmt_ass_time(0.2)},{fmt_ass_time(total_dur - 0.3)},Brand,,0,0,0,,{{\\fad(450,700)}}{esc_ass(story['title'])}  •  3D HORROR",
        f"Dialogue: 2,{fmt_ass_time(0.15)},{fmt_ass_time(3.8)},EpTitle,,0,0,0,,{{\\fad(400,650)}}{esc_ass(story['title'])}",
        f"Dialogue: 2,{fmt_ass_time(0.45)},{fmt_ass_time(3.6)},EpSub,,0,0,0,,{{\\fad(450,650)}}{esc_ass(story['subtitle'])}",
    ]

    for seg in segments:
        sp = seg["speaker"]
        tag = SPEAKER_TAGS[sp]
        color = SPEAKER_COLORS_ASS[sp]
        style = "Whisper" if sp == "whisper" else "Main"
        chunks = split_hinglish_chunks(seg["caption"])
        total_chars = max(1, sum(len(c) for c in chunks))
        cursor = seg["start"]
        span = max(0.3, seg["end"] - seg["start"])

        for ci, chunk in enumerate(chunks):
            cdur = span * (len(chunk) / total_chars)
            t0 = cursor
            t1 = seg["end"] if ci == len(chunks) - 1 else cursor + cdur
            cursor = t1
            if tag:
                tag_color = SPEAKER_TAG_COLORS.get(sp, "&H00FFFFFF")
                events.append(
                    f"Dialogue: 2,{fmt_ass_time(t0)},{fmt_ass_time(t1)},Speaker,,0,0,0,,"
                    f"{{\\c{tag_color}\\fad(80,80)}}{tag}"
                )
            events.append(
                f"Dialogue: 3,{fmt_ass_time(t0)},{fmt_ass_time(t1)},{style},,0,0,0,,"
                f"{{\\c{color}\\fad(90,90)}}{esc_ass(chunk)}"
            )

    out_ass.write_text(header + "\n".join(events) + "\n", encoding="utf-8")


# ---------------------------------------------------------------------------
# Strict MP4 Audio & Duration Verification
# ---------------------------------------------------------------------------


def verify_mp4(path: Path, min_sec: float, max_sec: float) -> None:
    if not path.is_file() or path.stat().st_size < 100_000:
        raise RuntimeError(f"Output MP4 missing or unexpectedly small: {path}")

    streams = run_cmd(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "stream=codec_type,codec_name,width,height",
            "-of", "json",
            str(path),
        ],
        "Verify MP4 streams",
    )
    info = json.loads(streams.stdout)
    codec_types = {s.get("codec_type") for s in info.get("streams", [])}
    if "video" not in codec_types:
        raise RuntimeError("MP4 missing video stream!")
    if "audio" not in codec_types:
        raise RuntimeError("MP4 missing audio stream!")

    dur = probe_duration(path)
    if dur < min_sec - 0.5 or dur > max_sec + 1.0:
        raise RuntimeError(f"MP4 duration {dur:.2f}s outside required range [{min_sec}s, {max_sec}s]!")

    vol_proc = subprocess.run(
        ["ffmpeg", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    m = re.search(r"max_volume:\s*([-\d.]+)\s*dB", vol_proc.stderr)
    if not m:
        raise RuntimeError("Could not detect audio volume levels in MP4.")
    max_db = float(m.group(1))
    if max_db < -35.0:
        raise RuntimeError(f"MP4 audio appears silent (max_volume={max_db} dB)!")

    size_mb = path.stat().st_size / 1_048_576
    print(f"VERIFIED OK: {path.name} | {dur:.1f}s | {size_mb:.2f} MB | audio max_volume={max_db:.1f} dB")


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------


def main() -> None:
    story = load_story()
    if "--check" in sys.argv:
        print(f"OK: {story['title']} ({len(story['lines'])} lines) ready.")
        return

    require_binary("ffmpeg")
    require_binary("ffprobe")
    require_binary("node")
    if not RENDER_SCRIPT.is_file():
        raise FileNotFoundError(f"Missing 3D renderer script: {RENDER_SCRIPT}")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    min_sec = float(story.get("min_duration_sec", 75))
    max_sec = float(story.get("max_duration_sec", 120))
    lead_in = float(story.get("lead_in_sec", 1.0))
    tail_out = float(story.get("tail_out_sec", 2.0))

    print(f"Building 3D horror reel '{story['title']}' ({len(story['lines'])} lines)...")
    with tempfile.TemporaryDirectory(prefix="aakhiri_train_") as tmp_str:
        work_dir = Path(tmp_str)
        line_wavs: list[Path] = []
        raw_durs: list[float] = []
        raw_gaps: list[float] = []

        import time as _time

        for idx, line in enumerate(story["lines"]):
            if idx > 0:
                _time.sleep(1.1)
            mp3 = work_dir / f"line_{idx:02d}.mp3"
            wav = work_dir / f"line_{idx:02d}.wav"
            used_voice = asyncio.run(synthesize_tts(line["tts"], line["speaker"], mp3))
            mp3_to_trimmed_wav(mp3, wav, whisper=(line["speaker"] == "whisper"), ghost=(line["speaker"] == "maa"))
            dur = probe_duration(wav)
            line_wavs.append(wav)
            raw_durs.append(dur)
            raw_gaps.append(float(line.get("gap_after", 0.5)))
            print(f"  [{idx + 1:02d}/{len(story['lines'])}] {line['speaker']:11s} {dur:.2f}s ({used_voice}) | {line['shot']}")

        speech_total = sum(raw_durs)
        gap_total = sum(raw_gaps)
        projected = lead_in + speech_total + gap_total + tail_out
        print(f"Raw projected duration: {projected:.2f}s (target {min_sec:.0f}-{max_sec:.0f}s)")

        if projected < min_sec + 0.5:
            deficit = (min_sec + 2.0) - projected
            extra = deficit / max(1, len(raw_gaps))
            raw_gaps = [g + extra for g in raw_gaps]
            print(f"  Padded dramatic pauses (+{extra:.2f}s each) to reach target {min_sec:.0f}-{max_sec:.0f}s.")
        elif projected > max_sec - 1.0:
            scale = max(0.3, (max_sec - 2.0 - lead_in - speech_total - tail_out) / max(0.5, gap_total))
            raw_gaps = [g * scale for g in raw_gaps]
            print(f"  Tightened pauses (x{scale:.2f}) to fit <= {max_sec:.0f}s without speeding up speech.")

        segments: list[dict[str, Any]] = []
        cursor = lead_in
        for idx, (line, dur, gap) in enumerate(zip(story["lines"], raw_durs, raw_gaps)):
            start = cursor
            end = start + dur
            cursor = end + gap
            segments.append({**line, "gap_after": gap, "index": idx, "start": start, "end": end, "duration": dur})

        total_dur = cursor + tail_out
        for i, seg in enumerate(segments):
            seg["shotStart"] = 0.0 if i == 0 else (segments[i - 1]["end"] + seg["start"]) / 2.0
            seg["shotEnd"] = total_dur if i == len(segments) - 1 else (seg["end"] + segments[i + 1]["start"]) / 2.0

        print(f"Final timeline duration: {total_dur:.2f}s")

        audio_wav = work_dir / "mix.wav"
        ass_path = work_dir / "subs.ass"
        timeline_json = work_dir / "timeline.json"

        mix_audio_track(line_wavs, segments, total_dur, work_dir, audio_wav)
        write_ass_subtitles(story, segments, total_dur, ass_path)
        timeline_json.write_text(
            json.dumps({"fps": FPS, "totalDuration": total_dur, "segments": segments}, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

        run_cmd(
            [
                "node",
                str(RENDER_SCRIPT),
                "--timeline", str(timeline_json),
                "--audio", str(audio_wav),
                "--ass", str(ass_path),
                "--out", str(OUT_MP4),
            ],
            "Render 3D Three.js video with Playwright & ffmpeg",
            cwd=ROOT,
        )

    verify_mp4(OUT_MP4, min_sec, max_sec)


if __name__ == "__main__":
    main()
