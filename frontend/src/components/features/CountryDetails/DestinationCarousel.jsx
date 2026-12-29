import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Box, Flex, HStack, IconButton, Link, Skeleton, Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import countries from 'i18n-iso-countries';
import en from 'i18n-iso-countries/langs/en.json';
import { HiChevronLeft, HiChevronRight, HiPause, HiPlay } from 'react-icons/hi2';
import { useLandingTokens } from '../landing/landingUI';
import { font, type } from '../../../design/tokens';
import { fetchAttractionPhotos, fetchTourismPhotos, mergeSlides, parseAttractions } from './destinationPhotos';

countries.registerLocale(en);

const AUTOPLAY_MS = 6000;

// "Russian Federation" → "Russia", "United States of America" → "United States": the name people use.
const countryNames = (countryId) => {
  const code = countryId.toUpperCase();
  const all = [countries.getName(code, 'en', { select: 'all' })].flat().filter(Boolean);
  const usable = all.filter((name) => name.length >= 4 && !/[.,()]/.test(name));
  const friendly = [...usable].sort((a, b) => a.length - b.length)[0] || all[0] || code;
  return [friendly, ...all.filter((name) => name !== friendly)];
};

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Swipeable photo carousel promoting the country: the guide's top attractions, then tourism photos. */
const DestinationCarousel = ({ countryId, aiSummary }) => {
  const t = useLandingTokens();
  const names = useMemo(() => countryNames(countryId), [countryId]);
  const countryName = names[0];
  const attractions = useMemo(() => parseAttractions(aiSummary), [aiSummary]);

  const photoQuery = { staleTime: Infinity, gcTime: 24 * 60 * 60 * 1000, retry: 2, retryDelay: 1500 };
  const tourismQuery = useQuery({
    queryKey: ['tourismPhotos', countryId],
    queryFn: ({ signal }) => fetchTourismPhotos(names, { signal }),
    ...photoQuery,
  });
  const attractionQuery = useQuery({
    queryKey: ['attractionPhotos', countryId, attractions.join('|')],
    queryFn: ({ signal }) => fetchAttractionPhotos(attractions, countryName, { signal }),
    enabled: attractions.length > 0,
    ...photoQuery,
  });

  const slides = useMemo(
    () => mergeSlides(attractionQuery.data, tourismQuery.data),
    [attractionQuery.data, tourismQuery.data]
  );

  const trackRef = useRef(null);
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());
  const [hovered, setHovered] = useState(false);
  const [inView, setInView] = useState(false);
  const interacted = useRef(false);

  const goTo = useCallback((index) => {
    const track = trackRef.current;
    const slide = track?.children[index];
    if (!slide) return;
    track.scrollTo({ left: slide.offsetLeft, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, []);

  // Active slide = the one whose start is closest to the scroll position (the last one at the end).
  const frame = useRef(0);
  const handleScroll = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const track = trackRef.current;
      if (!track) return;
      const children = [...track.children];
      if (track.scrollLeft >= track.scrollWidth - track.clientWidth - 2) {
        setActive(children.length - 1);
        return;
      }
      let best = 0;
      children.forEach((child, i) => {
        if (Math.abs(child.offsetLeft - track.scrollLeft) < Math.abs(children[best].offsetLeft - track.scrollLeft)) best = i;
      });
      setActive(best);
    });
  }, []);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // Attraction photos can arrive after the tourism ones and take the first places: show them from the start.
  const firstId = slides[0]?.id;
  useEffect(() => {
    if (!interacted.current) trackRef.current?.scrollTo({ left: 0 });
  }, [firstId]);

  // Autoplay only while the carousel is on screen. The track mounts once there are slides.
  const hasSlides = slides.length > 0;
  useEffect(() => {
    const track = trackRef.current;
    if (!hasSlides || !track || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.5 });
    observer.observe(track);
    return () => observer.disconnect();
  }, [hasSlides]);

  useEffect(() => {
    if (!playing || hovered || !inView || slides.length < 2) return undefined;
    const timer = setTimeout(() => {
      if (document.visibilityState === 'visible') goTo((active + 1) % slides.length);
    }, AUTOPLAY_MS);
    return () => clearTimeout(timer);
  }, [playing, hovered, inView, active, slides.length, goTo]);

  // Swiping or dragging means the visitor is browsing: stop moving under them.
  const stopAutoplay = useCallback(() => {
    interacted.current = true;
    setPlaying(false);
  }, []);

  const handleKeyDown = (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    stopAutoplay();
    goTo(Math.min(slides.length - 1, Math.max(0, active + (event.key === 'ArrowRight' ? 1 : -1))));
  };

  const isLoading = tourismQuery.isLoading || (attractions.length > 0 && attractionQuery.isLoading);
  if (!slides.length) {
    if (!isLoading) return null; // no photos for this country: the guide stands on its own
    return (
      <Skeleton
        startColor={t.surfaceSolid}
        endColor={t.surfaceRaised}
        borderRadius="18px"
        w={{ base: '86%', md: '64%', xl: '56%' }}
        sx={{ aspectRatio: { base: '4 / 5', sm: '4 / 3', md: '16 / 10' } }}
        mb={{ base: 6, md: 8 }}
      />
    );
  }

  const controlProps = {
    size: 'sm',
    variant: 'ghost',
    borderRadius: 'full',
    color: t.text,
    border: '1px solid',
    borderColor: t.hairlineMid,
    _hover: { bg: t.primarySoftBg, borderColor: t.primarySoftBorder },
  };

  return (
    <Box
      as="section"
      aria-roledescription="carousel"
      aria-label={`Photos of ${countryName}`}
      mb={{ base: 6, md: 8 }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
    >
      <Flex
        ref={trackRef}
        tabIndex={0}
        onScroll={handleScroll}
        onPointerDown={stopAutoplay}
        onWheel={stopAutoplay}
        onKeyDown={handleKeyDown}
        position="relative"
        gap={{ base: 3, md: 4 }}
        overflowX="auto"
        borderRadius="18px"
        _focusVisible={{ outline: 'none', boxShadow: `0 0 0 3px ${t.focusRing}` }}
        sx={{
          scrollSnapType: 'x mandatory',
          overflowAnchor: 'none', // don't follow a slide when new ones are inserted before it
          overscrollBehaviorX: 'contain',
          scrollbarWidth: 'none',
          '&::-webkit-scrollbar': { display: 'none' },
        }}
      >
        {slides.map((slide, index) => (
          <Box
            key={slide.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${slides.length}${slide.title ? `: ${slide.title}` : ''}`}
            flex="0 0 auto"
            w={{ base: '86%', md: '64%', xl: '56%' }}
            position="relative"
            overflow="hidden"
            borderRadius="18px"
            bg={t.surfaceSolid}
            border="1px solid"
            borderColor={t.hairline}
            sx={{ aspectRatio: { base: '4 / 5', sm: '4 / 3', md: '16 / 10' }, scrollSnapAlign: 'start' }}
          >
            <Box
              as="img"
              src={slide.src}
              srcSet={slide.srcSet}
              alt={slide.title ? `${slide.title}, ${countryName}` : `Travel photo of ${countryName}`}
              loading={index < 2 ? 'eager' : 'lazy'}
              decoding="async"
              draggable={false}
              w="full"
              h="full"
              objectFit="cover"
              objectPosition={slide.focus || 'center'}
              transformOrigin={slide.focus || 'center'}
              // Slow push-in on the slide in view; skipped when the visitor prefers less motion.
              transform={index === active ? 'scale(1.06)' : 'scale(1)'}
              transition={index === active ? 'transform 7s ease-out' : 'transform 0.6s ease'}
              sx={{ '@media (prefers-reduced-motion: reduce)': { transform: 'none', transition: 'none' } }}
            />
            <Box
              position="absolute"
              inset={0}
              pointerEvents="none"
              bgGradient="linear(to-t, rgba(5,8,12,0.88), rgba(5,8,12,0.25) 48%, transparent 72%)"
            />
            <Box position="absolute" left={{ base: 4, md: 6 }} right={{ base: 4, md: 6 }} bottom={{ base: 4, md: 5 }}>
              <Text {...type.eyebrow} color={t.primary} mb={2}>
                {slide.eyebrow}
              </Text>
              {slide.title && (
                <Text
                  fontFamily={font.display}
                  fontSize={{ base: '1.6rem', md: '2.2rem' }}
                  lineHeight="1.05"
                  color={t.text}
                  noOfLines={2}
                >
                  {slide.title}
                </Text>
              )}
              <Flex mt={2} gap={3} align="flex-end" justify="space-between">
                {slide.caption ? (
                  <Text fontSize="sm" color={t.textSoft} lineHeight="1.5" noOfLines={2}>
                    {slide.caption}
                  </Text>
                ) : (
                  <Box />
                )}
                <Link
                  href={slide.creditUrl}
                  isExternal
                  {...type.label}
                  fontSize="9px"
                  color={t.textMuted}
                  flexShrink={0}
                  _hover={{ color: t.text }}
                >
                  Wikimedia Commons
                </Link>
              </Flex>
            </Box>
          </Box>
        ))}
      </Flex>

      <Flex mt={3} align="center" justify="space-between" gap={3}>
        <HStack spacing={1.5} flexWrap="wrap">
          {slides.map((slide, index) => (
            <Box
              key={slide.id}
              as="button"
              type="button"
              aria-label={`Go to photo ${index + 1}`}
              aria-current={index === active}
              onClick={() => {
                stopAutoplay();
                goTo(index);
              }}
              h="6px"
              w={index === active ? '22px' : '6px'}
              borderRadius="full"
              bg={index === active ? t.primary : t.hairlineMid}
              transition="width 0.3s ease, background 0.3s ease"
            />
          ))}
        </HStack>
        <HStack spacing={2}>
          <Text {...type.label} color={t.textMuted} display={{ base: 'none', sm: 'block' }}>
            {String(active + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
          </Text>
          <IconButton
            {...controlProps}
            aria-label={playing ? 'Pause slideshow' : 'Play slideshow'}
            icon={playing ? <HiPause /> : <HiPlay />}
            onClick={() => setPlaying((p) => !p)}
          />
          <IconButton
            {...controlProps}
            aria-label="Previous photo"
            icon={<HiChevronLeft />}
            isDisabled={active === 0}
            onClick={() => {
              stopAutoplay();
              goTo(active - 1);
            }}
          />
          <IconButton
            {...controlProps}
            aria-label="Next photo"
            icon={<HiChevronRight />}
            isDisabled={active === slides.length - 1}
            onClick={() => {
              stopAutoplay();
              goTo(active + 1);
            }}
          />
        </HStack>
      </Flex>
    </Box>
  );
};

DestinationCarousel.propTypes = {
  countryId: PropTypes.string.isRequired,
  aiSummary: PropTypes.string,
};

export default memo(DestinationCarousel);
