import { useEffect, useMemo, useState } from 'react';
import { selectPhotos } from '../utils/reel';

// Bound network and memory use on whole-library edits. Explicit "all" never samples.
export const candidateLimit = 300;

export function usePhotoAnalysis(images, all, enabled) {
  const sample = !all && images.length > candidateLimit;
  const candidates = useMemo(() => {
    const sorted = selectPhotos(images, true);
    if (!sample) return sorted;
    return Array.from({ length: candidateLimit }, (_, i) =>
      sorted[Math.round(i * (sorted.length - 1) / (candidateLimit - 1))]);
  }, [images, sample]);
  const [result, setResult] = useState(null);
  const [progress, setProgress] = useState(0);
  const [skip, setSkip] = useState(false);
  useEffect(() => {
    if (!enabled || !candidates.length || skip) return;
    let worker, timer;
    const stop = () => {
      clearTimeout(timer);
      worker?.terminate();
    };
    const fallback = () => {
      stop();
      setResult({ candidates, basic: true });
    };
    const refreshTimeout = () => {
      clearTimeout(timer);
      timer = setTimeout(fallback, 30000);
    };
    setResult(null);
    setProgress(0);
    try {
      worker = new Worker(new URL('../utils/vision.worker.js', import.meta.url), { type: 'module' });
      worker.onerror = fallback;
      const analyzed = [...candidates];
      let completed = 0, missing = 0;
      worker.onmessage = ({ data }) => {
        if (data.failed) return fallback();
        if (data.done) {
          stop();
          setResult({ candidates, analyzed, missing, faces: data.faces, embeddings: data.embeddings });
          return;
        }
        if (data.analysis) analyzed[data.index] = { ...candidates[data.index], analysis: data.analysis };
        else missing++;
        setProgress(++completed);
        refreshTimeout();
      };
      refreshTimeout();
      worker.postMessage(candidates.map(photo => new URL(photo.url, document.baseURI).href));
    } catch {
      fallback();
    }
    return stop;
  }, [candidates, enabled, skip]);

  const ready = result?.candidates === candidates;
  const pending = enabled && !!candidates.length && !ready && !skip;
  const photos = useMemo(() => selectPhotos((ready && result.analyzed) || candidates, all),
    [ready, result, candidates, all]);
  let notice;
  if (skip || result?.basic || result?.missing === candidates.length) notice = 'Basic edit · Photo analysis skipped';
  else if (ready && !result.faces) notice = 'Using contrast for framing · Face detection unavailable';
  else if (ready && !result.embeddings) notice = 'Using colours and layout for similarity';
  else if (ready && result.missing) notice = 'Some photos could not be analyzed';
  return { photos, pending, progress, total: candidates.length, notice, skipAnalysis: () => setSkip(true) };
}
