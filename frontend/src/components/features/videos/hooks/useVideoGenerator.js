import { useState, useRef, useCallback, useEffect } from 'react';
import { useToast } from '@chakra-ui/react';
import { soundtrack } from '../../../../services/video/audioProcessor';
import { loadImage, getMediaRecorderOptions, initializeFFmpeg, convertWebMToMP4,
  getResolutionSettings, generateFileName, downloadBlob } from '../utils/videoUtils';
import { loadVideoBrand } from '../utils/videoBrand';
import { createRenderer } from '../utils/reel';
import { playback } from '../utils/clipPlayback';

async function prepareImages(shots, signal, onProgress) {
  const images = [];
  for (let i = 0; i < shots.length; i += 4) {
    signal.throwIfAborted();
    const batch = await Promise.all(shots.slice(i, i + 4).map(({ photo }) => loadImage(photo.url, 12000)));
    images.push(...batch);
    onProgress(images.length / shots.length);
  }
  return images;
}

function record(canvas, render, duration, music, signal, onProgress) {
  render(0);
  const stream = canvas.captureStream(30);
  for (const track of music?.stream.getAudioTracks() ?? []) stream.addTrack(track);
  return new Promise((resolve, reject) => {
    const recorder = new MediaRecorder(stream, getMediaRecorderOptions(Math.max(8000000, canvas.width * canvas.height * 5)));
    const chunks = [];
    let frame;
    const stop = () => {
      cancelAnimationFrame(frame);
      if (recorder.state !== 'inactive') recorder.stop();
    };
    signal.addEventListener('abort', stop, { once: true });
    recorder.ondataavailable = e => {
      if (e.data.size) chunks.push(e.data);
    };
    recorder.onerror = e => reject(e.error);
    recorder.onstop = () => {
      signal.removeEventListener('abort', stop);
      if (!chunks.length) reject(new Error('Empty recording'));
      const type = recorder.mimeType.split(';')[0] || chunks[0]?.type;
      resolve(new Blob(chunks, { type }));
    };
    recorder.start();
    music?.start();
    const start = performance.now();
    let last = -1;
    const tick = () => {
      try {
        const elapsed = (performance.now() - start) / 1000;
        if (elapsed >= duration) return stop();
        const current = Math.floor(elapsed * 30);
        if (current !== last) {
          render(elapsed);
          onProgress(elapsed / duration);
          last = current;
        }
        frame = requestAnimationFrame(tick);
      } catch (error) {
        stop();
        reject(error);
      }
    };
    tick();
  }).finally(() => stream.getTracks().forEach(track => track.stop()));
}

export const useVideoGenerator = () => {
  const toast = useToast();
  const canvasRef = useRef(null);
  const active = useRef(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [videoUrl, setVideoUrl] = useState(null);
  const [isConverting, setIsConverting] = useState(false);
  const [conversionProgress, setConversionProgress] = useState(0);
  const [mp4VideoUrl, setMp4VideoUrl] = useState(null);

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
  }, [videoUrl]);

  function resetVideo() {
    setVideoUrl(null);
    setMp4VideoUrl(null);
  }

  async function generateVideo(shots, { resolution, title }, audio) {
    if (!shots.length || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setIsGenerating(true);
    setStage('Preparing photos');
    setProgress(0);
    let context, player;
    try {
      if (audio) {
        context = new AudioContext();
        await context.resume();
      }
      const canvas = canvasRef.current;
      Object.assign(canvas, getResolutionSettings()[resolution]);
      const brand = await loadVideoBrand();
      const images = await prepareImages(shots, signal, p => {
        if (!signal.aborted) setProgress(Math.round(p * 10));
      });
      signal.throwIfAborted();
      const duration = shots.at(-1).end;
      const report = p => {
        if (!signal.aborted) setProgress(10 + Math.round(p * 90));
      };
      let blob;
      if (window.VideoEncoder) {
        setStage('Encoding MP4');
        try {
          const { exportMp4 } = await import('../utils/exportMp4');
          blob = await exportMp4(canvas, shots, images, title, brand, audio, signal, report);
        } catch (error) {
          signal.throwIfAborted();
          console.warn('Using real-time video recording', error);
        }
      }
      if (!blob) {
        signal.throwIfAborted();
        setStage('Recording video');
        player = playback(shots, images);
        await player.ready;
        signal.throwIfAborted();
        const draw = createRenderer(canvas, shots, player.images, title, brand);
        const music = audio && soundtrack(context, audio, duration);
        blob = await record(canvas, time => {
          player.sync(time);
          draw(time);
        }, duration, music, signal, report);
      }
      signal.throwIfAborted();
      if (!blob.type.includes('mp4')) {
        setIsGenerating(false);
        setIsConverting(true);
        setConversionProgress(0);
        let ffmpeg;
        try {
          ffmpeg = await initializeFFmpeg();
          signal.throwIfAborted();
          signal.addEventListener('abort', () => ffmpeg.terminate(), { once: true });
          blob = await convertWebMToMP4(blob, ffmpeg, value => {
            if (!signal.aborted) setConversionProgress(Math.min(100, Math.max(value, 0)));
          });
        } catch {
          if (!signal.aborted) toast({ title: 'MP4 unavailable. Your WebM is ready.', status: 'warning' });
        } finally {
          ffmpeg?.terminate();
        }
      }
      signal.throwIfAborted();
      const url = URL.createObjectURL(blob);
      setVideoUrl(url);
      if (blob.type.includes('mp4')) setMp4VideoUrl(url);
    } catch (error) {
      if (!signal.aborted) {
        console.error(error);
        toast({ title: 'Could not create video', description: 'Check that the selected photos load and try again.', status: 'error' });
      }
    } finally {
      player?.dispose();
      context?.close();
      if (active.current === controller) {
        active.current = null;
        setIsGenerating(false);
        setIsConverting(false);
      }
    }
  }

  const downloadVideo = useCallback(async () => {
    const urlToDownload = mp4VideoUrl || videoUrl;
    const isMP4 = !!mp4VideoUrl;
    
    if (!urlToDownload) return;
    
    const filename = generateFileName(isMP4);
    
    try {
      // Check if mobile device
      const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
      
      // Fetch the video as a blob
      const response = await fetch(urlToDownload);
      const blob = await response.blob();
      
      // Use Web Share API for mobile devices (iOS and Android)
      if (isMobile && navigator.share && navigator.canShare) {
        try {
          const file = new File([blob], filename, { type: blob.type });
          
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: 'Video',
            });
            
            toast({
              title: 'Share opened',
              description: 'Use "Save to Files" or share to your preferred app',
              status: 'success',
              duration: 3000,
              isClosable: true,
            });
            return;
          }
        } catch (shareError) {
          if (shareError.name === 'AbortError') {
            toast({
              title: 'Share cancelled',
              status: 'info',
              duration: 2000,
              isClosable: true,
            });
            return;
          }
          // Continue to standard download if share fails
          console.warn('Share failed, falling back to download:', shareError);
        }
      }
      
      // Standard download for desktop or when Web Share is not available
      downloadBlob(blob, filename);
      
      toast({
        title: 'Download iniciado!',
        description: `Fazendo download do vídeo em formato ${isMP4 ? 'MP4' : 'WebM'}`,
        status: 'success',
        duration: 3000,
        isClosable: true,
      });
    } catch (error) {
      console.error('Erro no download:', error);
      toast({
        title: 'Erro no download',
        description: 'Não foi possível fazer o download do vídeo',
        status: 'error',
        duration: 3000,
      });
    }
  }, [mp4VideoUrl, videoUrl, toast]);

  function stopGeneration() {
    active.current?.abort();
  }

  return { canvasRef, isGenerating, progress, stage, videoUrl, isConverting, conversionProgress,
    mp4VideoUrl, generateVideo, downloadVideo, stopGeneration, resetVideo };
};
