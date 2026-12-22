import { CHAABI_SPEAKER_META, ChaabiSfx, ChaabiSpeaker } from '../types/chaabi';

const SR = 44100;

function seededNoise(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

/**
 * Low atmospheric night train drone + soft filtered wind.
 */
function makeDroneBuffer(ctx: AudioContext, dur = 16): AudioBuffer {
  const len = Math.floor(dur * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  const rand = seededNoise(99);
  let lp1 = 0;
  let lp2 = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const swell = 0.62 + 0.25 * Math.sin(2 * Math.PI * 0.09 * t);
    const drone =
      0.46 * Math.sin(2 * Math.PI * 46 * t) +
      0.26 * Math.sin(2 * Math.PI * 69.3 * t + 0.4) +
      0.14 * Math.sin(2 * Math.PI * 92.5 * t);
    lp1 = lp1 * 0.96 + rand() * 0.04;
    lp2 = lp2 * 0.93 + lp1 * 0.07;
    const wind = lp2 * 2.4;
    const fade = Math.min(1, t / 0.8) * Math.min(1, (dur - t) / 0.8);
    d[i] = (drone * 0.34 + wind * 0.36) * swell * fade * 0.52;
  }
  return buf;
}

/**
 * Sweeping cinematic horror whoosh transition.
 */
function makeWhooshBuffer(ctx: AudioContext): AudioBuffer {
  const dur = 0.95;
  const len = Math.floor(dur * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  const rand = seededNoise(41);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const p = t / dur;
    const env = Math.sin(p * Math.PI) ** 1.4;
    const cutoff = 0.03 + 0.22 * Math.sin(p * Math.PI);
    lp = lp * (1 - cutoff) + rand() * cutoff;
    const sub = Math.sin(2 * Math.PI * (90 + 110 * (1 - p)) * t) * 0.16;
    d[i] = (lp * 2.4 + sub) * env * 0.72;
  }
  return buf;
}

/**
 * Slow resonant clock tick sound.
 */
function makeClockTickBuffer(ctx: AudioContext): AudioBuffer {
  const dur = 2.4;
  const len = Math.floor(dur * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  const rand = seededNoise(11);
  [0.12, 1.08, 2.04].forEach((start, idx) => {
    const s0 = Math.floor(start * SR);
    const freq = idx % 2 === 0 ? 1850 : 1520;
    for (let k = 0; k < Math.floor(0.055 * SR); k++) {
      const i = s0 + k;
      if (i >= len) break;
      const t = k / SR;
      const env = Math.exp(-t * 140);
      d[i] += (Math.sin(2 * Math.PI * freq * t) + 0.45 * rand()) * env * 0.4;
    }
  });
  return buf;
}

/**
 * Intercom / phone static crackle burst.
 */
function makePhoneStaticBuffer(ctx: AudioContext): AudioBuffer {
  const dur = 1.1;
  const len = Math.floor(dur * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  const rand = seededNoise(23);
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const raw = rand();
    const hp = raw - prev;
    prev = raw * 0.62 + prev * 0.38;
    const env = Math.min(1, t / 0.04) * Math.min(1, (dur - t) / 0.12);
    const chime = t < 0.25 ? Math.sin(2 * Math.PI * 880 * t) * Math.exp(-t * 14) * 0.28 : 0;
    d[i] = hp * env * 0.24 + chime;
  }
  return buf;
}

/**
 * Slow echoing footsteps approaching along the carriage floor.
 */
function makeFootstepsBuffer(ctx: AudioContext): AudioBuffer {
  const dur = 2.4;
  const len = Math.floor(dur * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  const rand = seededNoise(37);
  const hits: Array<[number, number]> = [
    [0.1, 0.5],
    [0.64, 0.62],
    [1.18, 0.76],
    [1.72, 0.88],
  ];
  for (const [start, amp] of hits) {
    const s0 = Math.floor(start * SR);
    let prev = 0;
    for (let k = 0; k < Math.floor(0.18 * SR); k++) {
      const i = s0 + k;
      if (i >= len) break;
      const t = k / SR;
      const thud = Math.sin(2 * Math.PI * (82 * Math.exp(-t * 16) + 38) * t) * Math.exp(-t * 32);
      prev = prev * 0.5 + rand() * 0.5;
      const scuff = prev * Math.exp(-t * 95) * 0.52;
      d[i] += amp * (thud * 0.72 + scuff) * 0.64;
    }
  }
  return buf;
}

/**
 * Fluorescent tubelight electrical hum & flicker zap.
 */
function makeBulbBuzzBuffer(ctx: AudioContext): AudioBuffer {
  const dur = 2.1;
  const len = Math.floor(dur * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  const rand = seededNoise(63);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const flick = (t > 0.52 && t < 0.7) || (t > 1.32 && t < 1.48) ? 0.28 : 1.0;
    const hum = 0.4 * Math.sin(2 * Math.PI * 100 * t) + 0.22 * Math.sin(2 * Math.PI * 200 * t);
    const zap = rand() * (flick < 0.5 ? 0.45 : 0.05);
    const env = Math.min(1, t / 0.1) * Math.min(1, (dur - t) / 0.22);
    d[i] = (hum + zap) * flick * env * 0.3;
  }
  return buf;
}

/**
 * Power flicker drop when train lights abruptly shut off.
 */
function makeLightFlickerBuffer(ctx: AudioContext): AudioBuffer {
  const dur = 1.4;
  const len = Math.floor(dur * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  const rand = seededNoise(71);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const zap =
      (t < 0.12 || (t > 0.22 && t < 0.31) || (t > 0.44 && t < 0.5))
        ? rand() * 0.55 + Math.sin(2 * Math.PI * 120 * t) * 0.4
        : 0;
    const drop = t > 0.5 ? Math.sin(2 * Math.PI * (140 * Math.exp(-(t - 0.5) * 4.5) + 32) * t) * Math.exp(-(t - 0.5) * 3.5) * 0.55 : 0;
    d[i] = zap * 0.45 + drop;
  }
  return buf;
}

/**
 * Paper rustle when discovering and opening the warning note.
 */
function makePaperRustleBuffer(ctx: AudioContext): AudioBuffer {
  const dur = 1.0;
  const len = Math.floor(dur * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  const rand = seededNoise(84);
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const raw = rand();
    const hp = raw - prev;
    prev = raw * 0.72 + prev * 0.28;
    const wave = 0.35 + 0.65 * Math.sin(t * 28) ** 2;
    const env = Math.sin((t / dur) * Math.PI);
    d[i] = hp * wave * env * 0.35;
  }
  return buf;
}

/**
 * Metallic train emergency brake screech.
 */
function makeBrakeScreechBuffer(ctx: AudioContext): AudioBuffer {
  const dur = 1.9;
  const len = Math.floor(dur * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  const rand = seededNoise(53);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const p = t / dur;
    const env = Math.min(1, t / 0.08) * Math.max(0, 1 - p * 0.9);
    const squeal =
      Math.sin(2 * Math.PI * (1620 - 420 * p + Math.sin(t * 42) * 28) * t) * 0.22 +
      Math.sin(2 * Math.PI * (2410 - 650 * p) * t) * 0.12;
    const hiss = rand() * 0.14 * (1 - p * 0.6);
    const thump = t < 0.35 ? Math.sin(2 * Math.PI * (68 * Math.exp(-t * 8) + 28) * t) * Math.exp(-t * 9) * 0.65 : 0;
    d[i] = (squeal + hiss) * env + thump;
  }
  return buf;
}

/**
 * Heavy metallic sliding train door opening slowly.
 */
function makeDoorSlideBuffer(ctx: AudioContext): AudioBuffer {
  const dur = 1.6;
  const len = Math.floor(dur * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  const rand = seededNoise(107);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const p = t / dur;
    const env = Math.sin(p * Math.PI) ** 0.85;
    lp = lp * 0.88 + rand() * 0.12;
    const scrape = Math.sin(2 * Math.PI * (180 + Math.sin(t * 16) * 20) * t) * 0.18;
    d[i] = (lp * 1.4 + scrape) * env * 0.48;
  }
  return buf;
}

function makeDoorBangBuffer(ctx: AudioContext): AudioBuffer {
  const dur = 1.5;
  const len = Math.floor(dur * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  const rand = seededNoise(31);
  for (const [start, amp] of [[0.04, 1.0], [0.34, 0.88], [0.68, 1.0], [1.02, 0.9]] as const) {
    const s0 = Math.floor(start * SR);
    for (let k = 0; k < Math.floor(0.2 * SR); k++) {
      const i = s0 + k;
      if (i >= len) break;
      const t = k / SR;
      const freq = 92 * Math.exp(-t * 18) + 40;
      const thump = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 26);
      const crack = rand() * Math.exp(-t * 135) * 0.65;
      d[i] += amp * (thump * 0.88 + crack) * 0.72;
    }
  }
  return buf;
}

function makeHeartbeatBuffer(ctx: AudioContext, fast: boolean): AudioBuffer {
  const dur = fast ? 1.6 : 2.1;
  const len = Math.floor(dur * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  const beats = fast
    ? [[0.04, 62, 0.95], [0.22, 48, 0.7], [0.64, 64, 0.95], [0.82, 50, 0.72], [1.22, 66, 1.0]]
    : [[0.05, 56, 0.9], [0.29, 44, 0.62], [1.05, 56, 0.88], [1.29, 44, 0.6]];
  for (const [start, f0, amp] of beats) {
    const s0 = Math.floor(start * SR);
    for (let k = 0; k < Math.floor(0.22 * SR); k++) {
      const i = s0 + k;
      if (i >= len) break;
      const t = k / SR;
      const env = Math.min(1, t / 0.01) * Math.exp(-t * 19);
      const f = f0 * Math.exp(-t * 4) + 26;
      d[i] += amp * Math.sin(2 * Math.PI * f * t) * env * 0.75;
    }
  }
  return buf;
}

function makeStingBuffer(ctx: AudioContext, climax = false): AudioBuffer {
  const dur = climax ? 2.8 : 2.0;
  const len = Math.floor(dur * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.min(1, t / (climax ? 0.05 : 0.1)) * Math.exp(-t * (climax ? 0.85 : 1.35));
    const screech = Math.sin(2 * Math.PI * (370 + Math.sin(t * 9) * 7) * t) + 0.55 * Math.sin(2 * Math.PI * (climax ? 523.25 : 554.37) * t);
    const sub = Math.sin(2 * Math.PI * (60 * Math.exp(-t * 0.7) + 30) * t) * 1.1;
    d[i] = (screech * 0.25 + sub * 0.58) * env * (climax ? 0.92 : 0.72);
  }
  return buf;
}

export class ChaabiAudioPreview {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private droneSrc: AudioBufferSourceNode | null = null;
  private buffers: Partial<Record<NonNullable<ChaabiSfx> | 'drone', AudioBuffer>> = {};
  private muted = false;
  private voiceEnabled = true;

  public ensureContext() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(this.ctx.destination);
      this.streamDest = this.ctx.createMediaStreamDestination();
      this.master.connect(this.streamDest);

      // Build every SFX buffer so preview has zero missing sounds
      this.buffers.drone = makeDroneBuffer(this.ctx);
      this.buffers.whoosh = makeWhooshBuffer(this.ctx);
      this.buffers.clock_tick = makeClockTickBuffer(this.ctx);
      this.buffers.phone_static = makePhoneStaticBuffer(this.ctx);
      this.buffers.footsteps = makeFootstepsBuffer(this.ctx);
      this.buffers.bulb_buzz = makeBulbBuzzBuffer(this.ctx);
      this.buffers.light_flicker = makeLightFlickerBuffer(this.ctx);
      this.buffers.paper_rustle = makePaperRustleBuffer(this.ctx);
      this.buffers.brake_screech = makeBrakeScreechBuffer(this.ctx);
      this.buffers.door_slide = makeDoorSlideBuffer(this.ctx);
      this.buffers.door_bang = makeDoorBangBuffer(this.ctx);
      this.buffers.heartbeat_soft = makeHeartbeatBuffer(this.ctx, false);
      this.buffers.heartbeat_fast = makeHeartbeatBuffer(this.ctx, true);
      this.buffers.drone_swell = makeStingBuffer(this.ctx, false);
      this.buffers.eerie_sting = makeStingBuffer(this.ctx, false);
      this.buffers.climax_boom = makeStingBuffer(this.ctx, true);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public getAudioStream(): MediaStream | null {
    this.ensureContext();
    return this.streamDest?.stream ?? null;
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.04);
    }
    if (m) this.stopVoice();
  }

  public setVoiceEnabled(v: boolean) {
    this.voiceEnabled = v;
    if (!v) this.stopVoice();
  }

  public startDrone() {
    const ctx = this.ensureContext();
    if (!ctx || !this.master || !this.buffers.drone || this.droneSrc) return;
    const src = ctx.createBufferSource();
    src.buffer = this.buffers.drone;
    src.loop = true;
    const g = ctx.createGain();
    g.gain.value = 0.34;
    src.connect(g);
    g.connect(this.master);
    src.start();
    this.droneSrc = src;
  }

  public stopDrone() {
    if (this.droneSrc) {
      try {
        this.droneSrc.stop();
      } catch {
        // already stopped
      }
      this.droneSrc.disconnect();
      this.droneSrc = null;
    }
  }

  public playSfx(sfx: ChaabiSfx) {
    if (!sfx || this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    const buf = this.buffers[sfx];
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value =
      sfx === 'door_bang' || sfx === 'climax_boom'
        ? 0.78
        : sfx === 'brake_screech' || sfx === 'whoosh'
          ? 0.62
          : 0.52;
    src.connect(g);
    g.connect(this.master);
    src.start();
  }

  /**
   * Plays device TTS preview voice (not the final edge-tts MP4 voice).
   */
  public speakLine(text: string, speaker: ChaabiSpeaker) {
    if (!this.voiceEnabled || this.muted) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      const hi = voices.filter((v) => v.lang.toLowerCase().startsWith('hi'));
      if (hi.length > 0) {
        if (speaker === 'maa') {
          u.voice = hi.find((v) => /swara|female|kalpana|lekha/i.test(v.name)) ?? hi[0];
        } else {
          u.voice = hi.find((v) => /madhur|male|hemant/i.test(v.name)) ?? hi[0];
        }
      }
      const meta = CHAABI_SPEAKER_META[speaker];
      u.lang = 'hi-IN';
      u.rate = meta.webRate;
      u.pitch = meta.webPitch;
      window.speechSynthesis.speak(u);
    } catch {
      // Ignore speech synthesis errors
    }
  }

  public stopVoice() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  public stopAll() {
    this.stopDrone();
    this.stopVoice();
  }

  public dispose() {
    this.stopAll();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
