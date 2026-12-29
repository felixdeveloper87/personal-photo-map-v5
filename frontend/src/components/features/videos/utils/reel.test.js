import test from 'node:test';
import assert from 'node:assert/strict';
import { faceBounds, measurePhoto } from './photoAnalysis.js';
import { framing, createRenderer } from './reelRenderer.js';
import { detectPeaks, analyzeRhythm, audioAt, loopDuration, soundtrack } from '../../../../services/video/audioProcessor.js';
import { highlightLimit, planEdit, selectPhotos, styles } from './reel.js';

test('chronological selection keeps the original photo with its metadata', () => {
  const photos = [
    { year: 2025, fileName: '2025_10_01.jpg' },
    { year: 2024, fileName: '20241201.jpg' },
    { year: 2025, fileName: '2025-02-12.jpg' },
  ];
  assert.deepEqual(selectPhotos(photos), [photos[1], photos[2], photos[0]]);
  assert.equal(photos[0].year, 2025);
});

test('highlights span the collection without duplication and can be disabled', () => {
  const photos = Array.from({ length: 101 }, (_, id) => ({ id }));
  const result = selectPhotos(photos);
  assert.equal(new Set(result).size, highlightLimit);
  assert.equal(result[0], photos[0]);
  assert.equal(result.at(-1), photos.at(-1));
  assert.deepEqual(selectPhotos(photos, true), photos);
});

test('audio attacks shift cuts locally without extending the edit', () => {
  const data = new Float32Array(3000);
  data.fill(0.8, 1580, 1620);
  const buffer = { sampleRate: 1000, duration: 3, getChannelData: () => data };
  const peaks = detectPeaks(buffer);
  assert.deepEqual(peaks, [1.58]);
  const photos = [{}, {}, {}];
  const shots = planEdit(photos, 'flow', { buffer, peaks });
  assert.equal(shots[0].end, 1.58);
  assert.equal(shots[1].start, 1.58);
  assert.equal(shots.at(-1).end, planEdit(photos, 'flow').at(-1).end);
});

test('all styles leave room for title, blends and ending even with repeated audio', () => {
  const audio = { buffer: { duration: 1 }, peaks: [0.12, 0.4, 0.65, 0.9] };
  for (const style of Object.keys(styles)) {
    const shots = planEdit(Array.from({ length: 50 }, () => ({})), style, audio, 'Trip');
    assert.ok(shots[0].end >= 1.65);
    assert.equal(shots[0].blend, 0);
    for (const shot of shots) assert.ok(shot.end - shot.start > shot.blend);
    assert.ok(shots.at(-1).end - shots.at(-1).start >= 1.5);
  }
});

test('framing keeps a group and its headroom inside every aspect ratio during a punch-in', () => {
  const image = { width: 1200, height: 1000 };
  const faces = faceBounds([20, 980].map(originX => ({
    boundingBox: { originX, originY: 210, width: 180, height: 200 },
  })), image.width, image.height);
  for (const [w, h] of [[1080, 1920], [1080, 1350], [1920, 1080]]) {
    const { x, y, dw, dh } = framing(w, h, image, { faces }, 0.12, 0.28);
    assert.ok(x + dw * faces.left >= -0.01 && x + dw * faces.right <= w + 0.01);
    assert.ok(y + dh * faces.top >= -0.01 && y + dh * faces.bottom <= h + 0.01);
  }
});

test('a single subject near the edge moves the crop toward their face', () => {
  const img = { width: 900, height: 1000 };
  const faces = { left: 0.75, right: 0.98, top: 0.1, bottom: 0.6 };
  const a = framing(540, 960, img, { faces }, 0.1);
  const b = framing(540, 960, img, null, 0.1);
  assert.ok(a.x < b.x && a.x + a.dw * faces.right <= 540.01);
});

test('sharp, well-exposed thumbnails score above flat black, with a fallback focus', () => {
  const data = new Uint8ClampedArray(32 * 32 * 4);
  const blank = measurePhoto({ data, width: 32, height: 32 });
  assert.deepEqual(blank.focus, { x: 0.5, y: 0.5 });
  for (let i = 0; i < data.length; i += 4) data.fill(i % 8 ? 160 : 96, i, i + 3);
  assert.ok(measurePhoto({ data, width: 32, height: 32 }).quality > blank.quality);
});

test('smart selection keeps the better duplicate, protects distinct scenes and respects all', () => {
  const photos = [0.1, 0.9, 0.8].map((quality, i) => ({
    id: i, analysis: { quality, blocks: [10, 10, 10], vector: i === 2 ? [0, 1] : [1, 0] },
  }));
  assert.deepEqual(selectPhotos(photos), [photos[1], photos[2]]);
  assert.deepEqual(selectPhotos(photos, true), photos);
});

test('story opens with a landscape, respects day boundaries and marks a change of country', () => {
  const photos = Array.from({ length: 8 }, (_, i) => ({
    countryId: i < 3 ? 'FR' : 'IT', fileName: i < 2 ? '20250604.jpg' : '20250605.jpg',
    analysis: { quality: i === 2 ? 1 : 0.65, aspect: i === 1 ? 1.6 : 0.8 },
  }));
  const shots = planEdit(selectPhotos(photos), 'pulse');
  assert.equal(shots[0].photo, photos[1]);
  assert.equal(shots[2].photo, photos[2]);
  assert.equal(shots[3].role, 'chapter');
  assert.equal(shots.at(-1).role, 'ending');
  assert.ok(shots.some(shot => shot.role === 'climax'));
  assert.deepEqual(new Set(shots.map(shot => shot.transition)), new Set(['cut', 'zoom', 'whip', 'dissolve']));
});

test('tempo estimation handles non-integer beat intervals, fast tracks, silence and the right channel', () => {
  for (const bpm of [72, 120, 128, 160, 180]) {
    const samples = new Float32Array(24000);
    const silence = new Float32Array(samples.length);
    const buffer = { getChannelData: c => c ? samples : silence, numberOfChannels: 2, sampleRate: 1000 };
    assert.equal(analyzeRhythm(buffer).bpm, undefined);
    for (let t = 200; t < samples.length; t += 60000 / bpm) samples.fill(0.8, Math.round(t), Math.round(t) + 40);
    const rhythm = analyzeRhythm(buffer);
    assert.ok(Math.abs(rhythm.bpm - bpm) < 0.5);
    assert.ok(rhythm.beats.length > 15);
  }
});

test('beats wrap with looped audio, and higher energy shortens shots', () => {
  const photos = Array.from({ length: 8 }, () => ({}));
  const audio = { buffer: { duration: 2 }, beats: [0.1, 0.6, 1.1, 1.6], bpm: 120 };
  const shots = planEdit(photos, 'flow', audio);
  assert.equal(shots[0].end, 1.6);
  assert.equal(shots[1].end, 2.6);
  const length = level => planEdit(photos, 'flow', { ...audio, energy: [level, level] }).at(-1).end;
  assert.ok(length(1) < length(0.1));
});

test('transitions center on the cut, keep the canvas covered and restore the drawing state', () => {
  const images = Array.from({ length: 6 }, () => ({ width: 540, height: 960 }));
  const saved = [], drawn = [];
  const ctx = {
    canvas: { width: 540, height: 960 }, globalAlpha: 1, x: 0,
    save() { saved.push([this.globalAlpha, this.x]); },
    restore() { [this.globalAlpha, this.x] = saved.pop(); },
    translate(x) { this.x += x; },
    drawImage(img, x, y, w, h) {
      assert.ok(x <= 0 && y <= 0 && x + w >= 539.99 && y + h >= 959.99);
      drawn.push({ img, alpha: this.globalAlpha, offset: this.x });
    },
  };
  ctx.canvas.getContext = () => ctx;
  for (const style of Object.keys(styles)) {
    const shots = planEdit(images, style);
    const draw = createRenderer(ctx.canvas, shots, images);
    shots.forEach((shot, i) => {
      drawn.length = 0;
      draw(shot.start);
      assert.equal(saved.length, 0);
      assert.equal(ctx.globalAlpha, 1);
      assert.equal(ctx.x, 0);
      assert.equal(drawn.at(-1).img, images[i]);
      if (shot.transition === 'whip') {
        assert.equal(drawn.length, 10);
        assert.equal(Math.abs(drawn[0].offset - drawn[1].offset), 540);
      } else if (shot.blend) {
        assert.equal(drawn[0].img, images[i - 1]);
        assert.equal(drawn[1].alpha, 0.5);
      }
    });
  }
});

test('trimming removes intro peaks and rebases both beat sync and audio loops', () => {
  const data = new Float32Array(8000);
  for (let t = 0; t < 4000; t += 800) data.fill(0.8, t, t + 40);
  for (let t = 4100; t < 8000; t += 500) data.fill(0.8, t, t + 40);
  const original = audioAt({ buffer: { duration: 8, sampleRate: 1000, getChannelData: () => data } });
  const trimmed = audioAt(original, 4);
  assert.equal(trimmed.bpm, 120);
  assert.equal(trimmed.peaks[0], 0.1);
  assert.equal(loopDuration(trimmed), 4);
  const shots = planEdit(Array.from({ length: 7 }, () => ({})), 'flow', { ...trimmed, energy: [] });
  assert.equal(shots[0].end, 1.6);
  assert.equal(shots[3].end, 4.1);
  assert.equal(audioAt(trimmed, 100).startTime, 7);
  assert.deepEqual(audioAt(trimmed, 0).peaks, original.peaks);
  assert.equal(audioAt(trimmed, -5).startTime, 0);

  const source = {
    connect: gain => gain,
    start(now, offset) {
      assert.equal(now, 10);
      assert.equal(offset, 4);
    },
  };
  const context = {
    currentTime: 10,
    createBufferSource: () => source,
    createGain: () => ({ connect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {} } }),
    createMediaStreamDestination: () => ({}),
  };
  soundtrack(context, trimmed, 12).start();
  assert.equal(source.loopStart, 4);
  assert.equal(source.loopEnd, 8);
});

test('the PhotoMap mark stays at the top right above moving transitions in every format', () => {
  const brand = { width: 600, height: 156 };
  for (const [width, height] of [[1080, 1920], [1080, 1350], [1920, 1080]]) {
    const canvas = { width, height };
    const ctx = { canvas, save() {}, restore() {}, translate() {}, drawImage(...args) { this.last = args; } };
    canvas.getContext = () => ctx;
    const photos = Array.from({ length: 5 }, () => ({ width, height }));
    const shots = planEdit(photos, 'pulse');
    const draw = createRenderer(canvas, shots, photos, '', brand);
    for (const shot of shots) {
      draw(shot.start);
      const [image, x, y, w, h] = ctx.last;
      assert.equal(image, brand);
      assert.equal(width - x - w, y);
      assert.ok(x > width * 0.7 && y > 0 && y + h < height * 0.15);
    }
  }
});
