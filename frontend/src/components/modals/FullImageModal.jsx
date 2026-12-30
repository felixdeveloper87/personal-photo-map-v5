import { memo, useEffect, useCallback } from 'react';
import PropTypes from 'prop-types';
import {
  Modal, ModalOverlay, ModalContent, ModalBody, IconButton,
  Button, Flex, Image, Box, Spinner, Center, Text, HStack,
} from '@chakra-ui/react';
import { FiMinus, FiPlus, FiX, FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import usePhotoGestures, { MAX_SCALE } from './usePhotoGestures';
import PhotoWatermark from '../ui/PhotoWatermark';
import logo from '../../assets/logo.png';
import { color, font, type } from '../../design/tokens';

// Glass control used for the viewer chrome (close, prev/next, pills).
const GLASS = {
  bg: 'rgba(10,12,17,0.55)',
  color: color.text,
  border: '1px solid',
  borderColor: 'rgba(236,231,220,0.14)',
  backdropFilter: 'blur(12px)',
  _focusVisible: { boxShadow: `0 0 0 3px ${color.focusRing}` },
};

const FullImageModal = memo(function FullImageModal({
  isOpen,
  onClose,
  imageUrl,
  onNext,
  onPrev,
  hasMultiple,
  countryName,
  year,
  currentIndex = 0,
  totalCount = 1,
  images = [],
}) {
  const navigate = useCallback((direction) => {
    if (!hasMultiple) return;
    if (direction > 0) onNext?.();
    else onPrev?.();
  }, [hasMultiple, onNext, onPrev]);

  const { viewportProps, imageProps, view, status, aspectRatio, step, reset } = usePhotoGestures({
    imageUrl, isOpen, navigate, hasMultiple,
  });
  const { x, y, scale, smooth } = view;
  const ready = status === 'ready';

  useEffect(() => {
    if (!isOpen || images.length < 2) return;
    const urls = new Set([1, -1].map(offset =>
      images[(currentIndex + offset + images.length) % images.length]?.url
    ));
    for (const url of urls) {
      if (!url || url === imageUrl) continue;
      const preload = new window.Image();
      preload.fetchPriority = 'low';
      preload.src = url;
    }
  }, [isOpen, currentIndex, images, imageUrl]);

  // Header
  const Header = (
    <Flex
      position="absolute"
      top={0}
      left={0}
      right={0}
      zIndex={1000}
      p={{ base: 3, md: 5 }}
      // iOS standalone PWA: keep the chrome clear of the status bar / Dynamic Island.
      sx={{
        paddingTop: 'calc(var(--chakra-space-3) + env(safe-area-inset-top))',
        paddingLeft: 'max(var(--chakra-space-3), env(safe-area-inset-left))',
        paddingRight: 'max(var(--chakra-space-3), env(safe-area-inset-right))',
      }}
      justify="space-between"
      align="center"
      bg="linear-gradient(to bottom, rgba(5,7,11,0.78), transparent)"
      pointerEvents="none"
    >
      <HStack spacing={{ base: 2, md: 3 }} pointerEvents="auto" minW={0}>
        <Image src={logo} alt="PhotoMap" h={{ base: 7, md: 8 }} />
        <Text fontFamily={font.display} fontSize={{ base: 'lg', md: 'xl' }} color={color.text} display={{ base: 'none', sm: 'block' }}>
          PhotoMap
        </Text>
        {totalCount > 1 && (
          <Box aria-live="polite" flexShrink={0} whiteSpace="nowrap" px={3} py={1} borderRadius="full" {...GLASS}>
            <Text {...type.label} color={color.text}>
              {currentIndex + 1} / {totalCount}
            </Text>
          </Box>
        )}
      </HStack>
      <IconButton
        icon={<FiX />}
        aria-label="Close"
        size="md"
        {...GLASS}
        onClick={onClose}
        borderRadius="full"
        pointerEvents="auto"
        flexShrink={0}
        _hover={{ bg: 'rgba(10,12,17,0.8)', borderColor: color.primarySoftBorder }}
        transition="all 0.2s ease"
      />
    </Flex>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="full" motionPreset="fade" isCentered>
      <ModalOverlay bg="black" backdropFilter="blur(10px)" />
      <ModalContent minH="100dvh" bg="transparent" boxShadow="none" maxW="none" border="none" borderRadius={0} m={0}>
        <ModalBody p={0} h="100dvh" position="relative" overflow="hidden">
          {Header}

          <Center
            {...viewportProps}
            position="absolute"
            inset={0}
            bg="black"
            overflow="hidden"
            cursor={scale > 1 ? 'grab' : 'zoom-in'}
            _active={{ cursor: 'grabbing' }}
            style={{ touchAction: 'none', userSelect: 'none' }}
          >
            {status === 'loading' && <Spinner size="lg" color={color.primary} />}
            {status === 'error' && <Text role="alert" color={color.text}>Could not load this photo.</Text>}
            <Image
              {...imageProps}
              key={imageUrl}
              src={imageUrl}
              alt={countryName ? `Photo from ${countryName}` : 'Photo'}
              draggable={false}
              position="absolute"
              inset={0}
              w="100%"
              h="100%"
              objectFit="contain"
              opacity={ready ? 1 : 0}
              style={{
                WebkitTouchCallout: 'default',
                transform: `translate3d(${x}px, ${y}px, 0) scale(${scale})`,
                transition: smooth ? 'transform 180ms ease-out, opacity 150ms' : 'opacity 150ms',
              }}
              sx={{ '@media (prefers-reduced-motion: reduce)': { transition: 'none !important' } }}
            />
            {ready && (countryName || year) && (
              // Spans the photo's bottom edge; the gradient keeps the watermark readable on bright shots.
              <Box
                position="absolute" pointerEvents="none"
                left={`max(0px, 50% - ${50 * scale * aspectRatio}dvh)`}
                right={`max(0px, 50% - ${50 * scale * aspectRatio}dvh)`}
                bottom={`max(0px, 50% - ${50 * scale / aspectRatio}vw)`}
                pt={{ base: 10, md: 14 }}
                pb="calc(18px + env(safe-area-inset-bottom))"
                pl="max(16px, env(safe-area-inset-left))"
                pr={{ base: '180px', md: '210px' }}
                bg="linear-gradient(transparent, rgba(5,7,11,0.24) 55%, rgba(5,7,11,0.45))"
              >
                <PhotoWatermark countryName={countryName} year={year} size="lg" aria-live="polite" />
              </Box>
            )}
          </Center>

          <HStack
            position="absolute"
            bottom="calc(16px + env(safe-area-inset-bottom))"
            right="max(12px, env(safe-area-inset-right))"
            spacing={0}
            borderRadius="full"
            p={1}
            {...GLASS}
          >
            <IconButton aria-label="Zoom out" size={{ base: 'sm', md: 'md' }} icon={<FiMinus />} onClick={() => step(1 / 1.5)}
              isDisabled={!ready || scale <= 1} variant="ghost" color="inherit" borderRadius="full" _hover={{ bg: 'whiteAlpha.200' }} />
            <Button aria-label="Reset zoom" title="Reset zoom (0)" onClick={reset}
              variant="ghost" color="inherit" borderRadius="full" _hover={{ bg: 'whiteAlpha.200' }}
              width={{ base: '60px', md: '76px' }} fontSize="sm" fontVariantNumeric="tabular-nums">
              {Math.round(scale * 100)}%
            </Button>
            <IconButton aria-label="Zoom in" size={{ base: 'sm', md: 'md' }} icon={<FiPlus />} onClick={() => step(1.5)}
              isDisabled={!ready || scale >= MAX_SCALE} variant="ghost" color="inherit" borderRadius="full" _hover={{ bg: 'whiteAlpha.200' }} />
          </HStack>

          {hasMultiple && [-1, 1].map(direction => (
            <IconButton
              key={direction}
              icon={direction < 0 ? <FiChevronLeft /> : <FiChevronRight />}
              aria-label={direction < 0 ? 'Previous' : 'Next'}
              position="absolute"
              left={direction < 0 ? { base: 2, md: 8 } : undefined}
              right={direction > 0 ? { base: 2, md: 8 } : undefined}
              top="50%"
              transform="translateY(-50%)"
              {...GLASS}
              borderRadius="full"
              size={{ base: 'md', md: 'lg' }}
              _hover={{ bg: 'rgba(10,12,17,0.8)', borderColor: color.primarySoftBorder }}
              onClick={() => navigate(direction)}
            />
          ))}
        </ModalBody>
      </ModalContent>
    </Modal>
  );
});

FullImageModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  imageUrl: PropTypes.string.isRequired,
  onNext: PropTypes.func,
  onPrev: PropTypes.func,
  hasMultiple: PropTypes.bool,
  countryName: PropTypes.string,
  year: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  currentIndex: PropTypes.number,
  totalCount: PropTypes.number,
  images: PropTypes.array,
};

export default FullImageModal;

