# Aakhiri Train — 3D Hindi Horror Reel (75–120 sec)

3D Indian night local train horror reel generator (**1080×1920 MP4**) with:
- Detailed **3D characters** (flowing crimson-kurta floating girl with gold bangles, jhumkas, layered hair, and dual serene/horror face expressions; seated protagonist holding the red-ink warning note)
- Enclosed **3D night local train interior** (scrolling dark forest outside windows, blackout & red emergency lighting, sliding vestibule door, hanging grab handles, LED destination board, intercom speaker)
- **Dark horror Hindi neural voices** via `edge-tts` (Narrator `-8%/-5Hz`, Main `+1%/+1Hz`, Ladki `-14%/-8Hz` with subtle ghost echo, multilingual male Announcer fallback, and final whisper `-22%/-14Hz` with dual-tap echo)
- **Silence trimming, sidechain speech ducking, and `-14 LUFS` loudnorm**
- **Complete horror SFX & whooshes** (whoosh, clock tick, light flicker, paper rustle, brake screech, intercom static, door slide, footsteps, bulb buzz, door bang, heartbeats, breathing pauses, eerie sting, climax boom & shriek)
- **Hinglish captions** burned into the MP4 (`libass`)
- **Daily schedule OFF** — manual run via GitHub Actions (`workflow_dispatch`)

## GitHub Actions se MP4 kaise banaye

1. GitHub repository kholo → **Actions** tab dabao.
2. Left list mein **Aakhiri Train 3D Horror Reel** select karo.
3. Right side mein **Run workflow** dabao → dubara green **Run workflow** dabao.
4. Run complete hone par neeche **Artifacts** se **aakhiri-train-3d-reel** download karo (`if: always()` enabled hai).
5. ZIP extract karo aur **aakhiri_train_3d.mp4** play karo!
