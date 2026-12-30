import { outline } from './atlas.js';
const clamp = (x, min = 0, max = 1) => Math.min(max, Math.max(min, x));
const smooth = t => t * t * (3 - 2 * t);

// Constrain each axis independently. If the padded group cannot fit a full
// bleed crop, reveal a backdrop instead of cutting off people at either edge.
export function framing(w, h, img, analysis, motion, extra = 0, pan = 0) {
  const cover = Math.max(w / img.width, h / img.height);
  const fit = Math.min(w / img.width, h / img.height);
  const faces = analysis?.faces;
  const safe = faces ? Math.min(w / (img.width * (faces.right - faces.left)),
    h / (img.height * (faces.bottom - faces.top))) : Infinity;
  const base = cover / fit > 1.65 ? fit : Math.min(cover, safe);
  const scale = Math.min(safe, base * (1 + motion + extra));
  const dw = img.width * scale, dh = img.height * scale;
  function offset(view, size, low, high, focus, anchor) {
    if (size <= view) return (view - size) / 2;
    if (faces) {
      const centered = view * anchor - size * (low + high) / 2;
      return clamp(centered, Math.max(view - size, -low * size), Math.min(0, view - high * size));
    }
    return clamp(view * 0.5 - size * focus, view - size, 0);
  }
  return {
    x: offset(w, dw, faces?.left, faces?.right, (analysis?.focus?.x ?? 0.5) + pan, 0.5),
    y: offset(h, dh, faces?.top, faces?.bottom, analysis?.focus?.y ?? 0.5, 0.42),
    dw, dh, framed: dw < w - 0.01 || dh < h - 0.01,
  };
}

function drawPhoto(ctx, img, shot, motion, backgrounds, extra, pan) {
  const { width: w, height: h } = ctx.canvas;
  const { x, y, dw, dh, framed } = framing(w, h, img, shot.photo.analysis, motion, extra, pan);
  if (framed) {
    // Cache the low-resolution backdrop separately from the moving foreground.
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

  ctx.drawImage(img, x, y, dw, dh);
}

let land;
function drawGuide(ctx, { place, from, label }, elapsed, remaining) {
  const { width, height } = ctx.canvas;
  const unit = Math.min(width, height) / 1000;
  ctx.save();
  ctx.globalAlpha = clamp(Math.min(elapsed / 0.35, (remaining - 0.25) / 0.45));
  ctx.translate(42 * unit, 48 * unit);
  ctx.scale(unit, unit);
  ctx.fillStyle = 'rgba(9, 17, 26, 0.85)';
  ctx.beginPath();
  ctx.roundRect(0, 0, 420, place ? 256 : 76, 22);
  ctx.fill();
  if (place) {
    ctx.save();
    ctx.translate(30, 10);
    land ??= new Path2D(outline);
    ctx.fillStyle = '#48626b';
    ctx.fill(land);
    const [, x, y] = place;
    const [, x0, y0] = from || place;
    const t = smooth(clamp((elapsed - 0.2) / 1.4));
    ctx.strokeStyle = ctx.fillStyle = '#ffca80';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let j = 0; j <= 48; j++) {
      const f = t * j / 48;
      ctx.lineTo(x0 + (x - x0) * f, y0 + (y - y0) * f - Math.min(24, Math.abs(x - x0) / 4) * Math.sin(Math.PI * f));
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 5 + 3 * Math.sin(t * Math.PI), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#fff';
  ctx.font = '600 32px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 210, place ? 228 : 49, 380);
  ctx.restore();
}

export function createRenderer(canvas, shots, images, title, brand) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  const backgrounds = new WeakMap();
  const duration = shots.at(-1).end;
  const draw = (i, time, extra = 0) => {
    const shot = shots[i];
    const t = clamp((time - shot.start) / (shot.end - shot.start));
    const pullBack = shot.role === 'ending' || (i % 2 && shot.role !== 'chapter');
    const progress = pullBack ? 1 - smooth(t) : smooth(t);
    const pan = shot.pan ? (progress - 0.5) * 0.12 : 0;
    let motion = shot.zoom * progress;
    if (shot.transition === 'push') {
      // Carry the outgoing zoom forward across the cut and ease into a slow push.
      const incoming = clamp((time - shot.start) / shot.blend + 0.5);
      motion = 0.075 * (1 - (1 - incoming) ** 2) + shot.zoom * smooth(t);
    }
    drawPhoto(ctx, images[i], shot, motion, backgrounds, extra, pan);
  };

  // Sample multiple positions along the pan for directional motion blur.
  function whip(i, time, t) {
    const direction = i % 3 ? 1 : -1;
    const travel = smooth(t);
    const blur = 0.045 * Math.sin(t * Math.PI);
    for (let sample = 0; sample < 5; sample++) {
      const x = -direction * Math.round(clamp(travel + blur * (sample / 2 - 1)) * w);
      ctx.save();
      ctx.globalAlpha = 1 / (sample + 1);
      ctx.translate(x, 0);
      draw(i - 1, time);
      ctx.translate(direction * w, 0);
      draw(i, time);
      ctx.restore();
    }
  }

  return time => {
    // The cut (or midpoint of a transition) lands on the beat.
    const i = shots.findIndex((shot, index) => time < shot.end - (shots[index + 1]?.blend ?? 0) / 2);
    if (i < 0) return;
    const { start, blend, transition } = shots[i];
    if (blend && time < start + blend / 2) {
      const t = clamp((time - start) / blend + 0.5);
      if (transition === 'whip') {
        whip(i, time, t);
      } else {
        const zoom = transition === 'zoom' || transition === 'push';
        draw(i - 1, time, zoom ? 0.28 * t * t : 0);
        ctx.save();
        ctx.globalAlpha = smooth(zoom ? clamp(2 * t - 0.5) : t);
        draw(i, time, transition === 'zoom' ? 0.22 * (1 - t) ** 2 : 0);
        ctx.restore();
      }
    } else {
      draw(i, time);
    }
    if (shots[i].guide) drawGuide(ctx, shots[i].guide, time - start, shots[i].end - time);
    if (shots[i].recap && time > duration - 1.65) {
      const size = Math.min(w, h) * 0.044;
      ctx.save();
      ctx.globalAlpha = smooth(clamp((time - duration + 1.65) / 0.45));
      const shade = ctx.createLinearGradient(0, h * 0.55, 0, h);
      shade.addColorStop(0, 'transparent');
      shade.addColorStop(1, 'rgba(0,0,0,0.78)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff';
      ctx.font = '600 ' + size + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(shots[i].recap, w / 2, h * 0.85, w * 0.88);
      ctx.restore();
    }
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
    if (brand) {
      const shortSide = Math.min(w, h);
      const margin = Math.round(shortSide * 0.035);
      const width = Math.round(shortSide * 0.235);
      ctx.drawImage(brand, w - margin - width, margin, width, Math.round(width * brand.height / brand.width));
    }
    if (time > duration - 0.28) {
      ctx.fillStyle = 'rgba(0,0,0,' + (1 - (duration - time) / 0.28) + ')';
      ctx.fillRect(0, 0, w, h);
    }
  };
}
