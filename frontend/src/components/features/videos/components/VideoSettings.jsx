import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { Box, Button, Checkbox, Flex, HStack, Input, SimpleGrid, Slider, SliderFilledTrack, SliderThumb, SliderTrack, Text, VStack } from '@chakra-ui/react';
import { color, radius, type } from '../../../../design/tokens';
import { audioSource, latestStart, loopDuration } from '../../../../services/video/audioProcessor';
import { loadVideoBrand } from '../utils/videoBrand';
import { candidateLimit } from '../hooks/usePhotoAnalysis';
import { createRenderer, styles } from '../utils/reel';
import { loadImage, getResolutionSettings } from '../utils/videoUtils';
import { playback } from '../utils/clipPlayback';

function Preview({ shots, resolution, title, audio }) {
  const [sound, setSound] = useState(null);
  useEffect(() => () => {
    sound?.close();
  }, [sound]);
  useEffect(() => {
    if (!audio) setSound(null);
  }, [audio]);
  const ref = useRef(null);
  const assets = useRef(null);
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [error, setError] = useState(false);
  const { width, height } = getResolutionSettings()[resolution];
  useEffect(() => {
    let cancelled = false;
    let frame, source, player;
    setError(false);
    const sample = shots.slice(0, 5);
    if (!sample.length) return;
    // Moving the music slider changes shot times, not the underlying photos.
    const urls = sample.map(shot => shot.photo.url);
    if (!assets.current || assets.current.urls.length !== urls.length ||
        urls.some((url, i) => assets.current.urls[i] !== url)) {
      assets.current = {
        urls,
        ready: Promise.all([loadVideoBrand(), ...urls.map(url => loadImage(url, 12000))]),
      };
    }
    assets.current.ready.then(async ([brand, ...images]) => {
      if (cancelled) return;
      player = playback(sample, images);
      await player.ready;
      if (cancelled) return;
      const draw = createRenderer(ref.current, sample, player.images, title, brand);
      const duration = sample.at(-1).end;
      const audible = !paused && audio && sound;
      const clock = () => audible ? sound.currentTime : performance.now() / 1000;
      const start = clock();
      let lastLoop = -1;
      const tick = () => {
        const elapsed = clock() - start;
        const loop = Math.floor(elapsed / duration);
        if (audible && loop !== lastLoop) {
          source?.stop();
          source = audioSource(sound, audio);
          source.connect(sound.destination);
          source.start(0, audio.startTime + (elapsed % duration) % loopDuration(audio));
          lastLoop = loop;
        }
        const time = paused ? 0.4 : elapsed % duration;
        try {
          player.sync(time, paused);
          draw(time);
        } catch {
          source?.stop();
          setError(true);
          return;
        }
        if (!paused) frame = requestAnimationFrame(tick);
      };
      tick();
    }).catch(() => {
      if (!cancelled) {
        assets.current = null;
        setError(true);
      }
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      player?.dispose();
      source?.stop();
    };
  }, [shots, title, paused, resolution, audio, sound]);

  return (
    <VStack flex="1" minW={0} justify="center" bg={color.bg} borderRadius={radius.md} p={3}>
      <canvas ref={ref} width={width / 3} height={height / 3}
        style={{ maxWidth: '100%', maxHeight: '40vh', borderRadius: 10, objectFit: 'contain' }} />
      {error ? <Text color={color.textSoft}>Preview unavailable</Text> : (
        <HStack>
          <Button variant="ghost" size="xs" onClick={() => setPaused(!paused)}>
            {paused ? 'Play' : 'Pause'} · First {Math.min(5, shots.length)} {shots.length === 1 ? 'photo' : 'photos'}
          </Button>
          {audio && <Button size="xs" variant="ghost" aria-pressed={!!sound} onClick={() => {
            if (sound) setSound(null);
            else {
              setSound(new AudioContext());
              setPaused(false);
            }
          }}>{sound ? 'Mute' : 'Hear preview'}</Button>}
        </HStack>
      )}
    </VStack>
  );
}

function timestamp(seconds) {
  const tenths = Math.round(seconds * 10);
  return Math.floor(tenths / 600) + ':' + ((tenths % 600) / 10).toFixed(1).padStart(4, '0');
}

export default function VideoSettings({ shots, count, settings, onChange, audio, onAudio, analyzing, animating, onStartChange }) {
  const start = audio?.startTime;
  const maxStart = audio ? latestStart(audio.buffer) : 0;
  const update = patch => onChange({ ...settings, ...patch });
  const ultra = settings.resolution.endsWith('-4k');
  const format = ultra ? (settings.resolution === 'wide-4k' ? '1080p' : 'stories-hd') : settings.resolution;
  const chooseFormat = (id, high) => {
    const uhd = { '1080p': 'wide-4k', 'stories-hd': 'stories-4k' };
    update({ resolution: high && uhd[id] ? uhd[id] : id });
  };
  return (
    <Flex direction={{ base: 'column', md: 'row' }} gap={5}>
      <Preview shots={shots} resolution={settings.resolution} title={settings.title.trim()} audio={audio} />
      <VStack flex="1.2" minW={0} align="stretch" spacing={4}>
        <Text {...type.eyebrow} color={color.primary}>Editing style</Text>
        <VStack align="stretch" spacing={2}>
          {Object.entries(styles).map(([id, style]) => {
            const selected = settings.style === id;
            return (
              <Box as="button" type="button" key={id} aria-pressed={selected}
                onClick={() => update({ style: id })} textAlign="left" px={4} py={2}
                borderRadius={radius.md} border="1px solid" borderColor={selected ? color.primary : color.hairlineMid}
                bg={selected ? 'rgba(235,181,114,0.09)' : color.surfaceSubtle} _hover={{ borderColor: color.primary }}>
                <Text fontSize="sm" fontWeight="600" color={selected ? color.primary : color.text}>{style.name}</Text>
                <Text fontSize="xs" color={color.textSoft}>{style.hint}</Text>
              </Box>
            );
          })}
        </VStack>
        <SimpleGrid columns={3} spacing={2}>
          {Object.entries({ 'stories-hd': '9:16 Reel', 'reel-standard': '4:5 Feed', '1080p': '16:9 Wide' }).map(([id, label]) => (
            <Button key={id} size="sm" fontSize="xs" px={1} aria-pressed={format === id}
              variant="outline" color={format === id ? color.primary : color.textSoft}
              borderColor={format === id ? color.primary : color.hairlineMid}
              onClick={() => chooseFormat(id, ultra)}>{label}</Button>
          ))}
        </SimpleGrid>
        {format !== 'reel-standard' && (
          <Box>
            <Checkbox size="sm" isChecked={ultra} onChange={e => chooseFormat(format, e.target.checked)}>
              Export in 4K
            </Checkbox>
            {ultra && <Text fontSize="xs" color={color.textSoft}>Larger file. AI clips are upscaled during export.</Text>}
          </Box>
        )}
        {(count > shots.length || settings.all) && (
          <Box>
            <Checkbox size="sm" isDisabled={animating} isChecked={settings.all} onChange={e => update({ all: e.target.checked })}>
              Include all {count} photos
            </Checkbox>
            {!settings.all && <Text fontSize="xs" color={color.textSoft}>Selected {shots.length} {shots.length === 1 ? 'highlight' : 'highlights'} from {Math.min(count, candidateLimit)} photos.</Text>}
          </Box>
        )}
        <Input placeholder="Opening title (optional)" aria-label="Opening title" size="sm" maxLength={44}
          value={settings.title} onChange={e => update({ title: e.target.value })} />
        <HStack>
          <Box as="label" cursor="pointer" color={color.primary} fontWeight="600" fontSize="sm"
            _focusWithin={{ outline: '2px solid' }}>
            {analyzing ? 'Analyzing…' : audio ? 'Change audio' : '+ Add audio'}
            <Input type="file" accept="audio/*" position="absolute" w="1px" h="1px" opacity={0}
              disabled={analyzing} onChange={e => {
                if (e.target.files[0]) onAudio(e.target.files[0]);
                e.target.value = '';
              }} />
          </Box>
          {audio && <Button size="xs" variant="ghost" onClick={() => onAudio(null)}>Remove</Button>}
        </HStack>
        <Text fontSize="xs" color={color.textSoft} noOfLines={1}>
          {audio ? (audio.bpm ? Math.round(audio.bpm) + ' BPM · ' : 'Onset sync · ') + audio.name
            : 'Add a track to time cuts to the music.'}
        </Text>
        {maxStart > 0 && (
          <Box>
            <HStack justify="space-between" mb={1}>
              <Text fontSize="sm" fontWeight="600">Music starts at</Text>
              <HStack>
                <Text fontSize="sm" fontVariantNumeric="tabular-nums" color={color.primary}>
                  {timestamp(start)} / {timestamp(audio.buffer.duration)}
                </Text>
                <Button size="xs" variant="ghost" isDisabled={!start} onClick={() => onStartChange(0)}>Reset</Button>
              </HStack>
            </HStack>
            <Slider aria-label="Music start time" getAriaValueText={timestamp} min={0} max={maxStart} step={0.1}
              value={start} onChange={onStartChange}>
              <SliderTrack bg={color.hairlineMid}>
                <SliderFilledTrack bg={color.primary} />
              </SliderTrack>
              <SliderThumb boxSize={4} bg={color.primary} />
            </Slider>
            {audio.buffer.duration - start < shots.at(-1)?.end && (
              <Text fontSize="xs" color={color.textSoft}>Music will loop from {timestamp(start)}.</Text>
            )}
          </Box>
        )}
      </VStack>
    </Flex>
  );
}

Preview.propTypes = {
  audio: PropTypes.shape({ startTime: PropTypes.number, buffer: PropTypes.object.isRequired }),
  shots: PropTypes.array.isRequired,
  resolution: PropTypes.string.isRequired,
  title: PropTypes.string,
};

VideoSettings.propTypes = {
  shots: PropTypes.array.isRequired,
  count: PropTypes.number.isRequired,
  settings: PropTypes.shape({
    resolution: PropTypes.string, title: PropTypes.string, style: PropTypes.string, all: PropTypes.bool,
  }).isRequired,
  onChange: PropTypes.func.isRequired,
  audio: PropTypes.shape({ name: PropTypes.string, bpm: PropTypes.number, startTime: PropTypes.number, buffer: PropTypes.shape({ duration: PropTypes.number }) }),
  onStartChange: PropTypes.func.isRequired,
  onAudio: PropTypes.func.isRequired,
  analyzing: PropTypes.bool.isRequired,
  animating: PropTypes.bool,
};
