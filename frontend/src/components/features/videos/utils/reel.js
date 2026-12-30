import { loopDuration } from '../../../../services/video/audioProcessor.js';
import { chapterChange, highlights } from './photoAnalysis.js';
import { places } from './atlas.js';
export { createRenderer } from './reelRenderer.js';

export const styles = {
  travel: { name: 'Travel Guide', hint: 'Country maps, years and gentle pans', pace: [3.2, 2.6, 2.4], zoom: 0.04 },
  flow: { name: 'Flow', hint: 'Rhythmic cuts and flowing zooms', pace: [1.5, 1, 0.75, 0.75, 1.25, 1], zoom: 0.065 },
  pulse: { name: 'Pulse', hint: 'Whip pans and punch-ins', pace: [1, 0.6, 0.6, 0.8, 0.5, 0.5], zoom: 0.11 },
  cinema: { name: 'Cinema', hint: 'Slow pans and dissolves', pace: [2.4, 1.9, 2.1, 1.8], zoom: 0.045 },
};

export const highlightLimit = 24;

export function selectPhotos(images, all) {
  const dated = images.map(photo => {
    const date = photo.fileName?.match(/(\d{4})[_-]?(\d{2})[_-]?(\d{2})/);
    return { photo, year: Number(photo.year || date?.[1]) || 0, day: date ? Number(date[2] + date[3]) : 0 };
  });
  dated.sort((a, b) => a.year - b.year || a.day - b.day);
  const ordered = dated.map(item => item.photo);
  if (all) return ordered;
  if (ordered.some(photo => photo.analysis)) return bookends(highlights(ordered, highlightLimit));
  if (dated.length <= highlightLimit) return ordered;
  return Array.from({ length: highlightLimit }, (_, i) =>
    ordered[Math.round(i * (ordered.length - 1) / (highlightLimit - 1))]);
}

// Prefer an establishing view and a strong closing image. Only move photos
// within the same day and chapter so trips still progress chronologically.
function bookends(photos) {
  const day = photo => photo.fileName?.match(/(\d{4})[_-]?(\d{2})[_-]?(\d{2})/)?.slice(1).join('');
  const place = (index, direction) => {
    let best = index, score = -Infinity;
    for (let j = 0; j < Math.min(4, Math.floor(photos.length / 2)); j++) {
      const i = index + j * direction;
      const photo = photos[i];
      if (day(photo) !== day(photos[index]) || chapterChange(photos[index], photo)) break;
      const a = photo.analysis;
      const value = (a?.quality ?? 0.4) + (a?.aspect > 1 && !a.faces ? 0.23 : 0);
      if (value > score) {
        best = i;
        score = value;
      }
    }
    if (best !== index) photos.splice(index, 0, photos.splice(best, 1)[0]);
  };
  place(0, 1);
  place(photos.length - 1, -1);
  return photos;
}

function nearestCut(audio, target, minimum) {
  const duration = loopDuration(audio);
  const grid = audio.beats?.length ? audio.beats : audio.peaks;
  const loop = Math.floor(target / duration);
  let distance = audio.bpm ? Math.min(0.34, 32 / audio.bpm) : 0.145;
  let best = target;
  for (let cycle = Math.max(0, loop - 1); cycle <= loop + 1; cycle++) {
    for (const onset of grid) {
      const time = cycle * duration + onset;
      if (time > target + distance) break;
      if (time >= minimum && Math.abs(time - target) < distance) {
        best = time;
        distance = Math.abs(time - target);
      }
    }
  }
  return best;
}

function transitionFor(style, i, chapter, last, energy) {
  if (!i) return ['cut', 0];
  if (style === 'cinema' || style === 'travel') return ['dissolve', chapter || last ? 0.52 : 0.38];
  if (last || energy < 0.22) return ['dissolve', 0.26];
  if (chapter) return style === 'pulse' ? ['whip', 0.24] : ['dissolve', 0.32];
  if (style === 'pulse') {
    if (i % 4 === 2) return ['whip', 0.2];
    if (i % 4 === 1) return ['zoom', 0.2];
  } else {
    if (i % 4 === 2) return ['push', 0.28];
    if (i % 4 === 1) return ['dissolve', 0.22];
    if (i % 8 === 7 && energy > 0.8) return ['whip', 0.26];
  }
  return ['cut', 0];
}

export function planEdit(photos, style, audio, title, clips = new Map()) {
  const { pace, zoom } = styles[style];
  let target = 0, start = 0;
  return photos.map((photo, i) => {
    const last = i === photos.length - 1;
    const chapter = chapterChange(photos[i - 1], photo);
    const energy = audio?.energy?.[Math.floor(start % loopDuration(audio))] ?? 0.65;
    const position = i / Math.max(1, photos.length - 1);
    const peak = photos.length >= 6 && position >= 0.5 && position < 0.85;
    const role = !i ? 'opening' : last ? 'ending' : chapter ? 'chapter' : peak ? 'climax' : 'story';
    const speed = (peak ? 0.85 : 1) * (1 + (0.65 - energy) * 0.44);
    const clip = clips.get(photo.url);
    const guide = style === 'travel' && (!i || chapter || (photo.countryId && !photos[i - 1]?.countryId));
    const recap = style === 'travel' && last && photos.length > 1;
    const minimum = Math.max(guide ? 3.2 : 0.4, clip || recap ? 2 : 0, last ? 1.5 : 0, chapter ? 1 : 0, !i && title ? 1.7 : 0);
    const hold = Math.max(pace[i % pace.length] * speed, minimum, last ? 1.65 : 0,
      chapter ? 1.2 : 0, !i && title ? 1.8 : 0, photo.analysis?.faces && !peak ? 0.85 : 0);
    target = Math.max(target + hold, start + minimum);
    const end = audio && !last ? nearestCut(audio, target, start + minimum) : target;
    const [transition, blend] = transitionFor(style, i, chapter, last, energy);
    const shot = { photo, start, end, blend, transition, role, clip,
      pan: !clip && (style === 'cinema' || style === 'travel'), zoom: clip ? 0 : zoom * (peak ? 1.12 : 1) };
    if (guide) {
      const place = places[photo.countryId?.toUpperCase()];
      const from = places[photos[i - 1]?.countryId?.toUpperCase()];
      const label = [place?.[0] || photo.countryId, photo.year].filter(Boolean).join(' · ');
      if (label) shot.guide = { place, from, label };
    }
    if (recap) {
      const countries = new Set(photos.map(p => p.countryId?.toUpperCase()).filter(Boolean)).size;
      shot.recap = photos.length + ' photos' + (countries ? ' · ' + countries + (countries === 1 ? ' country' : ' countries') : '');
    }
    start = end;
    return shot;
  });
}
