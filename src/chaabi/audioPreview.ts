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

function applyBandpass(samples: Float32Array, freq: number, q: number): Float32Array {
  const w0 = (2 * Math.PI * freq) / SR;
  const alpha = Math.sin(w0) / (2 * Math.max(0.2, q));
  const a0 = 1 + alpha;
  const b0 = alpha / a0;
  const b2 = -alpha / a0;
  const a1 = (-2 * Math.cos(w0)) / a0;
  const a2 = (1 - alpha) / a0;
  const out = new Float32Array(samples.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < samples.length; i++) {
    const x0 = samples[i];
    const y0 = b0 * x0 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    out[i] = y0;
  }
  return out;
}

function makeDoorBangBuffer(ctx: AudioContext): AudioBuffer {
  const dur = 1.65;
  const len = Math.floor(dur * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  const rand = seededNoise(79);
  for (const [start, amp] of [[0.04, 1.0], [0.34, 0.92], [0.68, 1.08], [1.04, 0.96]] as const) {
    const s0 = Math.floor(start * SR);
    for (let k = 0; k < Math.floor(0.28 * SR); k++) {
      const i = s0 + k;
      if (i >= len) break;
      const t = k / SR;
      const freq = 104 * Math.exp(-t * 17) + 36;
      const body = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 21);
      const rattle = Math.sin(2 * Math.PI * (240 + Math.sin(t * 75) * 35) * t) * Math.exp(-t * 28) * 0.32;
      const crack = rand() * Math.exp(-t * 120) * 0.72;
      d[i] += Math.tanh((body * 1.1 + rattle + crack) * 1.3) * amp * 0.85;
    }
  }
  return buf;
}

function makeHeartbeatBuffer(ctx: AudioContext, fast: boolean): AudioBuffer {
  const dur = fast ? 2.4 : 3.2;
  const len = Math.floor(dur * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  const rand = seededNoise(fast ? 101 : 97);
  const cycles: Array<[number, number]> = fast
    ? [[0.04, 1.0], [0.64, 1.05], [1.18, 1.12], [1.68, 1.18]]
    : [[0.06, 0.96], [1.14, 1.02], [2.22, 1.08]];
  const gap = fast ? 0.165 : 0.25;

  for (const [cStart, gain] of cycles) {
    for (const [isDub, offset, baseF, amp] of [
      [false, 0, 62, 0.92],
      [true, gap, 76, 1.12],
    ] as const) {
      const s0 = Math.floor((cStart + offset) * SR);
      const beatLen = Math.floor(0.32 * SR);
      let lp = 0;
      let lp2 = 0;
      let ph = 0;
      for (let k = 0; k < beatLen; k++) {
        const i = s0 + k;
        if (i >= len) break;
        const t = k / SR;
        const atk = Math.min(1, t / (isDub ? 0.011 : 0.018));
        const env = atk * Math.exp(-t * (isDub ? 15.5 : 12.5));
        const freq = baseF * Math.exp(-t * 14) + (isDub ? 34 : 29);
        ph += (2 * Math.PI * freq) / SR;
        const sub = Math.sin(ph) * 0.85 + Math.sin(ph * 2) * 0.32;
        lp = lp * 0.91 + rand() * 0.09;
        lp2 = lp2 * 0.88 + lp * 0.12;
        const valve = lp2 * Math.exp(-t * 24) * 2.8;
        d[i] += Math.tanh((sub + valve) * 1.45) * env * amp * gain * 0.82;
      }
    }
  }
  for (let i = 0; i < len; i++) {
    d[i] = Math.tanh(d[i] * 1.15) * 0.95;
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

/**
 * Close-mic terrified human breathing: tense trembling inhale, silence hold, raspy exhale.
 */
function makeBreathBuffer(ctx: AudioContext): AudioBuffer {
  const dur = 2.35;
  const len = Math.floor(dur * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  const rand = seededNoise(13);
  const raw = new Float32Array(len);
  for (let i = 0; i < len; i++) raw[i] = rand();

  const chest = applyBandpass(raw, 330, 2.2);
  const mouth = applyBandpass(raw, 1120, 1.9);
  const air = applyBandpass(raw, 2650, 1.5);

  for (let i = 0; i < len; i++) {
    const t = i / SR;
    if (t < 0.88) {
      const p = t / 0.88;
      const env = Math.sin(Math.PI * p) ** 1.3 * (0.72 + 0.28 * Math.sin(t * 36) ** 2);
      const sig = chest[i] * 0.65 + mouth[i] * 1.45 + air[i] * 0.95;
      d[i] = Math.tanh(sig * env * 4.2) * 0.88;
    } else if (t < 1.14) {
      d[i] = 0;
    } else {
      const p = (t - 1.14) / (dur - 1.14);
      const tremor = 0.82 + 0.18 * Math.sin(t * 48);
      const env = Math.min(1, p / 0.12) * Math.exp(-p * 2.15) * tremor;
      const sig = chest[i] * 1.9 + mouth[i] * 1.25 + air[i] * 0.45;
      d[i] = Math.tanh(sig * env * 4.8) * 0.94;
    }
  }
  return buf;
}

/**
 * Sharp layered horror shriek with sub-drop impact synced to climax lunge.
 */
function makeScreamBuffer(ctx: AudioContext): AudioBuffer {
  const dur = 1.35;
  const len = Math.floor(dur * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  const rand = seededNoise(5);
  let ph = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    ph += (860 + 780 * Math.min(1, t * 7) + 110 * Math.sin(t * 175)) / SR;
    const saw =
      ((2 * ((ph * 1.0) % 1) - 1) +
        (2 * ((ph * 1.06) % 1) - 1) +
        (2 * ((ph * 1.49) % 1) - 1)) /
      3;
    const sub = Math.sin(2 * Math.PI * (95 * Math.exp(-t * 4.5) + 32) * t) * 0.55;
    const env = Math.min(1, t / 0.008) * Math.exp(-t * 2.2);
    d[i] = Math.tanh((saw * 0.72 + rand() * 0.28 + sub) * env * 1.4) * 0.92;
  }
  return buf;
}

export type ChaabiAudioCue = 'breath' | 'breath_panic' | 'scream';

const REAL_SFX_KEYS: ReadonlyArray<NonNullable<ChaabiSfx> | ChaabiAudioCue> = [
  'heartbeat_soft',
  'heartbeat_fast',
  'breath',
  'breath_panic',
  'door_bang',
  'whoosh',
  'climax_boom',
  'scream',
  'drone_swell',
];

export class ChaabiAudioPreview {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private droneSrc: AudioBufferSourceNode | null = null;
  private buffers: Partial<Record<NonNullable<ChaabiSfx> | 'drone' | ChaabiAudioCue, AudioBuffer>> = {};
  private realSfxPromise: Promise<void> | null = null;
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
      this.buffers.breath = makeBreathBuffer(this.ctx);
      this.buffers.breath_panic = makeBreathBuffer(this.ctx);
      this.buffers.scream = makeScreamBuffer(this.ctx);

      this.realSfxPromise = this.preloadRealSfx(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private async preloadRealSfx(ctx: AudioContext): Promise<void> {
    await Promise.all(
      REAL_SFX_KEYS.map(async (key) => {
        try {
          const res = await fetch(`/sfx/${key}.mp3`);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          this.buffers[key] = decoded;
        } catch {
          // Keep synthesized fallback buffer if fetch or decode fails
        }
      })
    );
  }

  public async waitForRealSfx(timeoutMs = 2500): Promise<void> {
    this.ensureContext();
    if (!this.realSfxPromise) return;
    await Promise.race([
      this.realSfxPromise,
      new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
    ]);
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
      sfx === 'door_bang'
        ? 0.78
        : sfx === 'climax_boom'
          ? 0.92
          : sfx === 'heartbeat_fast'
            ? 0.82
            : sfx === 'heartbeat_soft'
              ? 0.72
              : sfx === 'drone_swell'
                ? 0.62
                : sfx === 'brake_screech' || sfx === 'whoosh'
                  ? 0.66
                  : 0.54;
    src.connect(g);
    g.connect(this.master);
    src.start();
  }

  public playCue(cue: ChaabiAudioCue, gain = 0.72) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    const buf = this.buffers[cue];
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = gain;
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
