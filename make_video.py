#!/usr/bin/env python3
"""Raat Ki Kahani — Automated Hindi horror reel generator (1080x1920 MP4).

Uses only Python stdlib, Pillow, edge-tts, and ffmpeg (with libass + Noto Sans Devanagari).
Zero API keys, zero paid services, strict error handling (never silently skips failures).
"""

from __future__ import annotations

import asyncio
import datetime as dt
import json
import math
import random
import shutil
import struct
import subprocess
import sys
import tempfile
import wave
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
STORIES_PATH = ROOT / "stories.json"
STATE_PATH = ROOT / "state.json"
OUTPUT_DIR = ROOT / "output"

W, H = 1080, 1920
BASE_W, BASE_H = 1188, 2112  # 10% headroom for smooth slow zoom
FPS = 24
SR = 44100
XFADE_SEC = 0.42
LEAD_IN_SEC = 0.50
LINE_GAP_SEC = 0.24
TAIL_OUT_SEC = 1.00

VALID_SPEAKERS = {"narrator", "kabir", "meera", "chhaya"}
VALID_SCENES = {
    "alley",
    "corridor",
    "balcony",
    "terrace",
    "elevator",
    "stairwell",
    "street",
    "doorway",
}
VALID_SFX = {None, "knock", "heartbeat"}

VOICE_CONFIG: dict[str, tuple[str, str, str]] = {
    "narrator": ("hi-IN-MadhurNeural", "-5%", "-4Hz"),
    "kabir": ("hi-IN-MadhurNeural", "+2%", "+3Hz"),
    "meera": ("hi-IN-SwaraNeural", "+0%", "+0Hz"),
    "chhaya": ("hi-IN-MadhurNeural", "-28%", "-28Hz"),
}

SPEAKER_LABELS = {
    "narrator": "",
    "kabir": "कबीर",
    "meera": "मीरा",
    "chhaya": "छाया",
}

SPEAKER_COLORS_ASS = {
    "narrator": "&H00F2F4F8",  # soft moonlight white
    "kabir": "&H009BA8FF",     # warm crimson-tinted white (BGR)
    "meera": "&H00F5DEC4",     # cool silver-cyan (BGR)
    "chhaya": "&H00FFFFFF",    # stark ghostly white
}

DEVANAGARI_DIGITS = str.maketrans("0123456789", "०१२३४५६७८९")


# ---------------------------------------------------------------------------
# Validation & state management
# ---------------------------------------------------------------------------


def load_json(path: Path) -> Any:
    if not path.is_file():
        raise FileNotFoundError(f"Required file not found: {path}")
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def validate_stories(stories: Any) -> list[dict[str, Any]]:
    if not isinstance(stories, list) or not stories:
        raise ValueError("stories.json must contain a non-empty JSON list.")
    seen_ids: set[str] = set()
    for idx, story in enumerate(stories):
        if not isinstance(story, dict):
            raise ValueError(f"Story at index {idx} must be an object.")
        sid = story.get("id")
        title = story.get("title")
        lines = story.get("lines")
        if not sid or not isinstance(sid, str):
            raise ValueError(f"Story {idx} missing valid string 'id'.")
        if sid in seen_ids:
            raise ValueError(f"Duplicate story id: {sid}")
        seen_ids.add(sid)
        if not title or not isinstance(title, str):
            raise ValueError(f"Story {sid} missing valid string 'title'.")
        if not isinstance(lines, list) or not lines:
            raise ValueError(f"Story {sid} must have a non-empty 'lines' list.")
        for li, line in enumerate(lines):
            if line.get("speaker") not in VALID_SPEAKERS:
                raise ValueError(f"{sid} line {li}: invalid speaker {line.get('speaker')!r}")
            if line.get("scene") not in VALID_SCENES:
                raise ValueError(f"{sid} line {li}: invalid scene {line.get('scene')!r}")
            if line.get("sfx") not in VALID_SFX:
                raise ValueError(f"{sid} line {li}: invalid sfx {line.get('sfx')!r}")
            text = line.get("text", "")
            if not isinstance(text, str) or not text.strip():
                raise ValueError(f"{sid} line {li}: empty text.")
            chars = line.get("chars", [])
            if not isinstance(chars, list) or any(c not in {"kabir", "meera", "chhaya"} for c in chars):
                raise ValueError(f"{sid} line {li}: invalid chars list {chars!r}")
    return stories


def load_state() -> dict[str, Any]:
    state = load_json(STATE_PATH)
    if not isinstance(state, dict) or not isinstance(state.get("used_ids"), list):
        raise ValueError("state.json must be an object with a 'used_ids' list.")
    return state


def save_state(state: dict[str, Any]) -> None:
    tmp = STATE_PATH.with_suffix(".json.tmp")
    with tmp.open("w", encoding="utf-8") as f:
        json.dump(state, f, ensure_ascii=False, indent=2)
        f.write("\n")
    tmp.replace(STATE_PATH)


def pick_next_story(stories: list[dict[str, Any]], state: dict[str, Any]) -> dict[str, Any]:
    used = set(state["used_ids"])
    for story in stories:
        if story["id"] not in used:
            return story
    print(
        f"STOP: All {len(stories)} stories in stories.json have already been used. "
        "Add new stories to stories.json (or reset state.json) to continue.",
        file=sys.stderr,
    )
    sys.exit(1)


# ---------------------------------------------------------------------------
# Subprocess & audio helpers
# ---------------------------------------------------------------------------


def require_binary(name: str) -> str:
    path = shutil.which(name)
    if not path:
        raise RuntimeError(f"Required system binary not found: {name}")
    return path


def run_cmd(cmd: list[str], desc: str) -> subprocess.CompletedProcess[str]:
    proc = subprocess.run(cmd, capture_output=True, text=True)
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
        raise RuntimeError(f"Invalid audio/video duration ({dur}s) for {path}")
    return dur


async def synthesize_line_tts(text: str, speaker: str, out_mp3: Path) -> None:
    import edge_tts  # imported here so --check works without network packages

    voice, rate, pitch = VOICE_CONFIG[speaker]
    last_err: Exception | None = None
    for attempt in range(1, 4):
        try:
            comm = edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch=pitch)
            await comm.save(str(out_mp3))
            if out_mp3.is_file() and out_mp3.stat().st_size > 200:
                return
            raise RuntimeError("edge-tts produced an empty audio file.")
        except Exception as exc:  # retry transient network issues loudly
            last_err = exc
            if attempt < 3:
                await asyncio.sleep(1.5 * attempt)
    raise RuntimeError(f"edge-tts failed for speaker={speaker!r} after 3 attempts: {last_err}")


def mp3_to_wav(mp3_path: Path, wav_path: Path) -> None:
    run_cmd(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(mp3_path),
            "-ac",
            "1",
            "-ar",
            str(SR),
            "-c:a",
            "pcm_s16le",
            str(wav_path),
        ],
        f"Convert {mp3_path.name} to WAV",
    )


def compute_mouth_envelope(wav_path: Path, fps: int) -> list[float]:
    """Return normalized [0..1] per-frame speech energy for realistic mouth movement."""
    with wave.open(str(wav_path), "rb") as wf:
        sr = wf.getframerate()
        nframes = wf.getnframes()
        raw = wf.readframes(nframes)
    samples = struct.unpack(f"<{nframes}h", raw)
    chunk = max(1, sr // fps)
    energies: list[float] = []
    for i in range(0, len(samples), chunk):
        window = samples[i : i + chunk]
        if not window:
            break
        rms = math.sqrt(sum(s * s for s in window) / len(window))
        energies.append(rms)
    peak = max(energies) if energies else 1.0
    if peak < 1.0:
        return [0.0] * len(energies)
    norm = [min(1.0, (e / peak) ** 0.75) for e in energies]
    # Light smoothing so mouth doesn't jitter violently between frames
    smoothed: list[float] = []
    prev = 0.0
    for val in norm:
        prev = prev * 0.35 + val * 0.65
        smoothed.append(0.0 if prev < 0.14 else prev)
    return smoothed


def write_wav_mono(path: Path, samples: list[float]) -> None:
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        clamped = (max(-0.98, min(0.98, s)) for s in samples)
        packed = struct.pack(f"<{len(samples)}h", *(int(s * 32767) for s in clamped))
        wf.writeframes(packed)


def generate_ambience_wav(path: Path, duration: float) -> None:
    """Dark moody horror drone + soft filtered night wind (quieter than voice)."""
    rng = random.Random(42)
    total = int(duration * SR)
    samples = [0.0] * total
    lp1 = lp2 = 0.0
    two_pi = 2.0 * math.pi
    for i in range(total):
        t = i / SR
        swell = 0.58 + 0.32 * math.sin(two_pi * 0.11 * t) + 0.10 * math.sin(two_pi * 0.043 * t)
        drone = (
            0.46 * math.sin(two_pi * 55.0 * t)
            + 0.28 * math.sin(two_pi * 82.41 * t + 0.4)
            + 0.16 * math.sin(two_pi * 110.6 * t)
        )
        # Soft wind via 2-pole leaky low-pass over white noise
        white = rng.uniform(-1.0, 1.0)
        lp1 = lp1 * 0.965 + white * 0.035
        lp2 = lp2 * 0.94 + lp1 * 0.06
        wind = lp2 * (2.6 + 1.1 * math.sin(two_pi * 0.17 * t))
        # Subtle eerie shimmer high tone
        eerie = 0.05 * math.sin(two_pi * (311.13 + 2.5 * math.sin(two_pi * 0.23 * t)) * t)
        fade = min(1.0, t / 1.2) * min(1.0, (duration - t) / 1.2)
        samples[i] = (drone * 0.32 + wind * 0.42 + eerie) * swell * fade * 0.55
    write_wav_mono(path, samples)


def generate_knock_wav(path: Path) -> None:
    """Three crisp resonant wooden door knocks."""
    rng = random.Random(7)
    dur = 1.15
    total = int(dur * SR)
    samples = [0.0] * total
    hits = [(0.02, 0.95), (0.34, 0.85), (0.71, 1.0)]
    for start, amp in hits:
        s0 = int(start * SR)
        length = int(0.18 * SR)
        prev_n = 0.0
        for k in range(length):
            idx = s0 + k
            if idx >= total:
                break
            t = k / SR
            env_body = math.exp(-t * 36.0)
            env_click = math.exp(-t * 220.0)
            freq = 128.0 * math.exp(-t * 14.0) + 64.0
            body = math.sin(2.0 * math.pi * freq * t) + 0.4 * math.sin(2.0 * math.pi * freq * 2.15 * t)
            raw_n = rng.uniform(-1.0, 1.0)
            prev_n = prev_n * 0.55 + raw_n * 0.45
            samples[idx] += amp * (0.68 * body * env_body + 0.55 * prev_n * env_click) * 0.82
    write_wav_mono(path, samples)


def generate_heartbeat_wav(path: Path) -> None:
    """Two deep rhythmic lub-dub heartbeat pulses."""
    dur = 2.0
    total = int(dur * SR)
    samples = [0.0] * total
    beats = [(0.05, 58.0, 0.95), (0.29, 46.0, 0.65), (1.02, 56.0, 0.90), (1.26, 44.0, 0.60)]
    for start, base_f, amp in beats:
        s0 = int(start * SR)
        length = int(0.24 * SR)
        for k in range(length):
            idx = s0 + k
            if idx >= total:
                break
            t = k / SR
            attack = min(1.0, t / 0.012)
            env = attack * math.exp(-t * 19.0)
            freq = base_f * math.exp(-t * 4.0) + 28.0
            thump = math.sin(2.0 * math.pi * freq * t) + 0.35 * math.sin(2.0 * math.pi * freq * 0.5 * t)
            samples[idx] += amp * thump * env * 0.85
    write_wav_mono(path, samples)


def build_final_audio(
    line_wavs: list[Path],
    timeline: list[dict[str, Any]],
    total_duration: float,
    work_dir: Path,
    out_audio: Path,
) -> None:
    ambience = work_dir / "ambience.wav"
    knock = work_dir / "knock.wav"
    heartbeat = work_dir / "heartbeat.wav"
    generate_ambience_wav(ambience, total_duration)
    generate_knock_wav(knock)
    generate_heartbeat_wav(heartbeat)

    inputs = ["-i", str(ambience)]
    filter_parts = ["[0:a]volume=0.22[amb]"]
    mix_labels = ["[amb]"]
    in_idx = 1

    for wav, seg in zip(line_wavs, timeline):
        delay_ms = int(round(seg["start"] * 1000))
        inputs.extend(["-i", str(wav)])
        lbl = f"[v{in_idx}]"
        filter_parts.append(f"[{in_idx}:a]adelay={delay_ms}|{delay_ms},volume=1.18{lbl}")
        mix_labels.append(lbl)
        in_idx += 1

        sfx = seg["sfx"]
        if sfx in ("knock", "heartbeat"):
            sfx_path = knock if sfx == "knock" else heartbeat
            sfx_delay = max(0, delay_ms - 80)
            sfx_vol = "0.42" if sfx == "knock" else "0.48"
            inputs.extend(["-i", str(sfx_path)])
            slbl = f"[s{in_idx}]"
            filter_parts.append(f"[{in_idx}:a]adelay={sfx_delay}|{sfx_delay},volume={sfx_vol}{slbl}")
            mix_labels.append(slbl)
            in_idx += 1

    filter_parts.append(
        f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:normalize=0:dropout_transition=0,"
        f"alimiter=limit=0.92,atrim=0:{total_duration:.3f}[out]"
    )
    cmd = [
        "ffmpeg",
        "-y",
        *inputs,
        "-filter_complex",
        ";".join(filter_parts),
        "-map",
        "[out]",
        "-c:a",
        "pcm_s16le",
        "-ar",
        str(SR),
        "-ac",
        "1",
        str(out_audio),
    ]
    run_cmd(cmd, "Mix voice, ambience, and SFX")


# ---------------------------------------------------------------------------
# ASS Hindi Subtitles (libass + HarfBuzz shapes Devanagari perfectly)
# ---------------------------------------------------------------------------


def fmt_ass_time(sec: float) -> str:
    sec = max(0.0, sec)
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    s = int(sec % 60)
    cs = int(round((sec - math.floor(sec)) * 100))
    if cs >= 100:
        cs = 99
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def split_hindi_chunks(text: str, max_chars: int = 34) -> list[str]:
    """Split a long Hindi sentence cleanly at punctuation or word boundaries."""
    words = text.split()
    if len(text) <= max_chars or len(words) <= 4:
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
        if cur and w[-1] in ("।", "?", "!", "…") and cur_len >= 14:
            chunks.append(" ".join(cur))
            cur = []
            cur_len = 0
    if cur:
        if chunks and len(" ".join(cur)) < 10:
            chunks[-1] += " " + " ".join(cur)
        else:
            chunks.append(" ".join(cur))
    return chunks


def esc_ass(text: str) -> str:
    return text.replace("{", "(").replace("}", ")").replace("\n", "\\N")


def write_ass_subtitles(story: dict[str, Any], timeline: list[dict[str, Any]], total_dur: float, out_ass: Path) -> None:
    ep_num = story["id"].replace("ep", "").lstrip("0") or "1"
    ep_hi = ep_num.translate(DEVANAGARI_DIGITS)
    header = f"""[Script Info]
Title: Raat Ki Kahani - {story['id']}
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Brand,Noto Sans Devanagari,40,&H38D8E4F8,&H000000FF,&H8005070D,&H00000000,1,0,0,0,100,100,1.2,0,1,2,0,8,90,90,115,1
Style: EpTitle,Noto Sans Devanagari,76,&H00FFFFFF,&H000000FF,&H00060812,&H90000000,1,0,0,0,100,100,0.5,0,1,5,3,8,90,90,220,1
Style: Speaker,Noto Sans Devanagari,44,&H00A8C8E8,&H000000FF,&H0005070D,&H80000000,1,0,0,0,100,100,0.6,0,1,3,2,2,90,105,520,1
Style: Main,Noto Sans Devanagari,64,&H00FFFFFF,&H000000FF,&H00060812,&HB0000000,1,0,0,0,100,100,0.2,0,1,5,3,2,90,105,315,1
Style: Chhaya,Noto Sans Devanagari,68,&H00FFFFFF,&H000000FF,&H00120E1D,&HC0000000,1,0,0,0,100,100,0.8,0,1,6,4,2,90,105,315,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    events: list[str] = []
    # Persistent subtle series watermark at top safe area
    events.append(
        f"Dialogue: 1,{fmt_ass_time(0.2)},{fmt_ass_time(total_dur - 0.3)},Brand,,0,0,0,,"
        f"{{\\fad(450,600)}}रात की कहानी  •  भाग {ep_hi}"
    )
    # Episode title card fade at start
    events.append(
        f"Dialogue: 2,{fmt_ass_time(0.15)},{fmt_ass_time(min(3.3, total_dur))},EpTitle,,0,0,0,,"
        f"{{\\fad(350,600)}}{esc_ass(story['title'])}"
    )

    for seg in timeline:
        speaker = seg["speaker"]
        label = SPEAKER_LABELS[speaker]
        color = SPEAKER_COLORS_ASS[speaker]
        style = "Chhaya" if speaker == "chhaya" else "Main"
        chunks = split_hindi_chunks(seg["text"])
        total_chars = max(1, sum(len(c) for c in chunks))
        cursor = seg["start"]
        span = max(0.3, seg["end"] - seg["start"])
        for ci, chunk in enumerate(chunks):
            cdur = span * (len(chunk) / total_chars)
            t0 = cursor
            t1 = seg["end"] if ci == len(chunks) - 1 else cursor + cdur
            cursor = t1
            if label:
                tag_color = "&H005C5CFA" if speaker == "kabir" else ("&H00E8C88E" if speaker == "meera" else "&H00E5E5FF")
                events.append(
                    f"Dialogue: 2,{fmt_ass_time(t0)},{fmt_ass_time(t1)},Speaker,,0,0,0,,"
                    f"{{\\c{tag_color}\\fad(80,80)}}{label}"
                )
            events.append(
                f"Dialogue: 3,{fmt_ass_time(t0)},{fmt_ass_time(t1)},{style},,0,0,0,,"
                f"{{\\c{color}\\fad(90,90)}}{esc_ass(chunk)}"
            )

    out_ass.write_text(header + "\n".join(events) + "\n", encoding="utf-8")


# ---------------------------------------------------------------------------
# Cinematic dark silhouette art (Pillow)
# ---------------------------------------------------------------------------


def make_vertical_gradient(w: int, h: int, top_rgb: tuple[int, int, int], bot_rgb: tuple[int, int, int]):
    from PIL import Image

    strip = Image.new("RGB", (1, h))
    px = strip.load()
    for y in range(h):
        k = y / max(1, h - 1)
        px[0, y] = (
            int(top_rgb[0] + (bot_rgb[0] - top_rgb[0]) * k),
            int(top_rgb[1] + (bot_rgb[1] - top_rgb[1]) * k),
            int(top_rgb[2] + (bot_rgb[2] - top_rgb[2]) * k),
        )
    return strip.resize((w, h), Image.Resampling.BILINEAR)


def draw_glow(img, cx: float, cy: float, radius: float, rgb: tuple[int, int, int], alpha: int = 180, rings: int = 12):
    from PIL import Image, ImageDraw

    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for i in range(rings, 0, -1):
        frac = i / rings
        r = radius * frac
        a = int(alpha * ((1.0 - frac) ** 1.7 + 0.08) / (1.0 + frac * 0.4))
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(rgb[0], rgb[1], rgb[2], min(255, a)))
    img.alpha_composite(layer)


def make_vignette(w: int, h: int):
    from PIL import Image

    sw, sh = w // 6, h // 6
    data = bytearray(sw * sh)
    cx, cy = sw * 0.5, sh * 0.45
    inv_rx = 1.0 / (sw * 0.62)
    inv_ry = 1.0 / (sh * 0.60)
    idx = 0
    for y in range(sh):
        dy = (y - cy) * inv_ry
        dy2 = dy * dy
        for x in range(sw):
            dx = (x - cx) * inv_rx
            dist = math.sqrt(dx * dx + dy2)
            t = max(0.0, min(1.0, (dist - 0.55) / 0.72))
            data[idx] = int(195 * (t * t))
            idx += 1
    mask = Image.frombytes("L", (sw, sh), bytes(data)).resize((w, h), Image.Resampling.BILINEAR)
    dark = Image.new("RGBA", (w, h), (2, 3, 8, 255))
    dark.putalpha(mask)
    return dark


def make_grain_pool(count: int = 6):
    from PIL import Image

    rng = random.Random(2025)
    gw, gh = W // 3, H // 3
    pool = []
    for _ in range(count):
        data = bytes(128 + rng.randint(-28, 28) for _ in range(gw * gh))
        g = Image.frombytes("L", (gw, gh), data).resize((W, H), Image.Resampling.NEAREST)
        pool.append(g.convert("RGB"))
    return pool


def make_fog_band(w: int, h: int, seed: int, peak_alpha: int = 58):
    from PIL import Image, ImageDraw, ImageFilter

    rng = random.Random(seed)
    band = Image.new("RGBA", (w // 2, h // 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(band)
    for _ in range(10):
        rx = rng.randint(120, 260)
        ry = rng.randint(45, 95)
        cx = rng.randint(-60, w // 2 + 60)
        cy = rng.randint(int(h * 0.18), int(h * 0.42))
        a = rng.randint(peak_alpha // 2, peak_alpha)
        d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=(165, 185, 220, a))
    band = band.filter(ImageFilter.GaussianBlur(radius=28))
    return band.resize((w, h), Image.Resampling.BILINEAR)


def build_background(scene: str):
    """Render one rich cinematic 1188x2112 night silhouette backdrop."""
    from PIL import Image, ImageDraw, ImageFilter

    palettes = {
        "alley": ((7, 11, 22), (24, 34, 56)),
        "corridor": ((6, 8, 16), (22, 28, 44)),
        "balcony": ((9, 13, 30), (30, 42, 68)),
        "terrace": ((8, 12, 28), (34, 46, 74)),
        "elevator": ((6, 8, 15), (20, 27, 42)),
        "stairwell": ((7, 10, 20), (26, 35, 56)),
        "street": ((7, 11, 24), (28, 36, 58)),
        "doorway": ((5, 7, 14), (20, 28, 46)),
    }
    top_c, bot_c = palettes[scene]
    bg = make_vertical_gradient(BASE_W, BASE_H, top_c, bot_c).convert("RGBA")
    d = ImageDraw.Draw(bg)

    rng = random.Random(hash(scene) & 0xFFFFFFFF)
    # Subtle stars for exterior scenes
    if scene in ("alley", "balcony", "terrace", "street"):
        for _ in range(55):
            sx = rng.randint(40, BASE_W - 40)
            sy = rng.randint(60, int(BASE_H * 0.42))
            r = rng.choice([1, 1, 2])
            a = rng.randint(80, 200)
            d.ellipse((sx - r, sy - r, sx + r, sy + r), fill=(220, 232, 255, a))

    # Glowing moon / cold light source
    if scene in ("alley", "balcony", "terrace", "street"):
        mx = int(BASE_W * (0.64 if scene in ("balcony", "terrace") else 0.50))
        my = int(BASE_H * (0.23 if scene in ("balcony", "terrace") else 0.21))
        mr = 112 if scene in ("balcony", "terrace") else 88
        draw_glow(bg, mx, my, mr * 3.8, (150, 185, 240), alpha=125, rings=14)
        d = ImageDraw.Draw(bg)
        d.ellipse((mx - mr, my - mr, mx + mr, my + mr), fill=(228, 238, 255, 245))
        d.ellipse((mx - mr + 28, my - mr + 18, mx + mr - 26, my + mr - 22), fill=(205, 220, 246, 120))

    # Scene-specific silhouette architecture
    ink = (5, 7, 13, 255)
    mid_ink = (12, 16, 26, 255)
    rim = (120, 152, 205, 110)

    if scene == "alley":
        d.polygon([(0, 0), (310, 0), (260, 1460), (0, 1560)], fill=ink)
        d.polygon([(BASE_W, 0), (BASE_W - 320, 0), (BASE_W - 265, 1460), (BASE_W, 1560)], fill=ink)
        d.line([(260, 1460), (310, 0)], fill=rim, width=3)
        d.line([(BASE_W - 265, 1460), (BASE_W - 320, 0)], fill=rim, width=3)
        # Overhead wires
        for wy in (260, 340, 440):
            d.arc((180, wy - 60, BASE_W - 180, wy + 170), 0, 180, fill=(10, 14, 22, 230), width=4)
        # Dim distant windows
        for wx, wy in [(95, 520), (140, 760), (BASE_W - 185, 620), (BASE_W - 140, 910)]:
            d.rectangle((wx, wy, wx + 46, wy + 72), fill=(48, 62, 92, 180))
        # Wet ground lane
        d.rectangle((0, 1450, BASE_W, BASE_H), fill=(8, 12, 22, 255))
        draw_glow(bg, BASE_W // 2, 1560, 360, (130, 165, 225), alpha=65, rings=10)
        d = ImageDraw.Draw(bg)
        # Streetlamp post left
        d.rectangle((220, 620, 236, 1510), fill=ink)
        d.rectangle((220, 620, 390, 636), fill=ink)
        draw_glow(bg, 385, 650, 220, (215, 225, 255), alpha=110, rings=10)

    elif scene == "corridor":
        # Perspective walls
        d.polygon([(0, 0), (420, 610), (420, 1340), (0, BASE_H)], fill=mid_ink)
        d.polygon([(BASE_W, 0), (BASE_W - 420, 610), (BASE_W - 420, 1340), (BASE_W, BASE_H)], fill=mid_ink)
        d.polygon([(420, 610), (BASE_W - 420, 610), (BASE_W - 420, 1340), (420, 1340)], fill=(18, 26, 44, 255))
        # Far moonlit window
        d.rectangle((488, 680, BASE_W - 488, 1080), fill=(115, 148, 200, 170))
        d.line([(BASE_W // 2, 680), (BASE_W // 2, 1080)], fill=ink, width=10)
        d.line([(488, 880), (BASE_W - 488, 880)], fill=ink, width=10)
        draw_glow(bg, BASE_W // 2, 880, 420, (130, 168, 230), alpha=105, rings=12)
        d = ImageDraw.Draw(bg)
        # Side doors
        d.polygon([(60, 460), (240, 610), (240, 1590), (60, 1780)], fill=ink)
        d.polygon([(BASE_W - 60, 460), (BASE_W - 240, 610), (BASE_W - 240, 1590), (BASE_W - 60, 1780)], fill=ink)
        # Ceiling fluorescent glow strip
        d.polygon([(520, 180), (668, 180), (636, 360), (552, 360)], fill=(210, 228, 255, 220))
        draw_glow(bg, BASE_W // 2, 260, 320, (165, 198, 248), alpha=95, rings=10)
        d = ImageDraw.Draw(bg)
        d.line([(420, 1340), (BASE_W - 420, 1340)], fill=rim, width=3)

    elif scene == "balcony":
        # Distant skyline
        for bx in range(0, BASE_W, 130):
            bh = rng.randint(360, 760)
            d.rectangle((bx, 1360 - bh, bx + 115, 1460), fill=(11, 16, 28, 255))
            for wy in range(1380 - bh, 1320, 68):
                if rng.random() < 0.25:
                    d.rectangle((bx + 22, wy, bx + 42, wy + 26), fill=(165, 178, 200, 120))
        # Balcony concrete parapet & iron bars
        d.rectangle((0, 1340, BASE_W, 1375), fill=ink)
        d.line([(0, 1340), (BASE_W, 1340)], fill=rim, width=4)
        for rx in range(55, BASE_W, 95):
            d.rectangle((rx, 1360, rx + 14, 1690), fill=ink)
        d.rectangle((0, 1660, BASE_W, BASE_H), fill=ink)
        # Subtle side curtain silhouette
        d.polygon([(0, 0), (190, 0), (140, 820), (165, 1450), (0, 1450)], fill=(6, 9, 16, 240))

    elif scene == "terrace":
        # Horizon rooftops
        for bx in range(-20, BASE_W, 160):
            bh = rng.randint(180, 420)
            d.rectangle((bx, 1320 - bh, bx + 150, 1420), fill=(10, 14, 24, 255))
        # Overhead water tank on stilts left
        d.rectangle((90, 740, 320, 960), fill=ink)
        d.line([(90, 740), (320, 740)], fill=rim, width=3)
        d.line([(120, 960), (120, 1330)], fill=ink, width=14)
        d.line([(290, 960), (290, 1330)], fill=ink, width=14)
        d.line([(120, 1080), (290, 1230)], fill=ink, width=8)
        d.line([(290, 1080), (120, 1230)], fill=ink, width=8)
        # Rooftop parapet & ground
        d.rectangle((0, 1310, BASE_W, BASE_H), fill=ink)
        d.line([(0, 1310), (BASE_W, 1310)], fill=rim, width=4)
        d.rectangle((0, 1520, BASE_W, BASE_H), fill=(10, 14, 24, 255))

    elif scene == "elevator":
        d.rectangle((0, 0, BASE_W, BASE_H), fill=(10, 14, 24, 255))
        # Sliding door recess
        d.rectangle((140, 340, BASE_W - 140, 1660), fill=(18, 25, 42, 255))
        d.line([(BASE_W // 2, 340), (BASE_W // 2, 1660)], fill=(195, 218, 255, 215), width=8)
        draw_glow(bg, BASE_W // 2, 1020, 360, (130, 172, 238), alpha=95, rings=12)
        d = ImageDraw.Draw(bg)
        # Frame + red floor display
        d.rectangle((0, 0, 140, BASE_H), fill=ink)
        d.rectangle((BASE_W - 140, 0, BASE_W, BASE_H), fill=ink)
        d.rectangle((0, 0, BASE_W, 340), fill=ink)
        d.rectangle((BASE_W // 2 - 120, 210, BASE_W // 2 + 120, 290), fill=(26, 10, 12, 255))
        d.ellipse((BASE_W // 2 - 18, 232, BASE_W // 2 + 18, 268), fill=(235, 55, 65, 255))
        draw_glow(bg, BASE_W // 2, 250, 110, (235, 55, 65), alpha=120, rings=8)
        d = ImageDraw.Draw(bg)
        d.rectangle((0, 1650, BASE_W, BASE_H), fill=ink)

    elif scene == "stairwell":
        # Arched landing window with moonlight beam
        d.ellipse((420, 260, 768, 608), fill=(140, 176, 232, 210))
        d.rectangle((420, 434, 768, 920), fill=(140, 176, 232, 210))
        d.line([(BASE_W // 2, 260), (BASE_W // 2, 920)], fill=ink, width=14)
        d.line([(420, 620), (768, 620)], fill=ink, width=12)
        beam = Image.new("RGBA", bg.size, (0, 0, 0, 0))
        bd = ImageDraw.Draw(beam)
        bd.polygon([(420, 430), (768, 430), (BASE_W, 1820), (220, 1820)], fill=(140, 178, 238, 46))
        beam = beam.filter(ImageFilter.GaussianBlur(radius=22))
        bg.alpha_composite(beam)
        d = ImageDraw.Draw(bg)
        # Diagonal stair steps & banister
        for s in range(9):
            sx = s * 135
            sy = 1680 - s * 78
            d.rectangle((sx, sy, BASE_W, BASE_H), fill=ink)
            d.line([(sx, sy), (sx + 135, sy)], fill=rim, width=3)
        d.line([(0, 1380), (BASE_W, 740)], fill=ink, width=22)
        d.line([(0, 1380), (BASE_W, 740)], fill=rim, width=2)

    elif scene == "street":
        # Distant shopfront silhouettes
        d.rectangle((0, 960, 390, 1540), fill=ink)
        d.rectangle((BASE_W - 410, 920, BASE_W, 1540), fill=ink)
        d.line([(0, 960), (390, 960)], fill=rim, width=3)
        d.line([(BASE_W - 410, 920), (BASE_W, 920)], fill=rim, width=3)
        # Perspective road
        d.polygon([(0, 1540), (BASE_W, 1540), (BASE_W, BASE_H), (0, BASE_H)], fill=(9, 12, 22, 255))
        d.polygon([(520, 1540), (668, 1540), (880, BASE_H), (308, BASE_H)], fill=(14, 19, 32, 255))
        # Tall glowing streetlamp right
        d.rectangle((BASE_W - 210, 560, BASE_W - 190, 1540), fill=ink)
        d.rectangle((BASE_W - 360, 560, BASE_W - 190, 578), fill=ink)
        draw_glow(bg, BASE_W - 360, 595, 290, (205, 218, 255), alpha=125, rings=12)

    elif scene == "doorway":
        # Dark interior wall framing an open bright crack of doorway
        d.rectangle((0, 0, BASE_W, BASE_H), fill=(8, 11, 20, 255))
        d.rectangle((310, 280, BASE_W - 310, 1660), fill=(118, 154, 214, 185))
        draw_glow(bg, BASE_W // 2, 920, 480, (128, 170, 238), alpha=110, rings=14)
        # Diagonal light slab across floor
        slab = Image.new("RGBA", bg.size, (0, 0, 0, 0))
        sd = ImageDraw.Draw(slab)
        sd.polygon([(310, 1660), (BASE_W - 310, 1660), (BASE_W - 100, BASE_H), (120, BASE_H)], fill=(130, 168, 232, 62))
        slab = slab.filter(ImageFilter.GaussianBlur(radius=18))
        bg.alpha_composite(slab)
        d = ImageDraw.Draw(bg)
        # Slightly ajar wooden door swinging inward
        d.polygon([(310, 280), (540, 350), (540, 1740), (310, 1660)], fill=ink)
        d.line([(540, 350), (540, 1740)], fill=(175, 208, 255, 190), width=5)
        d.rectangle((0, 1655, 315, BASE_H), fill=ink)
        d.rectangle((BASE_W - 315, 1655, BASE_W, BASE_H), fill=ink)

    return bg


# ---------------------------------------------------------------------------
# Character silhouettes (Kabir, Meera, Chhaya) with blink & mouth animation
# ---------------------------------------------------------------------------


def draw_kabir(canvas, cx: int, bottom_y: int, scale: float, speaking: float, blink: bool, facing: int = 1, active: bool = True):
    """Kabir: night-shift delivery boy silhouette in unmistakable crimson jacket."""
    from PIL import Image, ImageDraw

    cw, ch = 520, 920
    spr = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    d = ImageDraw.Draw(spr)

    sil = (10, 10, 15, 255)
    jacket = (152, 24, 34, 255) if active else (92, 18, 26, 255)
    rim_red = (238, 76, 86, 235 if active else 140)
    rim_cool = (165, 202, 250, 215 if active else 120)

    # Legs / trousers silhouette
    d.polygon([(195, 595), (255, 595), (242, 910), (178, 910)], fill=sil)
    d.polygon([(268, 595), (328, 595), (344, 910), (280, 910)], fill=sil)

    # Delivery backpack silhouette behind shoulders
    d.rounded_rectangle((112, 305, 198, 560), radius=24, fill=(14, 14, 22, 255), outline=(90, 108, 138, 180), width=3)
    d.rectangle((124, 420, 186, 434), fill=(210, 220, 238, 185))  # reflective strip

    # Iconic red jacket torso + arms
    d.polygon([(168, 305), (348, 305), (366, 610), (154, 610)], fill=jacket)
    # Jacket hood collar
    d.ellipse((195, 262, 318, 338), fill=jacket)
    # Crisp sleeve rim highlights
    d.polygon([(332, 318), (382, 470), (355, 588), (318, 578), (336, 472), (308, 348)], fill=jacket)
    d.line([(336, 318), (378, 468), (352, 584)], fill=rim_red, width=6)
    d.line([(168, 308), (154, 608)], fill=rim_red, width=5)
    d.line([(260, 326), (260, 608)], fill=(52, 10, 16, 230), width=4)  # zipper line

    # Neck & head silhouette (slight 3/4 profile facing right)
    d.rectangle((236, 238, 282, 302), fill=sil)
    d.ellipse((202, 118, 318, 258), fill=sil)
    # Delivery cap / tousled hair silhouette
    d.pieslice((196, 104, 326, 222), 175, 365, fill=sil)
    d.polygon([(295, 162), (362, 174), (348, 188), (288, 182)], fill=sil)
    # Moonlight rim along forehead, nose, chin
    d.arc((202, 118, 318, 258), 295, 65, fill=rim_cool, width=5)
    d.line([(306, 176), (324, 198), (314, 210)], fill=rim_cool, width=4)

    # Blinking eye
    if blink:
        d.line([(282, 192), (300, 194)], fill=(205, 222, 245, 220), width=3)
    else:
        d.ellipse((284, 186, 301, 199), fill=(235, 244, 255, 255))
        d.ellipse((291, 189, 297, 196), fill=(18, 24, 36, 255))

    # Animated mouth synced to voice envelope
    if speaking > 0.08:
        mh = max(3, int(14 * speaking))
        d.ellipse((296, 226 - mh // 2, 314, 226 + mh // 2), fill=(235, 210, 210, 220))
    else:
        d.line([(295, 226), (311, 224)], fill=(195, 205, 225, 170), width=2)

    if facing < 0:
        spr = spr.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    nw, nh = int(cw * scale), int(ch * scale)
    spr = spr.resize((nw, nh), Image.Resampling.BILINEAR)
    canvas.alpha_composite(spr, (cx - nw // 2, bottom_y - nh))


def draw_meera(canvas, cx: int, bottom_y: int, scale: float, speaking: float, blink: bool, facing: int = -1, active: bool = True):
    """Meera: sharp, brave neighbour woman silhouette with cool silver-cyan rim light."""
    from PIL import Image, ImageDraw

    cw, ch = 500, 900
    spr = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    d = ImageDraw.Draw(spr)

    sil = (9, 12, 20, 255)
    shawl = (24, 36, 54, 255) if active else (15, 22, 34, 255)
    rim_cool = (165, 220, 248, 235 if active else 135)

    # Flowing kurta / trousers silhouette
    d.polygon([(176, 565), (324, 565), (344, 900), (158, 900)], fill=sil)
    # Torso & draped shawl/dupatta
    d.polygon([(180, 290), (318, 290), (340, 610), (162, 610)], fill=shawl)
    d.polygon([(172, 292), (240, 296), (195, 650), (138, 635)], fill=sil)
    d.line([(318, 292), (340, 608)], fill=rim_cool, width=5)
    d.line([(174, 292), (140, 634)], fill=rim_cool, width=4)

    # Neck & head
    d.rectangle((230, 226, 272, 292), fill=sil)
    # Flowing shoulder-length hair & low ponytail silhouette
    d.ellipse((194, 108, 308, 248), fill=sil)
    d.polygon([(198, 178), (152, 272), (176, 338), (222, 260)], fill=sil)
    d.line([(198, 178), (154, 272), (176, 338)], fill=rim_cool, width=4)
    # Profile highlight
    d.arc((196, 108, 308, 248), 295, 65, fill=rim_cool, width=5)
    d.line([(298, 168), (314, 190), (304, 202)], fill=rim_cool, width=4)

    # Blinking eye
    if blink:
        d.line([(274, 184), (292, 186)], fill=(205, 232, 248, 225), width=3)
    else:
        d.ellipse((276, 178, 293, 191), fill=(238, 248, 255, 255))
        d.ellipse((283, 181, 289, 188), fill=(16, 24, 38, 255))

    # Animated mouth synced to voice envelope
    if speaking > 0.08:
        mh = max(3, int(13 * speaking))
        d.ellipse((287, 218 - mh // 2, 305, 218 + mh // 2), fill=(224, 235, 246, 225))
    else:
        d.line([(286, 218), (302, 216)], fill=(190, 215, 232, 175), width=2)

    if facing < 0:
        spr = spr.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    nw, nh = int(cw * scale), int(ch * scale)
    spr = spr.resize((nw, nh), Image.Resampling.BILINEAR)
    canvas.alpha_composite(spr, (cx - nw // 2, bottom_y - nh))


def draw_chhaya(canvas, cx: int, bottom_y: int, scale: float, speaking: float, blink: bool, t: float, active: bool = True):
    """Chhaya: towering faceless shadow with wispy edges and glowing white eyes."""
    from PIL import Image, ImageDraw, ImageFilter

    cw, ch = 560, 1080
    spr = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    d = ImageDraw.Draw(spr)

    sway = int(12 * math.sin(t * 1.4))
    # Smoky outer aura silhouette
    d.polygon(
        [
            (205 + sway, 180),
            (355 + sway, 180),
            (430, 420),
            (455, 860),
            (420, 1060),
            (140, 1060),
            (105, 860),
            (130, 420),
        ],
        fill=(6, 7, 13, 185),
    )
    # Tattered wispy shadow tendrils at hem
    for tx in range(135, 435, 46):
        dx = int(14 * math.sin(t * 2.1 + tx * 0.05))
        d.polygon([(tx, 840), (tx + 38, 840), (tx + 19 + dx, 1075)], fill=(5, 5, 10, 215))

    spr = spr.filter(ImageFilter.GaussianBlur(radius=9))
    d = ImageDraw.Draw(spr)

    # Solid core faceless body & tall shrouded head
    d.polygon(
        [
            (212 + sway, 240),
            (348 + sway, 240),
            (398, 440),
            (388, 980),
            (172, 980),
            (162, 440),
        ],
        fill=(4, 4, 8, 255),
    )
    d.ellipse((202 + sway, 108, 358 + sway, 298), fill=(4, 4, 8, 255))
    # Subtle pale spectral rim outline
    d.arc((202 + sway, 108, 358 + sway, 298), 185, 355, fill=(140, 155, 195, 110 if active else 60), width=4)

    # Eerie glowing white eyes (NO mouth, NO nose)
    ex1, ex2 = 248 + sway, 312 + sway
    ey = 198
    pulse = 0.85 + 0.15 * math.sin(t * 3.1) + 0.25 * speaking
    if not blink:
        glow_r = int(42 * pulse)
        eye_layer = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        ed = ImageDraw.Draw(eye_layer)
        for ex in (ex1, ex2):
            ed.ellipse((ex - glow_r, ey - glow_r // 2 - 4, ex + glow_r, ey + glow_r // 2 + 4), fill=(220, 232, 255, 95))
            ed.ellipse((ex - 16, ey - 8, ex + 16, ey + 8), fill=(255, 255, 255, 255))
        eye_layer = eye_layer.filter(ImageFilter.GaussianBlur(radius=6))
        spr.alpha_composite(eye_layer)
        d = ImageDraw.Draw(spr)
        for ex in (ex1, ex2):
            eh = int(6 + 3 * speaking)
            d.ellipse((ex - 11, ey - eh, ex + 11, ey + eh), fill=(255, 255, 255, 255))

    nw, nh = int(cw * scale), int(ch * scale)
    spr = spr.resize((nw, nh), Image.Resampling.BILINEAR)
    canvas.alpha_composite(spr, (cx - nw // 2, bottom_y - nh))


def render_shot_frame(
    bg_img,
    fog_a,
    fog_b,
    vignette,
    grain_rgb,
    seg: dict[str, Any],
    local_t: float,
    shot_dur: float,
    mouth_val: float,
    global_t: float,
):
    from PIL import Image, ImageChops

    frame = bg_img.copy()

    # Slow horizontal drifting fog layers behind characters
    ox_a = int((global_t * 28) % BASE_W) - BASE_W
    ox_b = int(-(global_t * 19) % BASE_W)
    frame.alpha_composite(fog_a, (ox_a, 980))
    frame.alpha_composite(fog_a, (ox_a + BASE_W, 980))

    chars = seg["chars"]
    speaker = seg["speaker"]
    bottom_y = int(BASE_H * 0.875)
    # Natural periodic blinking per character
    blink_k = (global_t % 3.7) < 0.14
    blink_m = ((global_t + 1.4) % 4.1) < 0.14
    blink_c = ((global_t + 2.2) % 5.6) < 0.18
    bob_k = int(5 * math.sin(global_t * 1.9))
    bob_m = int(4 * math.sin(global_t * 1.7 + 1.2))

    if len(chars) == 1:
        c = chars[0]
        if c == "kabir":
            draw_kabir(frame, BASE_W // 2, bottom_y + bob_k, 1.05, mouth_val if speaker == "kabir" else 0.0, blink_k, facing=1, active=True)
        elif c == "meera":
            draw_meera(frame, BASE_W // 2, bottom_y + bob_m, 1.05, mouth_val if speaker == "meera" else 0.0, blink_m, facing=-1, active=True)
        elif c == "chhaya":
            draw_chhaya(frame, BASE_W // 2, bottom_y + 20, 1.08, mouth_val if speaker == "chhaya" else 0.0, blink_c, global_t, active=True)
    elif len(chars) >= 2:
        positions = [(int(BASE_W * 0.30), 1), (int(BASE_W * 0.70), -1)]
        for (px, facing), c in zip(positions, chars[:2]):
            is_active = (speaker == c) or (speaker == "narrator")
            if c == "kabir":
                draw_kabir(frame, px, bottom_y + bob_k, 0.96, mouth_val if speaker == "kabir" else 0.0, blink_k, facing=facing, active=is_active)
            elif c == "meera":
                draw_meera(frame, px, bottom_y + bob_m, 0.96, mouth_val if speaker == "meera" else 0.0, blink_m, facing=facing, active=is_active)
            elif c == "chhaya":
                draw_chhaya(frame, px, bottom_y + 22, 1.02, mouth_val if speaker == "chhaya" else 0.0, blink_c, global_t, active=is_active)

    # Foreground low mist drift
    frame.alpha_composite(fog_b, (ox_b, 1260))
    frame.alpha_composite(fog_b, (ox_b + BASE_W, 1260))

    # Slow Ken Burns zoom (1.00 -> 1.075 across the shot)
    p = max(0.0, min(1.0, local_t / max(0.1, shot_dur)))
    smooth_p = p * p * (3.0 - 2.0 * p)
    zoom = 1.0 + 0.075 * smooth_p
    crop_w = int(BASE_W / zoom)
    crop_h = int(BASE_H / zoom)
    cx = BASE_W // 2
    cy = int(BASE_H * (0.49 - 0.02 * smooth_p))
    left = max(0, min(BASE_W - crop_w, cx - crop_w // 2))
    top = max(0, min(BASE_H - crop_h, cy - crop_h // 2))
    zoomed = frame.crop((left, top, left + crop_w, top + crop_h)).resize((W, H), Image.Resampling.BILINEAR)

    # Vignette + subtle cinematic film grain
    zoomed.alpha_composite(vignette)
    rgb = zoomed.convert("RGB")
    grained = ImageChops.blend(rgb, grain_rgb, 0.08)
    return grained


def encode_video(
    story: dict[str, Any],
    timeline: list[dict[str, Any]],
    total_dur: float,
    audio_path: Path,
    ass_path: Path,
    out_mp4: Path,
) -> None:
    from PIL import Image

    print(f"Pre-rendering cinematic layers for {story['id']} ({story['title']})...")
    needed_scenes = {seg["scene"] for seg in timeline}
    bgs = {sc: build_background(sc) for sc in needed_scenes}
    fog_a = make_fog_band(BASE_W, 640, seed=11, peak_alpha=54)
    fog_b = make_fog_band(BASE_W, 640, seed=29, peak_alpha=72)
    vignette = make_vignette(W, H)
    grains = make_grain_pool(6)
    black_frame = Image.new("RGB", (W, H), (0, 0, 0))

    total_frames = int(math.ceil(total_dur * FPS))

    cmd = [
        "ffmpeg",
        "-y",
        "-loglevel",
        "error",
        "-f",
        "rawvideo",
        "-vcodec",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-s",
        f"{W}x{H}",
        "-r",
        str(FPS),
        "-i",
        "-",
        "-i",
        str(audio_path),
        "-vf",
        f"ass={ass_path.name}",
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "20",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-shortest",
        "-movflags",
        "+faststart",
        str(out_mp4),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE, cwd=str(ass_path.parent))
    assert proc.stdin is not None

    def find_seg_idx(t: float) -> int:
        for idx, seg in enumerate(timeline):
            if t < seg["shot_end"]:
                return idx
        return len(timeline) - 1

    try:
        for fi in range(total_frames):
            t = fi / FPS
            si = find_seg_idx(t)
            seg = timeline[si]
            local_t = t - seg["shot_start"]
            shot_dur = seg["shot_end"] - seg["shot_start"]

            # Mouth energy strictly synced to actual audio frame
            env = seg["mouth_env"]
            ei = int((t - seg["start"]) * FPS)
            mouth_val = env[ei] if 0 <= ei < len(env) else 0.0

            grain = grains[fi % len(grains)]
            img = render_shot_frame(bgs[seg["scene"]], fog_a, fog_b, vignette, grain, seg, local_t, shot_dur, mouth_val, t)

            # Smooth crossfade from previous shot
            if si > 0 and local_t < XFADE_SEC:
                prev_seg = timeline[si - 1]
                prev_dur = prev_seg["shot_end"] - prev_seg["shot_start"]
                prev_img = render_shot_frame(
                    bgs[prev_seg["scene"]],
                    fog_a,
                    fog_b,
                    vignette,
                    grain,
                    prev_seg,
                    prev_dur,
                    prev_dur,
                    0.0,
                    t,
                )
                alpha = max(0.0, min(1.0, local_t / XFADE_SEC))
                img = Image.blend(prev_img, img, alpha)

            # Cinematic opening & closing fade to black
            if t < 0.45:
                img = Image.blend(black_frame, img, t / 0.45)
            elif total_dur - t < 0.70:
                img = Image.blend(black_frame, img, max(0.0, (total_dur - t) / 0.70))

            proc.stdin.write(img.tobytes())
        proc.stdin.close()
    except BrokenPipeError as exc:
        stderr_out = proc.stderr.read().decode("utf-8", errors="replace") if proc.stderr else ""
        raise RuntimeError(f"ffmpeg closed pipe early:\n{stderr_out}") from exc

    stderr_out = proc.stderr.read().decode("utf-8", errors="replace") if proc.stderr else ""
    ret = proc.wait()
    if ret != 0:
        raise RuntimeError(f"ffmpeg video encode failed (exit {ret}):\n{stderr_out}")


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------


def main() -> None:
    stories = validate_stories(load_json(STORIES_PATH))
    state = load_state()
    story = pick_next_story(stories, state)

    if "--check" in sys.argv:
        used_count = len(state["used_ids"])
        print(f"OK: {len(stories)} stories valid, {used_count} used. Next: {story['id']} — {story['title']}")
        return

    require_binary("ffmpeg")
    require_binary("ffprobe")
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    out_mp4 = OUTPUT_DIR / f"raat_ki_kahani_{story['id']}.mp4"

    print(f"Building {story['id']}: {story['title']} ({len(story['lines'])} lines)")
    with tempfile.TemporaryDirectory(prefix="rkk_") as tmp_str:
        work_dir = Path(tmp_str)
        line_wavs: list[Path] = []
        timeline: list[dict[str, Any]] = []
        cursor = LEAD_IN_SEC

        for idx, line in enumerate(story["lines"]):
            mp3_path = work_dir / f"line_{idx:02d}.mp3"
            wav_path = work_dir / f"line_{idx:02d}.wav"
            asyncio.run(synthesize_line_tts(line["text"], line["speaker"], mp3_path))
            mp3_to_wav(mp3_path, wav_path)
            dur = probe_duration(wav_path)
            mouth_env = compute_mouth_envelope(wav_path, FPS)
            line_wavs.append(wav_path)

            start = cursor
            end = start + dur
            cursor = end + LINE_GAP_SEC
            timeline.append(
                {
                    **line,
                    "start": start,
                    "end": end,
                    "mouth_env": mouth_env,
                }
            )
            print(f"  [{idx + 1}/{len(story['lines'])}] {line['speaker']}: {dur:.2f}s")

        total_dur = cursor - LINE_GAP_SEC + TAIL_OUT_SEC
        # Assign continuous shot spans for clean crossfades
        for idx, seg in enumerate(timeline):
            seg["shot_start"] = 0.0 if idx == 0 else timeline[idx - 1]["end"] + LINE_GAP_SEC * 0.45
            seg["shot_end"] = total_dur if idx == len(timeline) - 1 else seg["end"] + LINE_GAP_SEC * 0.45

        audio_path = work_dir / "mix.wav"
        ass_path = work_dir / "subs.ass"
        build_final_audio(line_wavs, timeline, total_dur, work_dir, audio_path)
        write_ass_subtitles(story, timeline, total_dur, ass_path)
        encode_video(story, timeline, total_dur, audio_path, ass_path, out_mp4)

    if not out_mp4.is_file() or out_mp4.stat().st_size < 50_000:
        raise RuntimeError(f"Output MP4 missing or unexpectedly small: {out_mp4}")
    final_dur = probe_duration(out_mp4)
    print(f"DONE: {out_mp4} ({final_dur:.1f}s, {out_mp4.stat().st_size / 1_048_576:.2f} MB)")

    state["used_ids"].append(story["id"])
    state["last_story_id"] = story["id"]
    state["last_run"] = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    save_state(state)
    print(f"Updated state.json ({len(state['used_ids'])}/{len(stories)} used).")


if __name__ == "__main__":
    main()
