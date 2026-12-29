import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { Box, Button, Checkbox, Flex, HStack, Input, SimpleGrid, Text, VStack } from '@chakra-ui/react';
import { color, radius, type } from '../../../../design/tokens';
import { createRenderer, styles, highlightLimit } from '../utils/reel';
import { loadImage, getResolutionSettings } from '../utils/videoUtils';

function Preview({ shots, resolution, title }) {
  const ref = useRef(null);
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [error, setError] = useState(false);
  const { width, height } = getResolutionSettings()[resolution];
  useEffect(() => {
    let cancelled = false;
    let frame;
    setError(false);
    const sample = shots.slice(0, 5);
    if (!sample.length) return;
    Promise.all(sample.map(shot => loadImage(shot.photo.url, 12000))).then(images => {
      if (cancelled) return;
      const draw = createRenderer(ref.current, sample, images, title);
      const start = performance.now();
      const tick = () => {
        draw(paused ? 0.4 : ((performance.now() - start) / 1000) % sample.at(-1).end);
        if (!paused) frame = requestAnimationFrame(tick);
      };
      tick();
    }).catch(() => {
      if (!cancelled) setError(true);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [shots, title, paused, resolution]);

  return (
    <VStack flex="1" minW={0} justify="center" bg={color.bg} borderRadius={radius.md} p={3}>
      <canvas ref={ref} width={width / 3} height={height / 3}
        style={{ maxWidth: '100%', maxHeight: '40vh', borderRadius: 10, objectFit: 'contain' }} />
      {error ? <Text color={color.textSoft}>Preview unavailable</Text> : (
        <Button variant="ghost" size="xs" onClick={() => setPaused(!paused)}>
          {paused ? 'Play' : 'Pause'} · Silent preview · First {Math.min(5, shots.length)} photos
        </Button>
      )}
    </VStack>
  );
}

export default function VideoSettings({ shots, count, settings, onChange, audioName, onAudio, analyzing }) {
  const update = patch => onChange({ ...settings, ...patch });
  return (
    <Flex direction={{ base: 'column', md: 'row' }} gap={5}>
      <Preview shots={shots} resolution={settings.resolution} title={settings.title} />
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
            <Button key={id} size="sm" fontSize="xs" px={1} aria-pressed={settings.resolution === id}
              variant="outline" color={settings.resolution === id ? color.primary : color.textSoft}
              borderColor={settings.resolution === id ? color.primary : color.hairlineMid}
              onClick={() => update({ resolution: id })}>{label}</Button>
          ))}
        </SimpleGrid>
        {count > highlightLimit && (
          <Box>
            <Checkbox size="sm" isChecked={settings.all} onChange={e => update({ all: e.target.checked })}>
              Include all {count} photos
            </Checkbox>
            {!settings.all && <Text fontSize="xs" color={color.textSoft}>Using {highlightLimit} photos evenly spaced across your timeline.</Text>}
          </Box>
        )}
        <Input placeholder="Opening title (optional)" aria-label="Opening title" size="sm" maxLength={44}
          value={settings.title} onChange={e => update({ title: e.target.value })} />
        <HStack>
          <Box as="label" cursor="pointer" color={color.primary} fontWeight="600" fontSize="sm"
            _focusWithin={{ outline: '2px solid' }}>
            {analyzing ? 'Analyzing…' : audioName ? 'Change audio' : '+ Add audio'}
            <Input type="file" accept="audio/*" position="absolute" w="1px" h="1px" opacity={0}
              disabled={analyzing} onChange={e => {
                if (e.target.files[0]) onAudio(e.target.files[0]);
                e.target.value = '';
              }} />
          </Box>
          {audioName && <Button size="xs" variant="ghost" onClick={() => onAudio(null)}>Remove</Button>}
        </HStack>
        <Text fontSize="xs" color={color.textSoft} noOfLines={1}>
          {audioName || 'Add a track to time cuts to the music.'}
        </Text>
      </VStack>
    </Flex>
  );
}

Preview.propTypes = {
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
  audioName: PropTypes.string,
  onAudio: PropTypes.func.isRequired,
  analyzing: PropTypes.bool.isRequired,
};
