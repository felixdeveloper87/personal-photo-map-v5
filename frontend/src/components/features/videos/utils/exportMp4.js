import { AudioBufferSource, BlobSource, BufferTarget, CanvasSink, CanvasSource, Input,
  MP4, Mp4OutputFormat, Output, canEncodeAudio, canEncodeVideo } from 'mediabunny';
import { audioSource } from '../../../../services/video/audioProcessor.js';
import { createRenderer } from './reelRenderer.js';

const fps = 30;

async function mix(audio, duration) {
  const context = new OfflineAudioContext(2, Math.ceil(duration * 44100), 44100);
  const source = audioSource(context, audio);
  const gain = context.createGain();
  source.connect(gain).connect(context.destination);
  gain.gain.setValueAtTime(0, 0);
  gain.gain.linearRampToValueAtTime(0.85, 0.1);
  gain.gain.setValueAtTime(0.85, duration - 0.65);
  gain.gain.linearRampToValueAtTime(0, duration);
  source.start(0, audio.startTime);
  return context.startRendering();
}

// Decode sequentially, including both sides of a dissolve. Avoid keeping a
// whole decoded movie in memory or depending on a playing video's wall clock.
async function* clipFrames(shot, next) {
  const input = new Input({ formats: [MP4], source: new BlobSource(shot.clip) });
  try {
    const track = await input.getPrimaryVideoTrack();
    const sink = new CanvasSink(track, { poolSize: 2 });
    const duration = await track.computeDuration();
    const first = Math.ceil((shot.start - shot.blend / 2) * fps);
    const last = Math.ceil((shot.end + (next?.blend ?? 0) / 2) * fps);
    const times = Array.from({ length: last - first }, (_, i) => duration * i / (last - first));
    for await (const frame of sink.canvasesAtTimestamps(times)) {
      if (!frame) throw new Error('Missing video frame');
      yield frame.canvas;
    }
  } finally {
    input.dispose();
  }
}

export async function exportMp4(canvas, shots, photos, title, brand, audio, signal, progress) {
  const { width, height } = canvas;
  const bitrate = Math.round(width * height * 6);
  if (!await canEncodeVideo('avc', { width, height, bitrate, frameRate: fps })) return null;
  if (audio && !await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 44100 })) return null;
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const video = new CanvasSource(canvas, { codec: 'avc', bitrate });
  output.addVideoTrack(video, { frameRate: fps });
  const sound = audio && new AudioBufferSource({ codec: 'aac', bitrate: 192000 });
  if (sound) output.addAudioTrack(sound);
  const duration = shots.at(-1).end;
  const frames = Math.ceil(duration * fps);
  const images = [...photos];
  const render = createRenderer(canvas, shots, images, title, brand);
  const clips = shots.flatMap((s, i) => s.clip ? [{
    i, start: Math.ceil((s.start - s.blend / 2) * fps),
    end: Math.ceil((s.end + (shots[i + 1]?.blend ?? 0) / 2) * fps),
    source: clipFrames(s, shots[i + 1]),
  }] : []);
  try {
    signal.throwIfAborted();
    await output.start();
    if (sound) {
      await sound.add(await mix(audio, duration));
      sound.close();
    }
    for (let frame = 0; frame < frames; frame++) {
      signal.throwIfAborted();
      for (const clip of clips) {
        if (frame >= clip.start && frame < clip.end) {
          images[clip.i] = (await clip.source.next()).value;
          if (frame === clip.end - 1) await clip.source.return();
        }
      }
      render(frame / fps);
      await video.add(frame / fps, 1 / fps);
      progress((frame + 1) / frames);
    }
    await output.finalize();
    return new Blob([output.target.buffer], { type: 'video/mp4' });
  } finally {
    await Promise.all(clips.map(c => c.source.return()));
    if (output.state !== 'finalized') await output.cancel();
  }
}
