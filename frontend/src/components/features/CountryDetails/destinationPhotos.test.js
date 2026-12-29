import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeSlides, parseAttractions, tourismTitles } from './destinationPhotos.js';

const GUIDE = `Brazil is a land of rhythm and color.

Top 5 Tourist Attractions:

1) **Christ the Redeemer** - The iconic statue overlooking Rio.
2) Iguazu Falls – Hundreds of waterfalls on the border.
3) Pelourinho (Salvador) - Colorful colonial streets.
4) **Sugarloaf Mountain**: cable cars and views.
5) Lençóis Maranhenses National Park - Dunes and lagoons.

Top 5 Experiences:

1) Carnival in Rio - The world's biggest party.
2) Samba lessons - Dance like a local.

From feijoada to caipirinhas, Brazil will win your heart.`;

test('attraction names come from the attractions section only, without descriptions', () => {
  assert.deepEqual(parseAttractions(GUIDE), [
    'Christ the Redeemer',
    'Iguazu Falls',
    'Pelourinho',
    'Sugarloaf Mountain',
    'Lençóis Maranhenses National Park',
  ]);
});

test('a guide without an attractions section gives no names', () => {
  assert.deepEqual(parseAttractions('Just a Wikipedia paragraph about the country.'), []);
  assert.deepEqual(parseAttractions(null), []);
});

test('tourism titles try every usable country name, with and without "the"', () => {
  const titles = tourismTitles(['Russian Federation', 'Russia']);
  assert.ok(titles.includes('Tourism in Russia'));
  assert.ok(tourismTitles(['Netherlands', 'The Netherlands']).includes('Tourism in the Netherlands'));
  // Abbreviations and inverted official names are skipped.
  assert.deepEqual(tourismTitles(['USA', 'U.S.A.', 'Korea, Republic of']), []);
});

test('slides keep attractions first and drop repeated images', () => {
  const slide = (id, file) => ({ id, src: `https://upload.wikimedia.org/thumb/a/ab/${file}/500px-${file}` });
  const merged = mergeSlides(
    [slide('a1', 'Iguazu.jpg'), slide('a2', 'Rio.jpg')],
    [slide('t1', 'Iguazu.jpg'), slide('t2', 'Beach.jpg')]
  );
  assert.deepEqual(merged.map((s) => s.id), ['a1', 'a2', 't2']);
});
