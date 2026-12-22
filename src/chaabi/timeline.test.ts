import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildChaabiTimeline, estimateHindiDuration, findChaabiSegment, formatSec } from './timeline';
import type { ChaabiStory } from '../types/chaabi';

const story = JSON.parse(fs.readFileSync('chaabi_story.json', 'utf8')) as ChaabiStory;

test('Aakhiri Train story fits inside 75-90s target duration', () => {
  const tl = buildChaabiTimeline(story);
  assert.ok(tl.totalDuration >= 75, `Expected >= 75s, got ${tl.totalDuration.toFixed(2)}s`);
  assert.ok(tl.totalDuration <= 90, `Expected <= 90s, got ${tl.totalDuration.toFixed(2)}s`);
  assert.equal(tl.segments.length, story.lines.length);
});

test('timeline segments are continuous and strictly monotonic', () => {
  const tl = buildChaabiTimeline(story);
  assert.equal(tl.segments[0].shotStart, 0);
  for (let i = 0; i < tl.segments.length; i++) {
    const seg = tl.segments[i];
    assert.ok(seg.end > seg.start, `Segment ${seg.id} end must exceed start`);
    assert.ok(seg.shotEnd > seg.shotStart, `Segment ${seg.id} shotEnd must exceed shotStart`);
    if (i > 0) {
      assert.equal(seg.shotStart, tl.segments[i - 1].shotEnd, `Shot gap at segment ${seg.id}`);
    }
  }
  assert.equal(tl.segments[tl.segments.length - 1].shotEnd, tl.totalDuration);
});

test('findChaabiSegment and formatSec behave accurately', () => {
  const tl = buildChaabiTimeline(story);
  assert.equal(findChaabiSegment(tl, 0), 0);
  assert.equal(findChaabiSegment(tl, tl.totalDuration + 5), tl.segments.length - 1);
  assert.equal(formatSec(0), '0:00');
  assert.equal(formatSec(79.9), '1:19');
  assert.ok(estimateHindiDuration('अगला स्टेशन… कभी नहीं आएगा।', 'whisper') > estimateHindiDuration('अगला स्टेशन… कभी नहीं आएगा।', 'protagonist'));
});
