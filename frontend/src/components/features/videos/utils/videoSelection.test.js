import test from 'node:test';
import assert from 'node:assert/strict';
import { initialSelection, videoPhotos } from './videoSelection.js';
import { selectPhotos } from './reel.js';

const images = Array.from({ length: 315 }, (_, id) => ({
  id, url: 'photo-' + id, year: id % 2 ? 2023 : 2024, analysis: { quality: 0.5, blocks: [1, 2, 3] },
}));

test('gallery selection handles numeric and string IDs including zero', () => {
  const selected = initialSelection(images, [0, '5', 456]);
  assert.deepEqual(videoPhotos(images, selected), [images[0], images[5]]);
  assert.equal(initialSelection(images, [456]), 'highlights');
  assert.equal(initialSelection(images), 'highlights');
});

test('explicit selection keeps similar photos and includes items beyond automatic sampling', () => {
  const selection = initialSelection(images, [0, 313, 314]);
  const photos = selectPhotos(videoPhotos(images, selection), true);
  assert.deepEqual(photos.map(p => p.id), [313, 0, 314]);
  assert.equal(selectPhotos(videoPhotos(images, 'all'), true).length, 315);
  assert.deepEqual(videoPhotos(images, new Set()), []);
});

test('photos without IDs retain selection through a refresh', () => {
  const selected = new Set(['second']);
  const photos = [{ url: 'first' }, { url: 'second' }];
  assert.deepEqual(videoPhotos(photos, selected), [photos[1]]);
});
