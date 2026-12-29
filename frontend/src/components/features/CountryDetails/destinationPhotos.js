// Photos for the travel guide carousel, all from Wikipedia / Wikimedia Commons (free licences, no API key).
// Each slide: { id, src, srcSet, title, caption, eyebrow, creditUrl, focus? }.

const WIKI_API = 'https://en.wikipedia.org/w/api.php';
const WIKI_REST = 'https://en.wikipedia.org/api/rest_v1';
const MAX_SLIDES = 10;

// Maps, flags, charts and the like: fine in an encyclopedia, wrong in a destination showcase.
// Words must stand alone in the file name, so "Maputo" or "Flagstaff" still pass.
const NOT_A_PHOTO =
  /\.(svg|gif|tiff?|webm|ogg|ogv)(\?|$)|(^|[\W_])(posters?|visas?|flags?|maps?|logos?|charts?|graphs?|diagrams?|coat[_ ]of[_ ]arms|emblems?|seals?|stamps?|banknotes?|passports?|B7\d7|A3\d\d|airbus|boeing)([\W_]|$)/i;

/**
 * Attraction names from the AI guide's "Top 5 Tourist Attractions:" section.
 * Items look like `1) **Name** - description` or `1) Name – description`.
 */
export const parseAttractions = (summary) => {
  if (!summary) return [];
  const names = [];
  let inSection = false;
  for (const raw of summary.split('\n')) {
    const line = raw.trim().replace(/\*\*/g, '');
    if (!line) continue;
    if (/:\s*$/.test(line) && !/^\d+\)/.test(line)) {
      inSection = /attractions?/i.test(line);
      continue;
    }
    if (!inSection) continue;
    const item = line.match(/^(?:\d+[).]|[-•*])\s*(.+)$/);
    if (!item) {
      if (names.length) break; // closing paragraph
      continue;
    }
    const name = item[1]
      .split(/\s+[-–—]\s+|:\s/)[0]
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .trim();
    if (name && name.length <= 80) names.push(name);
  }
  return names.slice(0, 5);
};

const absolute = (url) => (url?.startsWith('//') ? `https:${url}` : url);

const withWidth = (thumbUrl, width) => thumbUrl.replace(/\/\d+px-/, `/${width}px-`);

const widthOf = (url) => Number(url.match(/\/(\d+)px-/)?.[1] ?? 0);

const fileUrl = (name) => `https://en.wikipedia.org/wiki/File:${encodeURIComponent(name.replace(/^File:/, '').replace(/ /g, '_'))}`;

// A page's lead image as a slide, if it is a real photo.
const pageSlide = (page, fallbackTitle, index) => {
  const thumb = page?.thumbnail;
  if (!thumb?.source || NOT_A_PHOTO.test(page.pageimage || thumb.source)) return null;
  const src = absolute(thumb.source);
  const canShrink = (page.original?.width ?? thumb.width) > 500 && /\/\d+px-/.test(src);
  return {
    id: `attraction-${page.pageid ?? fallbackTitle}`,
    src,
    srcSet: canShrink ? `${withWidth(src, 500)} 1x, ${src} 2x` : undefined,
    title: fallbackTitle,
    caption: page.description || null,
    // Portrait photos (statues, towers) keep their top in a landscape frame.
    focus: thumb.height > thumb.width ? 'center 22%' : 'center',
    eyebrow: `Top attraction ${String(index + 1).padStart(2, '0')}`,
    creditUrl: page.pageimage ? fileUrl(page.pageimage) : `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title)}`,
  };
};

const IMAGE_PROPS = 'prop=pageimages|description&piprop=thumbnail|original|name&pithumbsize=960';

// Final page title for a requested one, through the query's normalisation and redirects.
const resolveTitle = (query, title) => {
  let current = title;
  for (const step of [...(query?.normalized ?? []), ...(query?.redirects ?? [])]) {
    if (step.from === current) current = step.to;
  }
  return current;
};

const getJson = async (url, signal) => {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Wikipedia ${response.status}`);
  const data = await response.json();
  if (data?.error) throw new Error(data.error.code || 'Wikipedia error');
  return data;
};

const searchPage = async (query, signal) => {
  const url = `${WIKI_API}?action=query&format=json&formatversion=2&origin=*&generator=search&gsrlimit=1` +
    `&gsrsearch=${encodeURIComponent(query)}&${IMAGE_PROPS}`;
  try {
    return (await getJson(url, signal)).query?.pages?.[0] ?? null;
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    // Wikipedia's search refuses bursts ("too busy"); one retry after a pause.
    await new Promise((resolve) => setTimeout(resolve, 800));
    return (await getJson(url, signal).catch(() => null))?.query?.pages?.[0] ?? null;
  }
};

/** One slide per attraction: exact titles in one request, then a search for each miss. */
export const fetchAttractionPhotos = async (names, countryName, { signal } = {}) => {
  if (!names.length) return [];
  const url = `${WIKI_API}?action=query&format=json&formatversion=2&origin=*&redirects=1` +
    `&titles=${encodeURIComponent(names.join('|'))}&${IMAGE_PROPS}`;
  const data = await getJson(url, signal).catch((error) => {
    if (error.name === 'AbortError') throw error;
    return null;
  });

  const pages = new Map((data?.query?.pages ?? []).filter((p) => !p.missing).map((p) => [p.title, p]));

  const slides = [];
  for (const [index, name] of names.entries()) {
    let page = pages.get(resolveTitle(data?.query, name));
    // Missing page, or a disambiguation without a photo: search with the country as context.
    if (!page?.thumbnail) page = await searchPage(`${name} ${countryName}`, signal);
    const slide = pageSlide(page, name, index);
    if (slide) slides.push(slide);
  }
  return slides;
};

/**
 * Candidate titles for a country's tourism article. Official names rarely match
 * ("Russian Federation" → "Tourism in Russia", "Netherlands" → "Tourism in the Netherlands").
 */
export const tourismTitles = (countryNames) => {
  const titles = [];
  for (const name of countryNames) {
    if (!name || name.length < 4 || name.includes('.') || name.includes(',')) continue;
    const bare = name.replace(/^the\s+/i, '');
    titles.push(`Tourism in ${bare}`, `Tourism in the ${bare}`);
  }
  return [...new Set(titles)];
};

/** Photos from the "Tourism in <country>" article, which most countries have. */
export const fetchTourismPhotos = async (countryNames, { signal } = {}) => {
  const countryName = countryNames[0];
  const candidates = tourismTitles(countryNames);
  if (!candidates.length) return [];
  const lookup = await getJson(
    `${WIKI_API}?action=query&format=json&formatversion=2&origin=*&redirects=1&titles=${encodeURIComponent(candidates.join('|'))}`,
    signal
  );
  const found = new Set((lookup.query?.pages ?? []).filter((p) => !p.missing).map((p) => p.title));
  const title = candidates.map((candidate) => resolveTitle(lookup.query, candidate)).find((t) => found.has(t));
  if (!title) return [];

  const response = await fetch(`${WIKI_REST}/page/media-list/${encodeURIComponent(title.replace(/ /g, '_'))}`, { signal });
  if (!response.ok) return [];
  const data = await response.json();
  return (data?.items ?? [])
    .filter((item) => item.type === 'image' && item.srcset?.length && !NOT_A_PHOTO.test(item.title))
    .map((item) => {
      const urls = item.srcset.map((s) => absolute(s.src));
      const [small, large] = urls;
      // Too small to fill a slide without looking blurry.
      if (Math.max(...urls.map(widthOf)) < 500) return null;
      const caption = item.caption?.text?.trim().replace(/\.$/, '') || null;
      // "Lisbon, Portugal's capital" → title "Lisbon"; the caption keeps the full sentence.
      const lead = caption?.split(/[,;(]/)[0].trim();
      // No caption, or one that is a whole sentence → no title: the caption carries it.
      // (File names are too often camera codes or typos to show.)
      const isSentence = /\b(is|are|was|were|has|have)\b/i.test(lead || '');
      const title = lead && lead.length <= 48 && !isSentence ? lead : null;
      return {
        id: `tourism-${item.title}`,
        src: small,
        srcSet: large ? `${small} 1x, ${large} 2x` : undefined,
        title,
        caption: caption && caption !== title ? caption : null,
        eyebrow: `Discover ${countryName}`,
        creditUrl: fileUrl(item.title),
      };
    })
    .filter(Boolean);
};

/** Attractions first, then tourism photos, without repeating an image. */
export const mergeSlides = (attractions = [], tourism = []) => {
  const seen = new Set();
  const key = (slide) => decodeURIComponent(slide.src.split('/').at(-2) || slide.src);
  return [...attractions, ...tourism]
    .filter((slide) => {
      const k = key(slide);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, MAX_SLIDES);
};
