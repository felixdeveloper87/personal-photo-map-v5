export const styles = {
  flow: { name: 'Flow', hint: 'Rhythmic cuts and soft blends', pace: [1.5, 1, 0.75, 0.75, 1.25, 1], zoom: 0.065 },
  pulse: { name: 'Pulse', hint: 'Quick cuts and punch-ins', pace: [1, 0.6, 0.6, 0.8, 0.5, 0.5], zoom: 0.11 },
  cinema: { name: 'Cinema', hint: 'Slow pans and dissolves', pace: [2.4, 1.9, 2.1, 1.8], zoom: 0.045 },
};

export const highlightLimit = 24;

export function selectPhotos(images, all) {
  const dated = images.map(photo => {
    const date = photo.fileName?.match(/(\d{4})[_-]?(\d{2})[_-]?(\d{2})/);
    return { photo, year: Number(photo.year || date?.[1]) || 0, day: date ? Number(date[2] + date[3]) : 0 };
  });
  dated.sort((a, b) => a.year - b.year || a.day - b.day);
  if (all || dated.length <= highlightLimit) return dated.map(item => item.photo);
  return Array.from({ length: highlightLimit }, (_, i) =>
    dated[Math.round(i * (dated.length - 1) / (highlightLimit - 1))].photo);
}

// Snap to nearby attacks without accumulating timing drift over the whole edit.
export function planEdit(photos, style, audio, title) {
  const { pace } = styles[style];
  let target = 0;
  let start = 0;
  return photos.map((photo, i) => {
    const last = i === photos.length - 1;
    const chapter = i > 0 && photo.year && photos[i - 1].year !== photo.year;
    const hold = Math.max(pace[i % pace.length], last ? 1.65 : 0, chapter ? 1.2 : 0, !i && title ? 1.8 : 0);
    target += hold;
    let end = target;
    if (audio && !last) {
      const offset = target % audio.buffer.duration;
      let distance = 0.145;
      for (const peak of audio.peaks) {
        if (peak > offset + distance) break;
        const delta = peak - offset;
        if (Math.abs(delta) < distance && target + delta - start >= 0.4) {
          distance = Math.abs(delta);
          end = target + delta;
        }
      }
    }
    const blend = style === 'cinema' ? 0.42 : style === 'flow' && (chapter || i % 3 === 1 || last) ? 0.19 : 0;
    const shot = { photo, start, end, blend: i ? blend : 0, zoom: styles[style].zoom };
    start = end;
    return shot;
  });
}

function drawPhoto(ctx, img, index, progress, zoom, backgrounds) {
  const { width: w, height: h } = ctx.canvas;
  const cover = Math.max(w / img.width, h / img.height);
  const fit = Math.min(w / img.width, h / img.height);
  const framed = cover / fit > 1.65;
  if (framed) {
    // Blur once at low resolution, including on browsers without canvas filters.
    if (!backgrounds.has(img)) {
      const bg = document.createElement('canvas');
      bg.width = Math.round(w / h * 80);
      bg.height = 80;
      const b = bg.getContext('2d');
      const scale = Math.max(bg.width / img.width, bg.height / img.height) * 1.4;
      b.filter = 'blur(5px)';
      b.drawImage(img, (bg.width - img.width * scale) / 2, (bg.height - img.height * scale) / 2,
        img.width * scale, img.height * scale);
      b.fillStyle = 'rgba(8,10,14,0.52)';
      b.fillRect(0, 0, bg.width, bg.height);
      backgrounds.set(img, bg);
    }
    ctx.drawImage(backgrounds.get(img), 0, 0, w, h);
  }
  const t = index % 2 ? 1 - progress : progress;
  const scale = (framed ? fit : cover) * (1 + zoom * (1 - (1 - t) ** 2));
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, (w - dw) * (0.46 + t * 0.08), (h - dh) * (dh > h ? 0.42 : 0.5), dw, dh);
}

export function createRenderer(canvas, shots, images, title) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  const backgrounds = new WeakMap();
  const duration = shots.at(-1).end;
  const draw = (i, time) => {
    const shot = shots[i];
    const progress = Math.min(1, (time - shot.start) / (shot.end - shot.start));
    drawPhoto(ctx, images[i], i, progress, shot.zoom, backgrounds);
  };
  return time => {
    const i = shots.findIndex(shot => time < shot.end);
    if (i < 0) return;
    const { start, blend } = shots[i];
    ctx.save();
    if (time < start + blend) {
      draw(i - 1, time);
      const t = (time - start) / blend;
      ctx.globalAlpha = t * t * (3 - 2 * t);
    }
    draw(i, time);
    ctx.restore();
    if (title && time < 1.65) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, time / 0.2, (1.65 - time) / 0.35);
      const shade = ctx.createLinearGradient(0, h * 0.42, 0, h);
      shade.addColorStop(0, 'transparent');
      shade.addColorStop(0.65, 'rgba(0,0,0,.58)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.font = '600 ' + Math.min(w * 0.072, h * 0.09) + 'px sans-serif';
      ctx.fillText(title, w / 2, h * 0.74, w * 0.84);
      ctx.restore();
    }
    if (time > duration - 0.28) {
      ctx.fillStyle = 'rgba(0,0,0,' + (1 - (duration - time) / 0.28) + ')';
      ctx.fillRect(0, 0, w, h);
    }
  };
}