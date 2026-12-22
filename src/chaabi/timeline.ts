import { ChaabiStory, ChaabiTimeline, ChaabiSegment } from '../types/chaabi';

/**
 * Calibrated duration estimator tuned to real edge-tts Hindi output
 * (including slower horror rates: narrator -8%, maa -14%, whisper -22%)
 * after silence trimming so preview timing matches the final MP4 timeline.
 */
export function estimateHindiDuration(text: string, speaker: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const pauses = (text.match(/[।?!…—,]/g) || []).length;

  // Fitted to real silence-trimmed GitHub Actions edge-tts durations + horror rate offsets
  const rateFactor =
    speaker === 'whisper'
      ? 1.24
      : speaker === 'watchman'
        ? 1.0
        : speaker === 'maa'
          ? 1.14
          : speaker === 'narrator'
            ? 1.07
            : 0.98;

  const base = words * 0.36 + pauses * 0.52;
  return Math.max(2.1, Math.min(8.2, base * rateFactor));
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
