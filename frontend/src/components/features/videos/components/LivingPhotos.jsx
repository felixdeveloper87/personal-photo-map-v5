import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Box, Button, Flex, HStack, Image, Select, Text, VStack } from '@chakra-ui/react';
import { color, radius, type } from '../../../../design/tokens';
import { generateClip, movements, suggestedPhoto } from '../utils/livingPhoto';
import { loadImage } from '../utils/videoUtils';

function ClipPreview({ blob }) {
  const [url, setUrl] = useState();
  useEffect(() => {
    const src = URL.createObjectURL(blob);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [blob]);
  return <Box as="video" src={url} controls autoPlay muted loop playsInline maxH="220px" w="100%" />;
}
ClipPreview.propTypes = { blob: PropTypes.object.isRequired };

export default function LivingPhotos({ shots, clips, onChange, onBusy }) {
  const [enabled, enable] = useState(false);
  const [selected, select] = useState('');
  const [motion, setMotion] = useState('ambient');
  const [intensity, setIntensity] = useState('subtle');
  const [draft, setDraft] = useState(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const active = useRef(null);
  useEffect(() => () => active.current?.abort(), []);
  const photo = shots.find(s => s.photo.url === selected)?.photo ?? suggestedPhoto(shots);
  const url = photo?.url;
  const candidate = draft?.url === url ? draft?.blob : null;
  const approved = clips.get(url);
  const count = shots.filter(s => clips.has(s.photo.url)).length;

  async function animate() {
    const controller = new AbortController();
    active.current = controller;
    setStatus('Connecting to local ComfyUI…');
    setError('');
    onBusy(true);
    try {
      const img = await loadImage(url, 12000);
      controller.signal.throwIfAborted();
      // Rasterize a small copy without EXIF, GPS, file name or the original URL.
      const canvas = document.createElement('canvas');
      const ratio = 768 / Math.max(img.width, img.height);
      canvas.width = Math.max(32, Math.round(img.width * ratio / 32) * 32);
      canvas.height = Math.max(32, Math.round(img.height * ratio / 32) * 32);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await generateClip(canvas, motion, intensity, controller.signal, setStatus);
      controller.signal.throwIfAborted();
      setDraft({ url, blob });
    } catch (e) {
      if (!controller.signal.aborted) {
        setError(e instanceof TypeError ? 'Start PhotoMap AI on this PC and allow local network access. Your photos still work without it.' : e.message);
      }
    } finally {
      active.current = null;
      setStatus('');
      onBusy(false);
    }
  }

  function apply(blob) {
    const next = new Map(clips);
    if (blob) next.set(url, blob);
    else next.delete(url);
    onChange(next);
    setDraft(null);
  }

  return (
    <VStack align="stretch" spacing={3} border="1px solid" borderColor={color.hairlineMid} borderRadius={radius.md} p={4}>
      <HStack justify="space-between">
        <Text {...type.eyebrow} color={color.primary}>Living photos · Local AI</Text>
        <Button size="sm" variant="outline" aria-expanded={enabled} isDisabled={!!status || !url}
          onClick={() => enable(!enabled)}>{enabled ? 'Collapse' : 'Animate a photo'}</Button>
      </HStack>
      <Text fontSize="xs" color={color.textSoft}>
        {count ? count + ' animated · ' : ''}Only approved clips appear in the edit. Originals stay unchanged.
      </Text>
      {enabled && url && <>
        <Flex gap={2} overflowX="auto" pb={2}>
          {shots.map(({ photo: item }, i) => (
            <Box as="button" type="button" key={i} flexShrink={0} position="relative" disabled={!!status}
              aria-label={'Photo ' + (i + 1)} aria-pressed={item.url === url}
              onClick={() => { select(item.url); setError(''); }}
              border="2px solid" borderColor={item.url === url ? color.primary : 'transparent'} borderRadius={radius.md} overflow="hidden">
              <Image loading="lazy" src={item.url} alt="" boxSize="64px" objectFit="cover" />
              {clips.has(item.url) && <Box position="absolute" bottom={0} right={0} bg="blackAlpha.800" color="white" px={1}>✓</Box>}
            </Box>
          ))}
        </Flex>
        <Text fontSize="xs" color={color.textSoft}>
          Wan 2.2 on this PC saves a resized copy and a 2s clip in ComfyUI. AI may change faces or details.
        </Text>
        <HStack>
          <Select size="sm" aria-label="Movement" value={motion} isDisabled={!!status} onChange={e => setMotion(e.target.value)}>
            {Object.entries(movements).map(([id, [name]]) => <option key={id} value={id}>{name}</option>)}
          </Select>
          <Select size="sm" aria-label="Intensity" value={intensity} isDisabled={!!status} onChange={e => setIntensity(e.target.value)}>
            <option value="subtle">Subtle</option>
            <option value="natural">More motion</option>
          </Select>
        </HStack>
        {(candidate || approved) && <ClipPreview blob={candidate || approved} />}
        {error && <Text role="alert" fontSize="sm" color="orange.300">{error}</Text>}
        {status ? <HStack justify="space-between">
          <Text fontSize="sm" role="status">{status}</Text>
          <Button size="sm" onClick={() => { active.current?.abort(); setError('Cancellation requested. Check ComfyUI if the job keeps running.'); }}>Cancel clip</Button>
        </HStack> : <Flex gap={2} wrap="wrap">
          <Button size="sm" onClick={animate}>{candidate || approved ? 'Try again' : 'Generate clip'}</Button>
          {candidate && <>
            <Button size="sm" onClick={() => apply(candidate)}>Use clip</Button>
            <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>Discard</Button>
          </>}
          {!candidate && approved && <Button size="sm" variant="outline" onClick={() => apply(null)}>Restore photo</Button>}
        </Flex>}
      </>}
    </VStack>
  );
}
LivingPhotos.propTypes = {
  shots: PropTypes.array.isRequired, clips: PropTypes.instanceOf(Map).isRequired,
  onChange: PropTypes.func.isRequired, onBusy: PropTypes.func.isRequired,
};
