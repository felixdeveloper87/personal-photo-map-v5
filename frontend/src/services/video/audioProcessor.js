// Detect sudden energy increases in 20 ms windows of the user's recording.
export function detectPeaks(buffer) {
  const samples = buffer.getChannelData(0);
  const size = Math.round(buffer.sampleRate * 0.02);
  const peaks = [];
  let average = 0;
  let previous = 0;
  for (let i = 0; i + size <= samples.length; i += size) {
    let sum = 0;
    for (let j = i; j < i + size; j++) sum += samples[j] ** 2;
    const level = Math.sqrt(sum / size);
    const time = i / buffer.sampleRate;
    if (level > Math.max(0.025, average * 1.35, previous * 1.18) && time - (peaks.at(-1) ?? -1) > 0.19) {
      peaks.push(time);
    }
    previous = level;
    average += (level - average) * 0.15;
  }
  return peaks;
}

export async function analyzeAudio(file) {
  const context = new OfflineAudioContext(2, 1, 44100);
  const buffer = await context.decodeAudioData(await file.arrayBuffer());
  return { buffer, peaks: detectPeaks(buffer) };
}

export function soundtrack(context, buffer, duration) {
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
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
      source.start(now);
    },
  };
}