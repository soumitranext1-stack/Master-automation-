import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ChaabiAudioPreview } from '../chaabi/audioPreview';
import { Chaabi3DScene } from '../chaabi/scene3d';
import { findChaabiSegment, formatSec } from '../chaabi/timeline';
import {
  CHAABI_SPEAKER_META,
  ChaabiShot,
  ChaabiTimeline,
  SHOT_LABELS,
} from '../types/chaabi';

declare global {
  interface Window {
    __chaabiRender?: {
      ready: boolean;
      width: number;
      height: number;
      renderFrame: (shot: ChaabiShot, localProgress: number, globalTime: number) => void;
    };
  }
}

interface Chaabi3DStageProps {
  timeline: ChaabiTimeline;
  seekRequest: { time: number; seq: number } | null;
  onActiveIndexChange: (idx: number) => void;
}

function splitCaptionChunk(caption: string, localRatio: number): string {
  const words = caption.split(/\s+/).filter(Boolean);
  if (words.length <= 9 || caption.length <= 48) return caption;
  const mid = Math.ceil(words.length / 2);
  return localRatio < 0.52 ? words.slice(0, mid).join(' ') : words.slice(mid).join(' ');
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  baseY: number,
  maxWidth: number,
  lineHeight: number
) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);

  const startY = baseY - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((ln, idx) => {
    const y = startY + idx * lineHeight;
    ctx.strokeText(ln, cx, y);
    ctx.fillText(ln, cx, y);
  });
}

export const Chaabi3DStage: React.FC<Chaabi3DStageProps> = ({
  timeline,
  seekRequest,
  onActiveIndexChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<Chaabi3DScene | null>(null);
  const audioRef = useRef<ChaabiAudioPreview | null>(null);
  const frameIdRef = useRef<number>(0);
  const lastWallRef = useRef<number>(0);
  const currentTimeRef = useRef<number>(0);
  const activeIdxRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const lastSfxIdxRef = useRef<number>(-1);
  const lastSpokenIdxRef = useRef<number>(-1);
  const lastBreathKeyRef = useRef<string>('');
  const screamFiredRef = useRef<boolean>(false);
  const cancelRecordRef = useRef<boolean>(false);
  const recorderRef = useRef<MediaRecorder | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [activeIdx, setActiveIdx] = useState(0);
  const [muted, setMuted] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [recordProgress, setRecordProgress] = useState<number | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);

  const isRenderMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('render') === '1';

  const drawAtTime = (t: number) => {
    const sc = sceneRef.current;
    if (!sc) return;
    const clamped = Math.max(0, Math.min(timeline.totalDuration, t));
    const si = findChaabiSegment(timeline, clamped);
    const seg = timeline.segments[si];
    const span = Math.max(0.1, seg.shotEnd - seg.shotStart);
    const localProgress = Math.max(0, Math.min(1, (clamped - seg.shotStart) / span));
    sc.renderFrame(seg.shot, localProgress, clamped);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const w = isRenderMode ? 720 : 540;
    const h = isRenderMode ? 1280 : 960;
    canvas.width = w;
    canvas.height = h;

    const sc = new Chaabi3DScene(canvas, w, h, isRenderMode);
    sceneRef.current = sc;

    if (!isRenderMode) {
      audioRef.current = new ChaabiAudioPreview();
    }

    // Expose deterministic frame hook for headless Playwright MP4 rendering
    window.__chaabiRender = {
      ready: true,
      width: w,
      height: h,
      renderFrame: (shot, localProgress, globalTime) => {
        sc.renderFrame(shot, localProgress, globalTime);
      },
    };

    drawAtTime(isRenderMode ? 0 : 1.5);

    return () => {
      cancelRecordRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      cancelAnimationFrame(frameIdRef.current);
      window.clearTimeout(frameIdRef.current);
      delete window.__chaabiRender;
      audioRef.current?.dispose();
      sc.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    audioRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    audioRef.current?.setVoiceEnabled(voiceEnabled);
  }, [voiceEnabled]);

  useEffect(() => {
    if (!seekRequest || isRenderMode || recordProgress !== null) return;
    const clamped = Math.max(0, Math.min(timeline.totalDuration, seekRequest.time));
    currentTimeRef.current = clamped;
    setCurrentTime(clamped);
    const si = findChaabiSegment(timeline, clamped);
    activeIdxRef.current = si;
    setActiveIdx(si);
    onActiveIndexChange(si);
    lastSfxIdxRef.current = -1;
    lastSpokenIdxRef.current = -1;
    lastBreathKeyRef.current = '';
    screamFiredRef.current = false;
    audioRef.current?.stopVoice();
    drawAtTime(clamped);

    if (isPlayingRef.current) {
      const seg = timeline.segments[si];
      if (seg) {
        if (seg.sfx) audioRef.current?.playSfx(seg.sfx);
        audioRef.current?.speakLine(seg.tts, seg.speaker);
        lastSfxIdxRef.current = si;
        lastSpokenIdxRef.current = si;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seekRequest]);

  // Software-WebGL-safe playback loop (afterDraw pacing)
  useEffect(() => {
    if (isRenderMode || !isPlaying || recordProgress !== null) return;
    const sc = sceneRef.current;
    if (!sc) return;

    const afterDraw = (cb: () => void) => {
      const gl = sc.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (!isPlayingRef.current) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameIdRef.current = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameIdRef.current = window.setTimeout(cb, 80);
          }
        };
        frameIdRef.current = window.setTimeout(poll, 5);
      } else {
        frameIdRef.current = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (!isPlayingRef.current) return;
      const now = performance.now();
      if (lastWallRef.current === 0) lastWallRef.current = now;
      const dt = Math.min(0.2, (now - lastWallRef.current) / 1000);
      lastWallRef.current = now;

      let nextT = currentTimeRef.current + dt;
      if (nextT >= timeline.totalDuration) {
        nextT = timeline.totalDuration;
        currentTimeRef.current = nextT;
        setCurrentTime(nextT);
        drawAtTime(nextT);
        isPlayingRef.current = false;
        setIsPlaying(false);
        audioRef.current?.stopAll();
        return;
      }

      currentTimeRef.current = nextT;
      setCurrentTime(nextT);

      const si = findChaabiSegment(timeline, nextT);
      if (si !== activeIdxRef.current) {
        activeIdxRef.current = si;
        setActiveIdx(si);
        onActiveIndexChange(si);
      }

      const seg = timeline.segments[si];
      if (seg && nextT >= seg.start && nextT <= seg.end) {
        if (seg.sfx && lastSfxIdxRef.current !== si) {
          lastSfxIdxRef.current = si;
          audioRef.current?.playSfx(seg.sfx);
        }
        if (lastSpokenIdxRef.current !== si) {
          lastSpokenIdxRef.current = si;
          audioRef.current?.speakLine(seg.tts, seg.speaker);
        }
      }

      if (seg) {
        if (seg.gap_after >= 1.4 && nextT >= seg.end + 0.02) {
          const key = `gap-${si}`;
          if (lastBreathKeyRef.current !== key) {
            lastBreathKeyRef.current = key;
            audioRef.current?.playCue('breath', 0.9);
          }
        }
        if (
          (seg.shot === 'girl_feet' || seg.shot === 'girl_closeup') &&
          nextT >= Math.max(0, seg.start - 0.4)
        ) {
          const key = `pre-${si}`;
          if (lastBreathKeyRef.current !== key) {
            lastBreathKeyRef.current = key;
            audioRef.current?.playCue('breath_panic', 0.72);
          }
        }
        if (si === timeline.segments.length - 1) {
          const lungeAt = seg.shotStart + 0.69 * (seg.shotEnd - seg.shotStart);
          if (nextT >= lungeAt && !screamFiredRef.current) {
            screamFiredRef.current = true;
            audioRef.current?.playCue('scream', 0.82);
          }
        }
      }

      drawAtTime(nextT);

      if (sc.isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameIdRef.current = requestAnimationFrame(tick);
      }
    };

    lastWallRef.current = 0;
    audioRef.current?.startDrone();
    frameIdRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frameIdRef.current);
      window.clearTimeout(frameIdRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, isRenderMode, recordProgress, timeline]);

  const togglePlay = () => {
    if (recordProgress !== null) return;
    if (isPlayingRef.current) {
      isPlayingRef.current = false;
      setIsPlaying(false);
      audioRef.current?.stopAll();
      return;
    }
    audioRef.current?.ensureContext();
    if (currentTimeRef.current >= timeline.totalDuration - 0.15) {
      currentTimeRef.current = 0;
      setCurrentTime(0);
      lastSfxIdxRef.current = -1;
      lastSpokenIdxRef.current = -1;
      lastBreathKeyRef.current = '';
      screamFiredRef.current = false;
    }
    isPlayingRef.current = true;
    setIsPlaying(true);
  };

  const handleRestart = () => {
    if (recordProgress !== null) return;
    audioRef.current?.stopVoice();
    currentTimeRef.current = 0;
    setCurrentTime(0);
    activeIdxRef.current = 0;
    setActiveIdx(0);
    onActiveIndexChange(0);
    lastSfxIdxRef.current = -1;
    lastSpokenIdxRef.current = -1;
    lastBreathKeyRef.current = '';
    screamFiredRef.current = false;
    drawAtTime(0);
    if (!isPlayingRef.current) {
      audioRef.current?.ensureContext();
      isPlayingRef.current = true;
      setIsPlaying(true);
    }
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (recordProgress !== null) return;
    const t = parseFloat(e.target.value);
    currentTimeRef.current = t;
    setCurrentTime(t);
    const si = findChaabiSegment(timeline, t);
    activeIdxRef.current = si;
    setActiveIdx(si);
    onActiveIndexChange(si);
    lastSfxIdxRef.current = -1;
    lastSpokenIdxRef.current = -1;
    lastBreathKeyRef.current = '';
    screamFiredRef.current = false;
    audioRef.current?.stopVoice();
    drawAtTime(t);
  };

  const handleCancelSample = () => {
    cancelRecordRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    audioRef.current?.stopAll();
    setRecordProgress(null);
  };

  /**
   * Composites 3D WebGL canvas + Hinglish captions onto a 9:16 recording canvas
   * with Web Audio SFX + drone via MediaStreamDestination, saved as .webm.
   */
  const handleDownloadSample = async () => {
    if (recordProgress !== null) return;
    const webglCanvas = canvasRef.current;
    const audio = audioRef.current;
    if (!webglCanvas || !audio || typeof MediaRecorder === 'undefined') {
      setRecordError('MediaRecorder is unavailable in this browser.');
      return;
    }

    setRecordError(null);
    cancelRecordRef.current = false;
    isPlayingRef.current = false;
    setIsPlaying(false);
    audio.stopAll();
    setRecordProgress(0);

    try {
      const recW = 540;
      const recH = 960;
      const recCanvas = document.createElement('canvas');
      recCanvas.width = recW;
      recCanvas.height = recH;
      const rCtx = recCanvas.getContext('2d')!;

      audio.ensureContext();
      await audio.waitForRealSfx();
      audio.setMuted(false);
      audio.startDrone();

      const videoStream = recCanvas.captureStream(24);
      const audioStream = audio.getAudioStream();
      const tracks = [
        ...videoStream.getVideoTracks(),
        ...(audioStream ? audioStream.getAudioTracks() : []),
      ];
      const combined = new MediaStream(tracks);

      const candidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ];
      const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
      const recorder = mimeType
        ? new MediaRecorder(combined, { mimeType, videoBitsPerSecond: 2_800_000 })
        : new MediaRecorder(combined);
      recorderRef.current = recorder;

      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const donePromise = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
        recorder.onerror = () => reject(new Error('Sample recording failed.'));
      });

      recorder.start(250);

      const total = timeline.totalDuration;
      const startWall = performance.now();
      let lastSfx = -1;
      let lastBreathKey = '';
      let screamFired = false;

      await new Promise<void>((resolve) => {
        const step = () => {
          if (cancelRecordRef.current) {
            resolve();
            return;
          }
          const elapsed = (performance.now() - startWall) / 1000;
          const t = Math.min(total, elapsed);
          const si = findChaabiSegment(timeline, t);
          const seg = timeline.segments[si];

          if (seg.sfx && t >= seg.start && lastSfx !== si) {
            lastSfx = si;
            audio.playSfx(seg.sfx);
          }
          if (seg.gap_after >= 1.4 && t >= seg.end + 0.02) {
            const key = `gap-${si}`;
            if (lastBreathKey !== key) {
              lastBreathKey = key;
              audio.playCue('breath', 0.9);
            }
          }
          if (
            (seg.shot === 'girl_feet' || seg.shot === 'girl_closeup') &&
            t >= Math.max(0, seg.start - 0.4)
          ) {
            const key = `pre-${si}`;
            if (lastBreathKey !== key) {
              lastBreathKey = key;
              audio.playCue('breath_panic', 0.72);
            }
          }
          if (si === timeline.segments.length - 1) {
            const lungeAt = seg.shotStart + 0.69 * (seg.shotEnd - seg.shotStart);
            if (t >= lungeAt && !screamFired) {
              screamFired = true;
              audio.playCue('scream', 0.82);
            }
          }

          // Render 3D scene and composite onto recording canvas
          drawAtTime(t);
          rCtx.drawImage(webglCanvas, 0, 0, recW, recH);

          // Top subtle watermark
          rCtx.save();
          rCtx.textAlign = 'center';
          rCtx.textBaseline = 'middle';
          rCtx.font = '700 18px system-ui, sans-serif';
          rCtx.fillStyle = 'rgba(220,232,250,0.75)';
          rCtx.strokeStyle = 'rgba(5,7,13,0.85)';
          rCtx.lineWidth = 4;
          rCtx.strokeText(`${timeline.story.title}  •  3D HORROR`, recW / 2, 54);
          rCtx.fillText(`${timeline.story.title}  •  3D HORROR`, recW / 2, 54);

          // Title card at start
          if (t < 3.6) {
            const alpha = Math.min(1, t / 0.35) * Math.min(1, (3.6 - t) / 0.6);
            rCtx.globalAlpha = Math.max(0, alpha);
            rCtx.font = '800 42px system-ui, sans-serif';
            rCtx.fillStyle = '#ffffff';
            rCtx.lineWidth = 7;
            rCtx.strokeText(timeline.story.title, recW / 2, 128);
            rCtx.fillText(timeline.story.title, recW / 2, 128);
            rCtx.font = 'italic 500 18px system-ui, sans-serif';
            rCtx.fillStyle = '#dbe4f5';
            rCtx.lineWidth = 4;
            rCtx.strokeText(timeline.story.subtitle, recW / 2, 170);
            rCtx.fillText(timeline.story.subtitle, recW / 2, 170);
            rCtx.globalAlpha = 1;
          }

          // Hinglish caption overlay
          if (t >= seg.start && t <= seg.end) {
            const ratio = (t - seg.start) / Math.max(0.1, seg.duration);
            const text = splitCaptionChunk(seg.caption, ratio);
            const meta = CHAABI_SPEAKER_META[seg.speaker];
            if (meta.label) {
              rCtx.font = '700 18px system-ui, sans-serif';
              rCtx.fillStyle = meta.tagColor;
              rCtx.lineWidth = 5;
              rCtx.strokeText(meta.label, recW / 2, recH - 220);
              rCtx.fillText(meta.label, recW / 2, recH - 220);
            }
            rCtx.font = `${seg.speaker === 'whisper' ? 'italic 800 30px' : '700 26px'} system-ui, sans-serif`;
            rCtx.fillStyle = meta.captionColor;
            rCtx.lineWidth = 6;
            rCtx.lineJoin = 'round';
            drawWrappedText(rCtx, text, recW / 2, recH - 145, recW - 76, 36);
          }
          rCtx.restore();

          currentTimeRef.current = t;
          setCurrentTime(t);
          setActiveIdx(si);
          onActiveIndexChange(si);
          setRecordProgress(Math.min(99, Math.round((t / total) * 100)));

          if (elapsed >= total) {
            resolve();
            return;
          }
          window.setTimeout(step, 1000 / 24);
        };
        step();
      });

      audio.stopAll();
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      const blob = await donePromise;
      if (!cancelRecordRef.current && blob.size > 0) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${timeline.story.id}_sample.webm`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
      setRecordProgress(null);
      audio.setMuted(muted);
    } catch (err) {
      audio.stopAll();
      audio.setMuted(muted);
      setRecordError(err instanceof Error ? err.message : 'Sample export failed.');
      setRecordProgress(null);
    } finally {
      recorderRef.current = null;
    }
  };

  if (isRenderMode) {
    return (
      <div className="w-[720px] h-[1280px] overflow-hidden bg-black">
        <canvas ref={canvasRef} className="w-[720px] h-[1280px] block" />
      </div>
    );
  }

  const seg = timeline.segments[activeIdx];
  const spMeta = seg ? CHAABI_SPEAKER_META[seg.speaker] : null;
  const lineVisible = seg && currentTime >= seg.start && currentTime <= seg.end;
  const lineRatio = lineVisible ? (currentTime - seg.start) / Math.max(0.1, seg.duration) : 0;
  const captionText = lineVisible ? splitCaptionChunk(seg.caption, lineRatio) : '';
  const showTitle = currentTime < 3.6;
  const pct = timeline.totalDuration > 0 ? (currentTime / timeline.totalDuration) * 100 : 0;

  return (
    <div className="flex flex-col items-center gap-3.5 w-full max-w-[400px] mx-auto">
      {/* 9:16 3D WebGL Viewport (zero backdrop-filter over WebGL) */}
      <div className="relative w-full aspect-[9/16] rounded-2xl overflow-hidden bg-[#04060b] border border-[#1e2940] shadow-[0_24px_80px_-20px_rgba(0,0,0,0.95)]">
        <canvas
          ref={canvasRef}
          onClick={togglePlay}
          className="w-full h-full block cursor-pointer"
        />

        <div className="pointer-events-none absolute top-4 left-4 right-4 flex items-center justify-between text-[11px] font-semibold tracking-wider text-slate-200/80">
          <span className="px-2 py-0.5 rounded bg-[rgba(5,7,13,0.75)] border border-white/10">
            {timeline.story.title} • 3D
          </span>
          <span className="px-2 py-0.5 rounded bg-[rgba(5,7,13,0.75)] border border-white/10 font-mono">
            {formatSec(currentTime)} / {formatSec(timeline.totalDuration)}
          </span>
        </div>

        {showTitle && (
          <div className="pointer-events-none absolute inset-x-6 top-16 text-center">
            <p className="text-3xl font-extrabold tracking-[0.18em] text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.95)]">
              {timeline.story.title}
            </p>
            <p className="text-xs text-slate-200/90 mt-1 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
              {timeline.story.subtitle}
            </p>
          </div>
        )}

        {captionText && spMeta && (
          <div className="pointer-events-none absolute inset-x-5 bottom-12 text-center space-y-1.5">
            {spMeta.label && (
              <div
                className="inline-block px-2 py-0.5 rounded bg-[rgba(5,7,13,0.88)] border border-white/10 text-[10px] font-bold tracking-[0.18em]"
                style={{ color: spMeta.tagColor }}
              >
                {spMeta.label}
              </div>
            )}
            <p
              className="text-[17px] leading-snug font-bold px-2.5 py-1.5 rounded-lg bg-[rgba(5,7,13,0.8)]"
              style={{
                color: spMeta.captionColor,
                textShadow: '0 2px 10px rgba(0,0,0,0.95)',
              }}
            >
              {captionText}
            </p>
          </div>
        )}

        {seg && (
          <div className="pointer-events-none absolute bottom-3 left-3 text-[10px] font-medium px-2 py-0.5 rounded bg-[rgba(5,7,13,0.84)] border border-white/10 text-slate-300">
            {SHOT_LABELS[seg.shot]}
          </div>
        )}

        {!isPlaying && recordProgress === null && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label="Play 3D preview"
            className="absolute inset-0 flex items-center justify-center bg-black/15 hover:bg-black/25 transition-colors cursor-pointer"
          >
            <span className="w-16 h-16 rounded-full bg-[rgba(7,11,22,0.88)] border border-white/20 flex items-center justify-center text-white shadow-xl">
              <Play className="w-7 h-7 ml-1 fill-white" />
            </span>
          </button>
        )}

        {recordProgress !== null && (
          <div className="absolute inset-0 bg-[rgba(5,7,13,0.78)] flex flex-col items-center justify-center gap-3 px-6 text-center">
            <Loader2 className="w-8 h-8 text-[#ee4c56] animate-spin" />
            <p className="text-sm font-semibold text-white">
              Recording Sample ({recordProgress}%)
            </p>
            <div className="w-full max-w-[220px] h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-[#ee4c56] transition-all duration-150"
                style={{ width: `${recordProgress}%` }}
              />
            </div>
            <button
              type="button"
              onClick={handleCancelSample}
              className="mt-1 h-8 px-3 rounded-lg bg-[#2a1519] border border-[#5f2329] text-xs font-medium text-[#ff8a92] flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Control Dock */}
      <div className="w-full rounded-xl bg-[#0b101d] border border-[#1d273d] p-3 space-y-2.5">
        <div className="relative pt-1">
          <div className="relative h-2 rounded-full bg-[#172034] overflow-hidden flex">
            {timeline.segments.map((s, i) => {
              const wPct = ((s.shotEnd - s.shotStart) / timeline.totalDuration) * 100;
              return (
                <div
                  key={s.id}
                  style={{ width: `${wPct}%` }}
                  className={`h-full border-r border-[#0b101d] last:border-r-0 ${
                    i === activeIdx ? 'bg-[#ee4c56]/40' : 'bg-[#22304d]'
                  }`}
                />
              );
            })}
            <div
              className="absolute inset-y-0 left-0 bg-[#ee4c56] pointer-events-none"
              style={{ width: `${pct}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={timeline.totalDuration}
            step={0.05}
            value={currentTime}
            onChange={handleScrub}
            disabled={recordProgress !== null}
            aria-label="Timeline scrubber"
            className="absolute inset-0 w-full h-4 -top-1 opacity-0 cursor-pointer disabled:cursor-not-allowed"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlay}
              disabled={recordProgress !== null}
              className="h-9 px-3.5 rounded-lg bg-[#ee4c56] hover:bg-[#dc3c46] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5 fill-white" /> : <Play className="w-3.5 h-3.5 fill-white" />}
              {isPlaying ? 'Pause' : 'Play 3D'}
            </button>
            <button
              type="button"
              onClick={handleRestart}
              disabled={recordProgress !== null}
              title="Restart"
              className="h-9 w-9 rounded-lg bg-[#141c2f] hover:bg-[#1d2842] disabled:opacity-50 border border-[#24314e] text-slate-300 flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              title={muted ? 'Unmute preview audio' : 'Mute preview audio'}
              className={`h-9 w-9 rounded-lg border flex items-center justify-center cursor-pointer ${
                muted
                  ? 'bg-[#2a1519] border-[#5f2329] text-[#ff8a92]'
                  : 'bg-[#141c2f] border-[#24314e] text-slate-300 hover:bg-[#1d2842]'
              }`}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setVoiceEnabled((v) => !v)}
              title={voiceEnabled ? 'Disable device voice' : 'Enable device voice'}
              className={`h-9 px-2.5 rounded-lg border flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
                voiceEnabled
                  ? 'bg-[#141c2f] border-[#24314e] text-[#7dd3fc] hover:bg-[#1d2842]'
                  : 'bg-[#181e2c] border-[#27324b] text-slate-500'
              }`}
            >
              {voiceEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              <span>Voice</span>
            </button>
          </div>
        </div>

        <p className="text-[11px] text-slate-400">
          Preview voice: <strong className="text-slate-200">device voice, not the final MP4 voice</strong>.
        </p>

        {/* Download sample video (.webm) button with cancel + note */}
        <div className="space-y-1.5 pt-1 border-t border-[#182238]">
          {recordProgress === null ? (
            <button
              type="button"
              onClick={handleDownloadSample}
              className="w-full h-9 rounded-lg bg-[#141d31] hover:bg-[#1c2844] border border-[#2a3b5f] text-slate-100 text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#ee4c56]" />
              Download sample video (.webm)
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCancelSample}
              className="w-full h-9 rounded-lg bg-[#2a1519] hover:bg-[#3a1b20] border border-[#5f2329] text-[#ff8a92] text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Cancel recording ({recordProgress}%)
            </button>
          )}
          <p className="text-[10.5px] text-slate-500 text-center">
            Note: Device TTS voice is not included in this sample (.webm has 3D visuals, captions, SFX &amp; drone).
          </p>
          {recordError && (
            <p className="text-xs text-[#ff8a92] bg-[#2a1519] border border-[#5f2329] rounded-lg px-2.5 py-1.5">
              {recordError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
