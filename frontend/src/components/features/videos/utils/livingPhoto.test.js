import test from 'node:test';
import assert from 'node:assert/strict';
import { generateClip, suggestedPhoto, wanWorkflow } from './livingPhoto.js';
import { planEdit, selectPhotos } from './reel.js';

test('similar landscapes in different countries or years are kept', () => {
  const analysis = { quality: 0.7, blocks: [20, 30, 50] };
  const photos = [{ year: 2023, countryId: 'FR', analysis }, { year: 2024, countryId: 'FR', analysis },
    { year: 2024, countryId: 'IT', analysis }];
  assert.deepEqual(selectPhotos(photos), photos);
});

test('Travel Guide includes the first known destination and changes countries chronologically', () => {
  const photos = [{ countryId: 'pt', year: 2022 }, { countryId: 'pt', year: 2022 },
    { countryId: 'ES', year: 2023 }, { year: 2024 }];
  const shots = planEdit(photos, 'travel');
  assert.equal(shots[0].guide.label, 'Portugal · 2022');
  assert.equal(shots[1].guide, undefined);
  assert.equal(shots[2].guide.label, 'Spain · 2023');
  assert.equal(shots[2].guide.from, shots[0].guide.place);
  assert.equal(shots[3].guide.label, '2024');
  assert.equal(shots[3].guide.place, undefined);
  assert.equal(shots[3].recap, '4 photos · 2 countries');
  assert.ok(shots[2].end - shots[2].start >= 3.19);
  assert.ok(planEdit(photos, 'flow').every(s => !s.guide));
});

test('AI suggestions prefer analyzed landscapes and never change the edit', () => {
  const photos = [
    { url: 'a', analysis: { quality: 1, faces: {}, aspect: 1.5 } },
    { url: 'b', analysis: { quality: 0.3, faces: null, aspect: 1.2 } },
    { url: 'c', analysis: { quality: 0.7, faces: null, aspect: 1.5 } },
  ];
  const shots = planEdit(photos, 'pulse');
  assert.equal(suggestedPhoto(shots), photos[2]);
  assert.deepEqual(shots.map(shot => shot.photo.url), ['a', 'b', 'c']);
  assert.ok(shots.every(s => !s.clip));
});

test('included clips follow their photo when the selection changes and have time to play', () => {
  const photo = Object.freeze({ url: 'a' });
  const clip = new Blob(['test']);
  const clips = new Map([[photo.url, clip]]);
  for (const input of [[photo], [{ url: 'b' }, photo, { url: 'c' }]]) {
    const shots = planEdit(input, 'pulse', null, '', clips);
    const shot = shots.find(s => s.photo === photo);
    assert.equal(shot.clip, clip);
    assert.equal(shot.pan, false);
    assert.equal(shot.zoom, 0);
    assert.ok(shot.end - shot.start >= 2);
    assert.ok(shots.filter(s => s.photo !== photo).every(s => !s.clip));
  }
  assert.equal(planEdit([photo], 'travel')[0].clip, undefined);
});

test('Wan graph uses the uploaded image, reproducible seed and native video output', () => {
  const graph = wanWorkflow('copy.png', 416, 768, 'water', 'subtle', 42);
  assert.equal(graph[1].inputs.image, 'copy.png');
  assert.deepEqual(graph[8].inputs.start_image, ['1', 0]);
  assert.equal(graph[8].inputs.height, 768);
  assert.equal(graph[8].inputs.width, 416);
  assert.equal(graph[8].inputs.length % 4, 1);
  assert.match(graph[5].inputs.text, /waves/);
  assert.equal(graph[9].inputs.seed, 42);
  assert.equal(graph[12].inputs.format, 'mp4');
});

test('unavailable local models stop generation before encoding or uploading a photo', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async url => {
    requests.push(url);
    return Response.json({ UNETLoader: { input: { required: { unet_name: [[]] } } } });
  });
  const signal = new AbortController().signal;
  await assert.rejects(generateClip({}, 'water', 'subtle', signal), /Missing model/);
  assert.deepEqual(requests, ['http://127.0.0.1:8188/api/object_info/UNETLoader']);
});
