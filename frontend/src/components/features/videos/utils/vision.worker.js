import { FaceDetector, ImageEmbedder } from '@mediapipe/tasks-vision';
import loader from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url';
import binary from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url';
import { faceBounds, measurePhoto } from './photoAnalysis.js';

async function loadTask(Task, file, options) {
  try {
    // Each task consumes ModuleFactory, so give the module loader a distinct URL.
    return await Task.createFromOptions({
      wasmLoaderPath: new URL(loader, self.location).href + '#' + file,
      wasmBinaryPath: new URL(binary, self.location).href,
    }, { baseOptions: { modelAssetPath: '/models/' + file + '.tflite' }, ...options });
  } catch (error) {
    console.warn('Using visual analysis without ' + file, error);
    return null;
  }
}

async function thumbnail(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('Photo unavailable');
  const image = await createImageBitmap(await response.blob());
  try {
    const scale = Math.min(1, 384 / Math.max(image.width, image.height));
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(image.width * scale)),
      Math.max(1, Math.round(image.height * scale)));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    image.close();
  }
}

async function analyze(urls) {
  let detector = await loadTask(FaceDetector, 'blaze_face_short_range', { minDetectionConfidence: 0.55 });
  let embedder = await loadTask(ImageEmbedder, 'mobilenet_v3_small', { l2Normalize: true });
  let next = 0;
  async function processQueue() {
    while (next < urls.length) {
      const index = next++;
      let canvas;
      try {
        canvas = await thumbnail(urls[index]);
      } catch {
        self.postMessage({ index, analysis: null });
        continue;
      }
      const { width, height } = canvas;
      const analysis = measurePhoto(canvas.getContext('2d').getImageData(0, 0, width, height));
      if (detector) {
        try {
          analysis.faces = faceBounds(detector.detect(canvas).detections, width, height);
        } catch {
          detector.close();
          detector = null;
        }
      }
      if (embedder) {
        try {
          analysis.vector = Float32Array.from(embedder.embed(canvas).embeddings[0].floatEmbedding);
        } catch {
          embedder.close();
          embedder = null;
        }
      }
      self.postMessage({ index, analysis });
    }
  }
  await Promise.all([processQueue(), processQueue()]);
  self.postMessage({ done: true, faces: !!detector, embeddings: !!embedder });
}

self.onmessage = ({ data }) => {
  analyze(data).catch(() => self.postMessage({ failed: true }));
};
