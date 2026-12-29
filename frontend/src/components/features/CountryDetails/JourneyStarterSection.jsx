import { memo, useCallback, useState } from 'react';
import PropTypes from 'prop-types';
import { Box, Text, Spinner, HStack, Flex, Select, useToast } from '@chakra-ui/react';
import AddPhotosButton from './AddPhotosButton';
import DestinationCarousel from './DestinationCarousel';
import { useQuery } from '@tanstack/react-query';
import { fetchCountryCuriosities, fetchWikipediaData, translateText } from './services';
import { getName } from 'i18n-iso-countries';
import { useLandingTokens } from '../landing/landingUI';
import { font } from '../../../design/tokens';


const SERIF = font.display;

const LANGUAGES = [
  ['en', 'English'],
  ['pt', 'Português'],
  ['es', 'Español'],
  ['fr', 'Français'],
  ['de', 'Deutsch'],
  ['it', 'Italiano'],
  ['ru', 'Русский'],
  ['zh', '中文'],
  ['ja', '日本語'],
  ['ko', '한국어'],
  ['ar', 'العربية'],
];

const JourneyStarterSection = ({ countryId, onUploadSuccess }) => {
  const toast = useToast();
  const t = useLandingTokens();

  const [selectedLanguage, setSelectedLanguage] = useState('en');

  const countryName = getName(countryId?.toUpperCase(), 'en') || countryId?.toUpperCase() || 'this country';


  // Toast only once even though translation chunks run in parallel.
  const handleLimitExceeded = useCallback(() => {
    const id = 'translation-limit';
    if (toast.isActive(id)) return;
    toast({
      id,
      title: 'Limite de tradução excedido',
      description: 'O limite diário de 10.000 caracteres foi atingido. O texto será exibido em inglês. Tente novamente amanhã.',
      status: 'warning',
      duration: 8000,
      isClosable: true,
      position: 'top',
    });
  }, [toast]);

  // 1) AI guide (English) from the dedicated backend endpoint — may take a while on first visit.
  const curiositiesQuery = useQuery({
    queryKey: ['curiosities', countryId],
    queryFn: ({ signal }) => fetchCountryCuriosities(countryId, { signal }),
    enabled: !!countryId,
    staleTime: Infinity,
    gcTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });
  const aiData = curiositiesQuery.data;

  // 2) Wikipedia summary in the selected language — fast, fetched in parallel and shown
  //    immediately while the AI text (or its translation) is still on its way.
  const wikiQuery = useQuery({
    queryKey: ['wikiSummary', countryId, selectedLanguage],
    queryFn: ({ signal }) => fetchWikipediaData(countryId, selectedLanguage, { signal }),
    enabled: !!countryId,
    staleTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });

  // 3) Translation of the AI text — cached per language, so switching back is instant
  //    and changing language never re-hits the backend.
  const translationQuery = useQuery({
    queryKey: ['curiositiesTranslation', countryId, selectedLanguage],
    queryFn: () => translateText(aiData.summary, selectedLanguage, handleLimitExceeded),
    enabled: !!aiData?.summary && selectedLanguage !== 'en',
    staleTime: Infinity,
    gcTime: 24 * 60 * 60 * 1000,
    retry: false,
  });

  // Best text available right now: translated/English AI guide > Wikipedia > untranslated AI.
  let wikipediaData = null;
  if (aiData?.summary) {
    if (selectedLanguage === 'en') wikipediaData = aiData;
    else if (translationQuery.data) wikipediaData = { ...aiData, summary: translationQuery.data };
  }
  if (!wikipediaData && wikiQuery.data) wikipediaData = wikiQuery.data;
  if (!wikipediaData && aiData?.summary && !wikiQuery.isLoading) wikipediaData = aiData;

  const isLoadingWikipedia =
    !wikipediaData && (curiositiesQuery.isLoading || wikiQuery.isLoading || translationQuery.isLoading);
  const wikipediaError = !wikipediaData && !isLoadingWikipedia ? 'Unable to load country information' : null;
  // Showing Wikipedia as a stand-in while the AI guide / translation is still loading.
  const isUpgrading =
    wikipediaData?.source === 'wikipedia' && (curiositiesQuery.isFetching || translationQuery.isFetching);

  // Shared select styling for the dark cartographic surface
  const selectSx = {
    '& option': { background: t.surfaceSolid, color: t.text },
  };

  // Inline **bold** → highlighted span (newer models bold the attraction names inside list items).
  const renderInline = (text) =>
    text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      /^\*\*[^*]+\*\*$/.test(part) ? (
        <Text as="strong" key={i} color={t.text} fontWeight="700">
          {part.slice(2, -2)}
        </Text>
      ) : (
        part
      )
    );

  // Renders the AI / Wikipedia summary into themed blocks
  const renderSummary = (summary) =>
    summary.split('\n').map((line, index) => {
      const trimmedLine = line.trim();

      // Títulos em markdown (**texto** ou **texto:**)
      const boldMatch = trimmedLine.match(/^\*\*(.+?)\*\*:?\s*$/);
      if (boldMatch) {
        return (
          <Text
            key={index}
            as="h3"
            fontFamily={SERIF}
            fontSize="1.7rem"
            fontWeight="400"
            color={t.text}
            lineHeight="1.1"
            mt={index > 0 ? 7 : 0}
            mb={3}
          >
            {boldMatch[1]}
          </Text>
        );
      }

      // Títulos de seção (multi-idioma): linhas terminando em ':' com palavras-chave
      const isSectionTitle =
        trimmedLine.endsWith(':') &&
        (/top\s*\d+/i.test(trimmedLine) ||
          /(attractions?|atrações?|atracciones?|attrazioni?)/i.test(trimmedLine) ||
          /(experiences?|experiências?|experiencias?|expériences?|erlebnisse?)/i.test(trimmedLine) ||
          /(tourist|turista|turístico|turiste|touriste)/i.test(trimmedLine) ||
          /(destinations?|destinos?|destinazioni?)/i.test(trimmedLine) ||
          /(opening|closing|paragraph|parágrafo|párrafo)/i.test(trimmedLine));

      if (isSectionTitle) {
        return (
          <Text
            key={index}
            as="h3"
            fontFamily={SERIF}
            fontSize="1.7rem"
            fontWeight="400"
            color={t.text}
            lineHeight="1.1"
            mt={index > 0 ? 6 : 0}
            mb={2}
          >
            {trimmedLine.replace(/\*\*/g, '')}
          </Text>
        );
      }

      // Bullet points (-, •, *)
      const bulletMatch = trimmedLine.match(/^[-•*]\s+(.+)$/);
      const numberedMatch = /^\d+\)/.test(trimmedLine);
      if (bulletMatch || numberedMatch) {
        const itemText = bulletMatch ? bulletMatch[1] : trimmedLine.replace(/^\d+\)\s*/, '');
        return (
          <HStack key={index} align="flex-start" spacing={3.5} mb={3} pl={1}>
            <Box
              w="7px"
              h="7px"
              borderRadius="full"
              bg={t.primary}
              mt={2.5}
              flexShrink={0}
            />
            <Text fontSize="md" color={t.textSoft} lineHeight="1.8" flex={1}>
              {renderInline(itemText)}
            </Text>
          </HStack>
        );
      }

      // Linha em branco
      if (trimmedLine === '') {
        return null;
      }

      // Parágrafo normal
      return (
        <Text key={index} as="p" mb={3} color={t.textSoft} lineHeight="1.9">
          {renderInline(trimmedLine)}
        </Text>
      );
    });

  return (
    <Box as="section" aria-labelledby="travel-guide">
      <Flex justify="space-between" align="center" wrap="wrap" gap={2} mb={{ base: 4, md: 6 }}>
        <Text as="h2" id="travel-guide" fontFamily={SERIF} fontSize={{ base: '1.65rem', sm: '2rem', md: '2.4rem' }}
          color={t.text} lineHeight="1.1">Travel guide</Text>
        <AddPhotosButton countryId={countryId} onUploadSuccess={onUploadSuccess} first />
      </Flex>
      {/* Attraction names come from the English AI guide, whatever language the text is shown in. */}
      <DestinationCarousel countryId={countryId} aiSummary={aiData?.summary} />
      <Box sx={{
        display: 'grid', gap: '1.25rem 3rem', gridTemplateColumns: 'minmax(0, 1fr)',
        '@media (min-width: 80em)': { gridTemplateColumns: 'minmax(0, 1fr) auto' },
      }}>
        <Flex gap={3} align={{ base: 'center', xl: 'end' }} justify={{ base: 'space-between', xl: 'start' }}
          direction={{ base: 'row', xl: 'column' }} wrap="wrap" gridColumn={{ xl: '2' }} gridRow={{ xl: '1' }}>
          <Select aria-label="Guide language" value={selectedLanguage} onChange={e => setSelectedLanguage(e.target.value)}
            size="sm" maxW="144px" borderRadius="6px" color={t.text} borderColor={t.hairlineMid} sx={selectSx}>
            {LANGUAGES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </Select>
          {wikipediaData && (
            <HStack role="status" spacing={2} color={t.textSoft} fontSize="xs">
              {isUpgrading && <Spinner size="xs" />}
              <Text>{wikipediaData.source === 'ai' ? 'AI travel guide'
                : isUpgrading ? 'Wikipedia · Updating guide…' : 'From Wikipedia'}</Text>
            </HStack>
          )}
        </Flex>
        <Box maxW="78ch" minW={0} overflowWrap="anywhere" gridColumn="1" gridRow={{ xl: '1' }}>
          {isLoadingWikipedia ? (
            <HStack role="status" color={t.textSoft}><Spinner size="sm" /><Text>Loading guide…</Text></HStack>
          ) : wikipediaError ? (
            <Text color={t.textSoft}>The guide for {countryName} is unavailable right now.</Text>
          ) : renderSummary(wikipediaData.summary)}
        </Box>
      </Box>
    </Box>
  );
};

JourneyStarterSection.propTypes = {
  countryId: PropTypes.string.isRequired,
  onUploadSuccess: PropTypes.func,
};

export default memo(JourneyStarterSection);
