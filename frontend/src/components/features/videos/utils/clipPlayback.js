// Preview and real-time recorder fallback. Each shot owns its own playback clock.
export function playback(shots, photos) {
  const images = [...photos];
  const clips = shots.flatMap((shot, index) => {
    if (!shot.clip) return [];
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const ready = new Promise((resolve, reject) => {
      video.onloadeddata = () => {
        video.width = video.videoWidth;
        video.height = video.videoHeight;
        images[index] = video;
        resolve();
      };
      video.onerror = () => reject(new Error('Could not play the selected clip.'));
    });
    video.src = URL.createObjectURL(shot.clip);
    const start = shot.start - shot.blend / 2;
    const end = shot.end + (shots[index + 1]?.blend ?? 0) / 2;
    return [{ video, start, end, ready, playing: false }];
  });
  let last = -1;
  let playbackError;
  return {
    images,
    ready: Promise.all(clips.map(c => c.ready)),
    sync(time, paused = false) {
      if (playbackError) throw playbackError;
      for (const clip of clips) {
        const { video, start, end } = clip;
        if (time < start || time >= end || time < last) {
          if (clip.playing) video.pause();
          clip.playing = false;
        }
        if (time < start || time >= end || clip.playing || paused) continue;
        video.playbackRate = Math.max(0.25, Math.min(8, video.duration / (end - start)));
        video.currentTime = (time - start) * video.playbackRate;
        video.play().catch(error => {
          if (error.name !== 'AbortError') playbackError = error;
          clip.playing = false;
        });
        clip.playing = true;
      }
      last = time;
    },
    dispose() {
      for (const { video } of clips) {
        video.pause();
        URL.revokeObjectURL(video.src);
        video.removeAttribute('src');
        video.load();
      }
    },
  };
}
