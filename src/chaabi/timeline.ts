import { ChaabiStory, ChaabiTimeline, ChaabiSegment } from '../types/chaabi';

/**
 * Calibrated duration estimator tuned to real edge-tts Hindi output
 * after leading/trailing silence trimming so preview timing closely
 * matches the final MP4 timeline (75-90s).
 */
export function estimateHindiDuration(text: string, speaker: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const nonSpaceChars = text.replace(/\s+/g, '').length;
  const pauses = (text.match(/[।?!…—]/g) || []).length * 0.2;

  // Empirically calibrated for silence-trimmed hi-IN-MadhurNeural / hi-IN-SwaraNeural natural rates
  const rateFactor =
    speaker === 'whisper'
      ? 1.2
      : speaker === 'watchman'
        ? 1.04
        : speaker === 'maa'
          ? 1.01
          : speaker === 'narrator'
            ? 1.02
            : 0.99;

  const base = words * 0.28 + nonSpaceChars * 0.01 + pauses;
  return Math.max(1.75, Math.min(6.8, base * rateFactor));
}

export function buildChaabiTimeline(story: ChaabiStory, customDurations?: number[]): ChaabiTimeline {
  const segments: ChaabiSegment[] = [];
  let cursor = story.lead_in_sec;

  story.lines.forEach((line, index) => {
    const duration =
      customDurations && customDurations[index] > 0.4
        ? customDurations[index]
        : estimateHindiDuration(line.tts, line.speaker);
    const start = cursor;
    const end = start + duration;
    cursor = end + line.gap_after;
    segments.push({
      ...line,
      index,
      start,
      end,
      shotStart: 0,
      shotEnd: 0,
      duration,
    });
  });

  const totalDuration = cursor + story.tail_out_sec;
  for (let i = 0; i < segments.length; i++) {
    segments[i].shotStart = i === 0 ? 0 : (segments[i - 1].end + segments[i].start) / 2;
    segments[i].shotEnd = i === segments.length - 1 ? totalDuration : (segments[i].end + segments[i + 1].start) / 2;
  }

  return { story, segments, totalDuration };
}

export function findChaabiSegment(timeline: ChaabiTimeline, t: number): number {
  for (let i = 0; i < timeline.segments.length; i++) {
    if (t < timeline.segments[i].shotEnd) return i;
  }
  return Math.max(0, timeline.segments.length - 1);
}

export function formatSec(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${r.toString().padStart(2, '0')}`;
}
