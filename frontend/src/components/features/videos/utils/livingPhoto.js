const base = 'http://127.0.0.1:8188/api';
const models = {
  UNETLoader: ['unet_name', 'wan2.2_ti2v_5B_fp16.safetensors'],
  CLIPLoader: ['clip_name', 'umt5_xxl_fp8_e4m3fn_scaled.safetensors'],
  VAELoader: ['vae_name', 'wan2.2_vae.safetensors'],
};

export const movements = {
  ambient: ['Living photo', 'A light breeze softly moves foliage and clouds. Subtle ripples on existing water. Only move elements already present.'],
  nature: ['Living landscape', 'Light breeze gently rustles existing leaves and grass.'],
  water: ['Water & reflections', 'Small waves ripple on the water, reflections shimmer.'],
  sky: ['Passing clouds', 'Clouds drift slowly across the sky.'],
  camera: ['Cinematic push', 'A smooth slow dolly forward with subtle depth parallax.'],
  portrait: ['Portrait', 'One subtle natural blink, a slight breeze moving hair. Preserve expression and posture.'],
};

export function suggestedPhoto(shots) {
  const landscapes = shots.filter(({ photo: { analysis } }) =>
    analysis?.faces === null && analysis.aspect > 1);
  return landscapes.sort((a, b) => b.photo.analysis.quality - a.photo.analysis.quality)[0]?.photo
    ?? shots.find(s => !s.photo.analysis?.faces)?.photo ?? shots[0]?.photo;
}

export function wanWorkflow(image, width, height, motion, intensity, seed) {
  const node = (class_type, inputs) => ({ class_type, inputs });
  const prompt = [
    'Realistic travel footage, same scene, preserve composition and all faces.',
    motion === 'camera' ? '' : 'Locked camera.',
    movements[motion][1], intensity === 'subtle' ? 'Very slight motion.' : 'Clearly visible natural movement.',
  ].join(' ');
  return {
    1: node('LoadImage', { image }),
    2: node('UNETLoader', { unet_name: models.UNETLoader[1], weight_dtype: 'default' }),
    3: node('CLIPLoader', { clip_name: models.CLIPLoader[1], type: 'wan', device: 'default' }),
    4: node('VAELoader', { vae_name: models.VAELoader[1] }),
    5: node('CLIPTextEncode', { clip: ['3', 0], text: prompt }),
    6: node('CLIPTextEncode', { clip: ['3', 0], text: 'warping, changing faces, extra people, text, flicker, distortion, cuts' }),
    7: node('ModelSamplingSD3', { model: ['2', 0], shift: 8 }),
    8: node('Wan22ImageToVideoLatent', { vae: ['4', 0], start_image: ['1', 0], width, height, length: 49, batch_size: 1 }),
    9: node('KSampler', { model: ['7', 0], positive: ['5', 0], negative: ['6', 0], latent_image: ['8', 0],
      seed, steps: 20, cfg: 5, sampler_name: 'uni_pc', scheduler: 'simple', denoise: 1 }),
    10: node('VAEDecode', { samples: ['9', 0], vae: ['4', 0] }),
    11: node('CreateVideo', { images: ['10', 0], fps: 24 }),
    12: node('SaveVideo', { video: ['11', 0], filename_prefix: 'PhotoMap/clip', format: 'mp4', codec: 'h264' }),
  };
}

async function request(path, signal, body) {
  const response = await fetch(base + path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
    redirect: 'error',
    ...(body && { method: 'POST', body }),
    ...(typeof body === 'string' && { headers: { 'Content-Type': 'application/json' } }),
  });
  if (!response.ok) throw new Error('ComfyUI rejected the request. Check the Wan installation and server log.');
  return response;
}

export async function checkWan(signal) {
  for (const [name, [key, file]] of Object.entries(models)) {
    const info = await (await request('/object_info/' + name, signal)).json();
    const options = info[name]?.input.required[key];
    if (!(options?.[1]?.options ?? options?.[0])?.includes(file)) throw new Error('Missing model: ' + file);
  }
}

export async function generateClip(canvas, motion, intensity, signal, onStatus) {
  await checkWan(signal);
  const form = new FormData();
  const image = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!image) throw new Error('Could not prepare this photo.');
  form.append('image', image, 'photomap-' + crypto.randomUUID() + '.png');
  const upload = await (await request('/upload/image', signal, form)).json();
  const prompt = wanWorkflow(upload.name, canvas.width, canvas.height, motion, intensity,
    crypto.getRandomValues(new Uint32Array(1))[0]);
  const job = await (await request('/prompt', signal, JSON.stringify({ prompt }))).json();
  if (!job.prompt_id) throw new Error('ComfyUI did not accept the job.');
  const id = encodeURIComponent(job.prompt_id);
  const cancel = () => {
    // Target this job only. A global interrupt could stop another ComfyUI workflow.
    request('/jobs/' + id + '/cancel', AbortSignal.timeout(5000), '{}').catch(() => {});
  };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    return await waitForClip(id, job.prompt_id, signal, onStatus);
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}

async function waitForClip(id, jobId, signal, onStatus) {
  const start = Date.now();
  for (let i = 0; i < 900; i++) {
    onStatus('Rendering locally · ' + Math.round((Date.now() - start) / 1000) + 's');
    await new Promise(resolve => setTimeout(resolve, 2000));
    signal.throwIfAborted();
    const history = await (await request('/history/' + id, signal)).json();
    const result = history[jobId];
    if (!result) continue;
    const output = result.outputs?.['12'];
    const file = (output?.images ?? output?.videos ?? output?.gifs)?.[0];
    if (!file?.filename) throw new Error('No clip produced. Check the ComfyUI log and available GPU memory.');
    const query = new URLSearchParams({ filename: file.filename, subfolder: file.subfolder || '', type: 'output' });
    return (await request('/view?' + query, signal)).blob();
  }
  throw new Error('Still waiting after 30 minutes. Check the ComfyUI queue.');
}
