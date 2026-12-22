# Raat Ki Kahani (रात की कहानी)

Har roz subah **9:00 AM IST** (`30 3 * * *` UTC) GitHub Actions par ek naya **30–40 second Hindi horror reel (1080x1920 MP4)** apne aap banta hai. Koi API key nahi, koi paid service nahi, koi dashboard ya auto-upload nahi.

## Files

- `make_video.py` — Silhouette art (Pillow), voices (`edge-tts`), background ambience + knock/heartbeat SFX, synced Hindi subtitles (`libass` + `Noto Sans Devanagari`), aur MP4 export (`ffmpeg`).
- `stories.json` — 15 original Devanagari Hindi horror stories (Kabir, Meera, aur Chhaya ke saath).
- `state.json` — track karta hai kaun-si stories ban chuki hain.
- `requirements.txt` — `edge-tts` aur `Pillow`.
- `.github/workflows/daily.yml` — roz 9:00 AM IST run + manual button (`workflow_dispatch`).

## Phone se GitHub Actions Setup

1. GitHub app ya browser mein ek **new repository** banao (e.g. `raat-ki-kahani`).
2. Ye saari files upload karo (`.github/workflows/daily.yml` folder path ke saath).
3. Repo **Settings → Actions → General → Workflow permissions** mein **Read and write permissions** select karke **Save** karo.
4. **Actions** tab kholo → **Daily Raat Ki Kahani Reel** select karo → **Run workflow** dabao.
5. Run green hone ke baad neeche **Artifacts** section se MP4 download karo!

## Stories khatam hone par

Jab 15/15 stories ban jayengi, workflow saaf message ke saath stop ho jayega (`STOP: All 15 stories in stories.json have already been used`). Nayi stories `stories.json` mein add karo ya `state.json` ko `{"used_ids": [], "last_run": null, "last_story_id": null}` par reset karo.

## Local test (optional)

```bash
python3 -m pip install -r requirements.txt
python3 make_video.py --check
python3 make_video.py
```
