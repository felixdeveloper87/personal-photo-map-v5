import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPeaks } from '../../../../services/video/audioProcessor.js';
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
