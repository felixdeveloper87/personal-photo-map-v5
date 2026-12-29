// Short windows capture both bass attacks and broad changes in loudness.
function measureRhythm(buffer) {
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
  const size = Math.max(1, Math.round(buffer.sampleRate * 0.01));
  const step = size / buffer.sampleRate;
  const levels = [], attacks = [];
  const alpha = 1 - Math.exp(-2 * Math.PI * 160 / buffer.sampleRate);
  let low = 0, average = 0, previous = 0, previousBass = 0;
  for (let i = 0; i < left.length; i += size) {
    let sum = 0, bass = 0;
    for (let j = i; j < Math.min(i + size, left.length); j++) {
      low += alpha * ((left[j] + right[j]) * 0.5 - low);
      sum += (left[j] ** 2 + right[j] ** 2) * 0.5;
      bass += low ** 2;
    }
    const level = Math.sqrt(sum / size);
    const kick = Math.sqrt(bass / size);
    const rise = Math.max(0, level - previous) + Math.max(0, kick - previousBass);
    attacks.push(rise > Math.max(0.008, average * 0.14) ? rise / (0.04 + average) : 0);
    levels.push(level);
    previous = level;
    previousBass = kick;
    average += (level - average) * 0.08;
  }

  return { attacks, levels, step };
}

// Reuse the 10 ms measurements when trimming. Estimate the tempo from the
// remaining section so an intro with a different beat cannot steer the edit.
function rhythmFrom({ attacks, levels, step }, startTime) {
  const first = Math.round(startTime / step);
  attacks = attacks.slice(first);
  levels = levels.slice(first);
  const peaks = [];
  const impulses = new Float32Array(attacks.length);
  let last = -Infinity;
  for (let i = 0; i < attacks.length; i++) {
    if (!attacks[i] || attacks[i] < attacks[i + 1] || (i - last) * step < 0.13) continue;
    peaks.push(i * step);
    impulses[i] = Math.min(2, Math.sqrt(attacks[i]));
    last = i;
  }
  const energy = [];
  for (let i = 0; i < levels.length; i += 100) {
    const block = levels.slice(i, i + 100);
    energy.push(block.reduce((a, b) => a + b, 0) / block.length);
  }
  const reference = [...energy].sort((a, b) => a - b)[Math.floor(energy.length * 0.8)] || 1;
  const rhythm = estimateGrid(impulses, step, peaks);
  return { peaks, ...rhythm, energy: energy.map(e => Math.min(1, e / reference)) };
}

// Score repeating intervals over 60–180 BPM. Weak or irregular material keeps
// the onset-only edit. Refine the winning period to avoid drift on long tracks.
function estimateGrid(impulses, step, peaks) {
  if (peaks.length < 5) return {};
  let best = 0, period = 0;
  const onsetIndices = peaks.slice(0, 800).map(t => Math.round(t / step));
  for (let lag = Math.floor(1 / (3 * step)); lag <= Math.round(1 / step); lag++) {
    let score = 0;
    for (const i of onsetIndices) {
      const j = i + lag;
      const near = Math.max(impulses[j] || 0, 0.8 * (impulses[j - 1] || 0), 0.8 * (impulses[j + 1] || 0));
      score += impulses[i] * (near + 0.35 * (impulses[j + lag] || 0));
    }
    score *= 1 - Math.abs(lag * step - 0.5) * 0.32;
    if (score > best) {
      best = score;
      period = lag * step;
    }
  }
  if (!period) return {};
  let strength = 0, phase = 0, bpm = 0;
  const first = peaks[0];
  // A strong repeated interval may span two or three beats.
  for (let tenth = 600; tenth <= 1800; tenth++) {
    const candidate = tenth / 10;
    if (![1, 2, 3].some(multiple => Math.abs(candidate - 60 * multiple / period) <= 5)) continue;
    let x = 0, y = 0, weight = 0;
    for (const i of onsetIndices) {
      if (i * step > first + 45) break;
      const angle = 2 * Math.PI * i * step * candidate / 60;
      x += impulses[i] * Math.cos(angle);
      y += impulses[i] * Math.sin(angle);
      weight += impulses[i];
    }
    const confidence = Math.hypot(x, y) / weight;
    if (confidence > strength) {
      strength = confidence;
      phase = Math.atan2(y, x) / (2 * Math.PI);
      bpm = Math.round(candidate * 10) / 10;
    }
  }
  if (strength < 0.32 || peaks.at(-1) - first < 1.3) return {};
  const interval = 60 / bpm;
  const beats = [];
  let cursor = 0;
  for (let t = (Math.round(first / interval - phase) + phase) * interval; t <= peaks.at(-1) + 0.06; t += interval) {
    while (cursor + 1 < peaks.length && Math.abs(peaks[cursor + 1] - t) < Math.abs(peaks[cursor] - t)) cursor++;
    const error = peaks[cursor] - t;
    if (Math.abs(error) < 0.09) {
      beats.push(peaks[cursor]);
      t += error * 0.25;
    } else if (Math.abs(error) < interval * 2) beats.push(t);
  }
  return { bpm, beats };
}

export const analyzeRhythm = buffer => rhythmFrom(measureRhythm(buffer), 0);
export const detectPeaks = buffer => analyzeRhythm(buffer).peaks;

export async function analyzeAudio(file) {
  const context = new OfflineAudioContext(2, 1, 44100);
  const buffer = await context.decodeAudioData(await file.arrayBuffer());
  return audioAt({ buffer, name: file.name });
}

export function latestStart(buffer) {
  return Math.max(0, Math.floor((buffer.duration - 1) * 10) / 10);
}

export function audioAt({ buffer, name, measurements = measureRhythm(buffer) }, seconds = 0) {
  const startTime = Math.max(0, Math.min(latestStart(buffer), Math.round(seconds * 10) / 10));
  return { buffer, name, measurements, startTime, ...rhythmFrom(measurements, startTime) };
}

export const loopDuration = audio => audio.buffer.duration - (audio.startTime ?? 0);

export function audioSource(context, audio) {
  const source = context.createBufferSource();
  source.buffer = audio.buffer;
  source.loop = true;
  source.loopStart = audio.startTime;
  source.loopEnd = audio.buffer.duration;
  return source;
}

export function soundtrack(context, audio, duration) {
  const source = audioSource(context, audio);
  const gain = context.createGain();
  const output = context.createMediaStreamDestination();
  source.connect(gain).connect(output);
  return {
    stream: output.stream,
    start() {
      const now = context.currentTime;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.85, now + 0.1);
      gain.gain.setValueAtTime(0.85, now + duration - 0.65);
      gain.gain.linearRampToValueAtTime(0, now + duration);
      source.start(now, audio.startTime);
    },
  };
}
