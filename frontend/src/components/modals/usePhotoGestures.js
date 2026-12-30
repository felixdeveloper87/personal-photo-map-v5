import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const FIT = { scale: 1, x: 0, y: 0 };
export const MAX_SCALE = 5;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const limit = (value, max) => Math.min(max, Math.max(-max, value));

export default function usePhotoGestures({ imageUrl, isOpen, navigate, hasMultiple }) {
  const [viewport, setViewport] = useState(null);
  const image = useRef(null);
  const [status, setStatus] = useState('loading');
  const [aspectRatio, setAspectRatio] = useState(1);
  const [view, setView] = useState(FIT);
  const current = useRef(FIT);
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const lastTap = useRef(null);

  const update = useCallback((next, smooth = false) => {
    current.current = next;
    setView({ ...next, smooth });
  }, []);

  useLayoutEffect(() => {
    pointers.current.clear();
    gesture.current = lastTap.current = null;
    update(FIT);
    setStatus('loading');
  }, [imageUrl, isOpen, update]);

  // Keep the same image point under the cursor or moving pinch midpoint.
  const zoom = useCallback((requested, from, to = from, smooth = false) => {
    if (!viewport || status !== 'ready' || !image.current) return;
    const scale = Math.max(1, Math.min(MAX_SCALE, requested));
    const { width, height, left, top } = viewport.getBoundingClientRect();
    const { naturalWidth: w, naturalHeight: h } = image.current;
    if (!w || !h) return;
    const fit = Math.min(width / w, height / h);
    const center = { x: left + width / 2, y: top + height / 2 };
    const prev = current.current;
    const ratio = scale / prev.scale;
    const x = (to ?? center).x - center.x - ((from ?? center).x - center.x - prev.x) * ratio;
    const y = (to ?? center).y - center.y - ((from ?? center).y - center.y - prev.y) * ratio;
    update({
      scale,
      x: limit(x, Math.max(0, (w * fit * scale - width) / 2)),
      y: limit(y, Math.max(0, (h * fit * scale - height) / 2)),
    }, smooth);
  }, [viewport, status, update]);

  const step = useCallback((factor) => {
    zoom(current.current.scale * factor, undefined, undefined, true);
  }, [zoom]);

  useEffect(() => {
    if (!viewport || !isOpen) return;
    function wheel(e) {
      e.preventDefault();
      if (pointers.current.size) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? viewport.clientHeight : 1;
      const delta = limit(e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.002), 0.45);
      zoom(current.current.scale * Math.exp(-delta), { x: e.clientX, y: e.clientY });
    }
    const observer = new ResizeObserver(() => zoom(current.current.scale));
    observer.observe(viewport);
    viewport.addEventListener('wheel', wheel, { passive: false });
    return () => {
      observer.disconnect();
      viewport.removeEventListener('wheel', wheel);
    };
  }, [viewport, isOpen, zoom]);

  useEffect(() => {
    if (!isOpen) return;
    function keydown(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || pointers.current.size) return;
      switch (e.key) {
        case 'ArrowLeft': navigate(-1); break;
        case 'ArrowRight': navigate(1); break;
        case '=':
        case '+': step(1.5); break;
        case '-': step(1 / 1.5); break;
        case '0': update(FIT, true); break;
        default: return;
      }
      e.preventDefault();
    }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [isOpen, navigate, step, update]);

  function down(e) {
    const active = pointers.current;
    if (e.button !== 0 || active.size >= 2) return;
    // Keep the image as the native context-menu target during a long press.
    e.target.setPointerCapture(e.pointerId);
    const point = { x: e.clientX, y: e.clientY };
    active.set(e.pointerId, point);
    if (active.size === 2) {
      gesture.current = lastTap.current = null;
      if (current.current.scale === 1) update(FIT);
    } else {
      gesture.current = { ...point, time: e.timeStamp, moved: false, swipe: current.current.scale === 1 };
    }
  }

  function move(e) {
    const active = pointers.current;
    const prev = active.get(e.pointerId);
    if (!prev) return;
    const point = { x: e.clientX, y: e.clientY };
    active.set(e.pointerId, point);
    const { scale } = current.current;
    if (active.size === 2) {
      const other = [...active.values()].find(p => p !== point);
      const before = distance(prev, other);
      if (before > 0) zoom(scale * distance(point, other) / before, midpoint(prev, other), midpoint(point, other));
      return;
    }
    const start = gesture.current;
    if (start && distance(point, start) > 8) start.moved = true;
    if (scale > 1) {
      zoom(scale, prev, point);
    } else if (start?.swipe && hasMultiple && start.moved) {
      const dx = point.x - start.x;
      if (Math.abs(point.y - start.y) > Math.abs(dx)) start.swipe = false;
      update({ ...FIT, x: start.swipe ? dx : 0 });
    }
  }

  function finish(e) {
    if (!pointers.current.delete(e.pointerId) || pointers.current.size) return;
    const start = gesture.current;
    gesture.current = null;
    const { scale } = current.current;
    if (scale === 1) update(FIT, true);
    if (!start || e.type !== 'pointerup') {
      lastTap.current = null;
      return;
    }
    const point = { x: e.clientX, y: e.clientY };
    const elapsed = e.timeStamp - start.time;
    if (!start.moved && distance(point, start) <= 8 && elapsed < 300) {
      const tap = lastTap.current;
      if (tap && e.timeStamp - tap.time < 320 && distance(point, tap) < 28) {
        zoom(scale > 1 ? 1 : 2.5, point, point, true);
        lastTap.current = null;
      } else {
        lastTap.current = { ...point, time: e.timeStamp };
      }
      return;
    }
    lastTap.current = null;
    const dx = point.x - start.x;
    const threshold = Math.min(80, viewport.clientWidth * 0.16);
    if (start.swipe && Math.abs(dx) > Math.abs(point.y - start.y) * 1.3 &&
        (Math.abs(dx) >= threshold || (elapsed < 240 && Math.abs(dx) > 32))) {
      navigate(dx < 0 ? 1 : -1);
    }
  }

  return {
    viewportProps: {
      ref: setViewport, onPointerDown: down, onPointerMove: move,
      onPointerUp: finish, onPointerCancel: finish, onLostPointerCapture: finish,
    },
    imageProps: {
      ref: image,
      onLoad: ({ currentTarget }) => {
        setAspectRatio(currentTarget.naturalWidth / currentTarget.naturalHeight);
        setStatus('ready');
      },
      onError: () => setStatus('error'),
    },
    view, status, aspectRatio, step, reset: () => update(FIT, true),
  };
}
