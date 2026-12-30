import PropTypes from 'prop-types';
/**
 * Componente principal do gerador de vídeo timeline (Refatorado) — Atlas UI
 */

import { useState, useContext, useMemo } from 'react';
import { Box, Button, HStack, SimpleGrid, Text, VStack, useToast } from '@chakra-ui/react';
import { HiArrowDownTray, HiFilm, HiStop } from 'react-icons/hi2';
import { AuthContext } from '../../../../context/AuthContext';
import { useVideoGenerator } from '../hooks/useVideoGenerator';
import VideoSettings from './VideoSettings';
import VideoPhotoPicker from './VideoPhotoPicker';
import { initialSelection, videoPhotos } from '../utils/videoSelection';
import LivingPhotos from './LivingPhotos';
import ModalButton from '../../../modals/ModalButton';
import { ModalActions, ModalNotice, Panel, ToneBadge, ToneProgress } from '../../../modals/ModalKit';
import { color, radius, type } from '../../../../design/tokens';

import { analyzeAudio, audioAt } from '../../../../services/video/audioProcessor';
import { planEdit } from '../utils/reel';
import { usePhotoAnalysis } from '../hooks/usePhotoAnalysis';

const TimelineVideoGenerator = ({ images, onClose, selectedIds }) => {
  const toast = useToast();
  const { isLoggedIn } = useContext(AuthContext);

  const {
    canvasRef,
    resetVideo,
    isGenerating,
    progress,
    stage,
    videoUrl,
    isConverting,
    conversionProgress,
    mp4VideoUrl,
    generateVideo,
    downloadVideo,
    stopGeneration,
  } = useVideoGenerator();

  const [settings, setSettings] = useState({ style: 'travel', resolution: 'stories-hd', title: '' });
  const [selection, setSelection] = useState(() => initialSelection(images, selectedIds));
  const [picking, setPicking] = useState(false);
  const chosen = useMemo(() => videoPhotos(images, selection), [images, selection]);
  const highlights = selection === 'highlights';
  const [audio, setAudio] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [clips, setClips] = useState(() => new Map());
  const [drafts, setDrafts] = useState(() => new Map());
  const [animating, setAnimating] = useState(false);
  const { photos, pending, progress: checked, total, notice, skipAnalysis } =
    usePhotoAnalysis(chosen, !highlights, isLoggedIn);
  const shots = useMemo(() => planEdit(photos, settings.style, audio, settings.title.trim(), clips),
    [photos, settings.style, audio, settings.title, clips]);
  const seconds = Math.round(shots.at(-1)?.end || 0);
  const animated = shots.filter(shot => shot.clip).length;
  const unreviewed = shots.filter(shot => drafts.has(shot.photo.url)).length;

  async function changeAudio(file) {
    setAudio(null);
    if (!file) return;
    setAnalyzing(true);
    try {
      setAudio(await analyzeAudio(file));
    } catch {
      toast({ title: 'Could not read audio. Try another file.', status: 'error' });
    } finally {
      setAnalyzing(false);
    }
  }

  if (!isLoggedIn) {
    return (
      <ModalNotice tone="warning" title="Sign in required">
        You need to be logged in to generate timeline videos.
      </ModalNotice>
    );
  }

  const isBusy = isGenerating || isConverting;

  if (picking) {
    return <VideoPhotoPicker images={images} initial={highlights ? [] : chosen}
      onCancel={() => setPicking(false)}
      onApply={keys => { setSelection(keys); setPicking(false); }} />;
  }

  return (
    <Panel p={0} display="flex" flexDirection="column" h="100%" overflow="hidden">
      {/* Scrollable content */}
      <Box flex="1" overflowY="auto" p={{ base: 4, md: 6 }}>
        <VStack spacing={{ base: 5, md: 6 }} align="stretch">
          <HStack justify="space-between">
            <Text {...type.eyebrow} color={color.primary}>Your edit</Text>
            <Text fontSize="sm" color={color.textSoft}>
              {shots.length} {shots.length === 1 ? 'photo' : 'photos'} · {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
            </Text>
          </HStack>
          {!isBusy && !videoUrl && (
            <Box>
              <SimpleGrid columns={3} gap={2}>
                {[
                  ['highlights', 'Highlights'],
                  ['all', 'All photos (' + images.length + ')'],
                  ['manual', selection instanceof Set ? 'Edit selection' : 'Choose photos'],
                ].map(([id, label]) => {
                  const active = id === 'manual' ? selection instanceof Set : selection === id;
                  return <Button key={id} size="sm" variant="outline" px={1} h="auto" minH={9} whiteSpace="normal"
                    color={active ? color.primary : color.textSoft} borderColor={active ? color.primary : color.hairlineMid}
                    aria-pressed={active} isDisabled={animating}
                    onClick={() => id === 'manual' ? setPicking(true) : setSelection(id)}>{label}</Button>;
                })}
              </SimpleGrid>
              <Text mt={2} fontSize="xs" color={color.textSoft}>
                {highlights ? 'Automatic highlights · Similar photos may be skipped.'
                  : 'Every selected photo will appear in chronological order.'}
              </Text>
            </Box>
          )}
          {pending && (
            <Box aria-live="polite">
              <HStack justify="space-between" mb={2}>
                <Text fontSize="sm">Analyzing photos on this device · {checked}/{total}</Text>
                <ModalButton variant="secondary" size="sm" onClick={skipAnalysis}>Skip</ModalButton>
              </HStack>
              <ToneProgress value={checked / total * 100} tone="brand" h="5px" />
            </Box>
          )}
          {!pending && notice && <Text fontSize="xs" color={color.textSoft}>{notice}</Text>}
          {!isBusy && !videoUrl && (
            <VideoSettings shots={shots} settings={settings} onChange={setSettings}
              audio={audio} onAudio={changeAudio} analyzing={analyzing}
              onStartChange={seconds => setAudio(audioAt(audio, seconds))} />
          )}

          {!isBusy && !videoUrl && !pending && (
            <LivingPhotos shots={shots} clips={clips} onChange={setClips} onBusy={setAnimating}
              drafts={drafts} setDrafts={setDrafts} />
          )}

          {/* Hidden canvas used for rendering */}
          <canvas ref={canvasRef} style={{ display: 'none' }} />

          {isGenerating && (
            <Panel tone="brand">
              <HStack justify="space-between" mb={3}>
                <Text fontWeight="600" color={color.text} fontSize="sm">
                  {progress === 100 ? 'Finalizing video…' : stage + '…'}
                </Text>
                <Text {...type.data} fontSize="sm" color={color.primary}>
                  {progress}%
                </Text>
              </HStack>
              <ToneProgress value={progress} tone={progress === 100 ? 'success' : 'brand'} h="8px" />
              {progress < 100 && stage === 'Recording video' && (
                <Text fontSize="xs" color={color.textMuted} mt={2.5}>
                  Keep this tab visible while recording.
                </Text>
              )}
            </Panel>
          )}

          {isConverting && (
            <Panel tone="teal">
              <HStack justify="space-between" mb={3}>
                <Text fontWeight="600" color={color.text} fontSize="sm">
                  {conversionProgress === 100 ? 'Finalizing MP4 conversion…' : 'Converting to MP4…'}
                </Text>
                <Text {...type.data} fontSize="sm" color={color.accent}>
                  {conversionProgress}%
                </Text>
              </HStack>
              <ToneProgress value={conversionProgress} tone="teal" h="8px" />
              <Text fontSize="xs" color={color.textMuted} mt={2.5}>
                Converting for iPhone compatibility…
              </Text>
            </Panel>
          )}

          {videoUrl && (
            <VStack spacing={3}>
              <HStack spacing={2}>
                <ToneBadge tone="success">Video ready</ToneBadge>
                {mp4VideoUrl && <ToneBadge tone="teal">MP4 · Mobile ready</ToneBadge>}
              </HStack>
              <Box
                as="video"
                playsInline
                maxH="48vh"
                src={mp4VideoUrl || videoUrl}
                controls
                w="100%"
                maxW="420px"
                borderRadius={radius.md}
                border="1px solid"
                borderColor={color.hairlineMid}
                bg="black"
              />
              <Text fontSize="xs" color={color.textMuted} textAlign="center">
                {mp4VideoUrl ? 'Tap "Share video" to save or share it.' : 'Format: WebM (browser compatible)'}
              </Text>
            </VStack>
          )}
        </VStack>
      </Box>

      {/* Sticky actions */}
      <Box borderTop="1px solid" borderColor={color.hairline} bg="rgba(8,10,15,0.35)" p={{ base: 4, md: 5 }}>
        {!isBusy && !videoUrl && unreviewed > 0 && (
          <Text role="status" color={color.primary} fontSize="sm" mb={2}>
            {unreviewed} {unreviewed === 1 ? 'preview excluded' : 'previews excluded'}. Select “Use clip” to include each one.
          </Text>
        )}
        <ModalActions align="center">
          {onClose && (
            <ModalButton variant="secondary" size="lg" onClick={onClose}>
              Close
            </ModalButton>
          )}

          {!isBusy && !videoUrl && (
            <ModalButton
              variant="primary"
              size="lg"
              leftIcon={<HiFilm />}
              onClick={() => generateVideo(shots, { ...settings, title: settings.title.trim() }, audio)}
              isDisabled={!shots.length || analyzing || pending || animating}
            >
              {animated ? 'Create video · ' + animated + (animated === 1 ? ' animation' : ' animations') : 'Create video'}
            </ModalButton>
          )}

          {isBusy && (
            <ModalButton variant="danger" size="lg" leftIcon={<HiStop />} onClick={stopGeneration}>
              Stop generation
            </ModalButton>
          )}

          {videoUrl && <ModalButton variant="secondary" size="lg" onClick={resetVideo}>Edit again</ModalButton>}
          {videoUrl && !isConverting && (
            <ModalButton variant="primary" size="lg" leftIcon={<HiArrowDownTray />} onClick={downloadVideo}>
              Share video
            </ModalButton>
          )}
        </ModalActions>
      </Box>
    </Panel>
  );
};

export default TimelineVideoGenerator;

TimelineVideoGenerator.propTypes = {
  images: PropTypes.array.isRequired,
  selectedIds: PropTypes.array,
  onClose: PropTypes.func,
};
