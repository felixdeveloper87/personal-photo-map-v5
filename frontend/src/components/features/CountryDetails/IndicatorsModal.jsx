import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Box, Flex, HStack, Icon, SimpleGrid, Text, VStack, useBreakpointValue } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import countries from 'i18n-iso-countries';
import {
  HiArrowLeft,
  HiArrowTrendingUp,
  HiArrowsRightLeft,
  HiBanknotes,
  HiBolt,
  HiBookOpen,
  HiBuildingOffice2,
  HiChevronRight,
  HiCloud,
  HiGlobeAlt,
  HiHeart,
  HiMapPin,
  HiReceiptPercent,
  HiScale,
  HiShieldCheck,
  HiSparkles,
  HiSun,
  HiTrophy,
  HiUser,
  HiUserGroup,
  HiUsers,
  HiWifi,
} from 'react-icons/hi2';
import { fetchFullRanking } from '../../../data/worldBankService';
import { buildApiUrl } from '../../../utils/apiConfig';
import ModalButton from '../../modals/ModalButton';
import { IconTile, ModalState, Panel, Segmented, ToneBadge, ToneProgress } from '../../modals/ModalKit';
import { color, radius, type } from '../../../design/tokens';

const TABS = [
  { value: 'economy', label: 'Economy', icon: HiBanknotes },
  { value: 'society', label: 'Society', icon: HiUsers },
  { value: 'services', label: 'Services', icon: HiBolt },
  { value: 'weather', label: 'Weather', icon: HiSun },
];

// World Bank series behind each ranked indicator (HDI comes from the backend instead).
const WORLD_BANK_CODES = {
  gdp: 'NY.GDP.MKTP.CD',
  gdpGrowth: 'NY.GDP.MKTP.KD.ZG',
  gdpPerCapitaCurrent: 'NY.GDP.PCAP.CD',
  debtToGDP: 'GC.DOD.TOTL.GD.ZS',
  inflationCPI: 'FP.CPI.TOTL.ZG',
  lifeExpectancy: 'SP.DYN.LE00.IN',
  internetUsers: 'IT.NET.USER.ZS',
  urbanPopulation: 'SP.URB.TOTL.IN.ZS',
  education: 'SE.ADT.LITR.ZS',
  netMigration: 'SM.POP.NETM',
  accessToEletricity: 'EG.ELC.ACCS.ZS',
  healthExpenses: 'SH.XPD.CHEX.GD.ZS',
};

const INDICATORS = {
  economy: [
    { key: 'gdp', label: 'GDP', icon: HiBanknotes },
    { key: 'gdpGrowth', label: 'GDP growth', icon: HiArrowTrendingUp },
    { key: 'gdpPerCapitaCurrent', label: 'GDP per capita', icon: HiUser },
    { key: 'debtToGDP', label: 'Public debt (% of GDP)', icon: HiScale },
    { key: 'inflationCPI', label: 'Inflation (CPI)', icon: HiReceiptPercent },
  ],
  society: [
    { key: 'hdi', label: 'Human Development Index', icon: HiTrophy },
    { key: 'lifeExpectancy', label: 'Life expectancy', icon: HiHeart },
    { key: 'internetUsers', label: 'Internet users', icon: HiWifi },
    { key: 'urbanPopulation', label: 'Urban population', icon: HiBuildingOffice2 },
    { key: 'education', label: 'Literacy rate', icon: HiBookOpen },
    { key: 'netMigration', label: 'Net migration', icon: HiUsers },
    { key: 'religion', label: 'Religion', icon: HiSparkles, distribution: true },
    { key: 'ethnicGroups', label: 'Ethnic groups', icon: HiUserGroup, distribution: true },
  ],
  services: [
    { key: 'accessToEletricity', label: 'Electricity access', icon: HiBolt },
    { key: 'healthExpenses', label: 'Health spending (% of GDP)', icon: HiShieldCheck },
  ],
};

const SOURCES = {
  economy: 'World Bank · ExchangeRate-API',
  society: 'World Bank · UNDP (HDI)',
  services: 'World Bank',
  weather: 'OpenWeatherMap · live',
};

/** Rankings put the best value first, so a low rank is good news. */
const rankTone = ({ rank, total }) => {
  const share = rank / total;
  if (share <= 0.25) return 'success';
  if (share > 0.75) return 'danger';
  return 'neutral';
};

/** Share of countries this one is ahead of, for the position bar. */
const aheadOf = ({ rank, total }) => (total > 1 ? ((total - rank) / (total - 1)) * 100 : 100);

const sortedShares = (data) =>
  Object.entries(data || {})
    .map(([name, pct]) => [name, typeof pct === 'number' ? pct : parseFloat(pct) || 0])
    .sort((a, b) => b[1] - a[1]);

// The modal body is the scroller. scrollIntoView would also move the modal's own
// overflow-hidden containers and push the dialog off screen, so scroll the body by hand.
const scrollerOf = (el) => {
  let node = el?.parentElement;
  while (node && !/(auto|scroll)/.test(getComputedStyle(node).overflowY)) node = node.parentElement;
  return node;
};
const scrollToTop = (el) => {
  const scroller = scrollerOf(el);
  if (scroller) scroller.scrollTop = 0;
};
const scrollToCenter = (el) => {
  const scroller = scrollerOf(el);
  if (!scroller) return;
  const box = el.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  scroller.scrollTop += box.top - view.top - (scroller.clientHeight - box.height) / 2;
};

const hasValue = (value) => value != null && value !== '' && value !== 'N/A';

const formatValue = (key, entry) => {
  if (!entry) return null;
  if (key === 'hdi' && typeof entry.value === 'number') return entry.value.toFixed(3);
  return hasValue(entry.value) ? String(entry.value) : null;
};

/* ─── List view ───────────────────────────────────────────────── */

const RankLine = ({ rank }) => {
  const tone = rankTone(rank);
  const top = Math.max(1, Math.round((rank.rank / rank.total) * 100));
  return (
    <Box mt={3}>
      <ToneProgress value={aheadOf(rank)} tone={tone} h="4px" />
      <HStack justify="space-between" mt={2}>
        <ToneBadge tone={tone}>{`#${rank.rank} of ${rank.total}`}</ToneBadge>
        <Text {...type.label} color={color.textMuted}>
          {top <= 50 ? `Top ${top}%` : `Bottom ${101 - top}%`}
        </Text>
      </HStack>
    </Box>
  );
};
RankLine.propTypes = { rank: PropTypes.shape({ rank: PropTypes.number, total: PropTypes.number }).isRequired };

const IndicatorCard = ({ icon, label, value, year, rank, shares, onOpen, actionLabel }) => {
  const interactive = Boolean(onOpen);
  return (
    <Panel
      as={interactive ? 'button' : 'div'}
      type={interactive ? 'button' : undefined}
      onClick={onOpen}
      aria-label={interactive ? `${label}: ${value || 'no data'}. ${actionLabel}` : undefined}
      interactive={interactive}
      textAlign="left"
      w="full"
      display="flex"
      flexDirection="column"
      cursor={interactive ? 'pointer' : 'default'}
      _focusVisible={{ outline: 'none', boxShadow: `0 0 0 3px ${color.focusRing}` }}
    >
      <HStack spacing={3} align="center" w="full">
        <IconTile icon={icon} tone="neutral" size="sm" />
        <Text {...type.label} color={color.textMuted} flex={1} minW={0} noOfLines={2}>
          {label}
        </Text>
        {year && (
          <Text {...type.label} color={color.textMuted} flexShrink={0}>
            {year}
          </Text>
        )}
      </HStack>

      <Flex mt={3} align="baseline" justify="space-between" gap={2} w="full">
        <Text {...type.data} fontSize={{ base: 'xl', sm: '2xl' }} color={value ? color.text : color.textMuted} noOfLines={1}>
          {value || '—'}
        </Text>
        {interactive && (
          <HStack spacing={1} color={color.textMuted} flexShrink={0}>
            <Text {...type.label} color="inherit">
              {actionLabel}
            </Text>
            <Icon as={HiChevronRight} boxSize={3.5} />
          </HStack>
        )}
      </Flex>
      {!value && (
        <Text {...type.caption} color={color.textMuted} mt={1}>
          No recent data
        </Text>
      )}

      {rank && <RankLine rank={rank} />}

      {shares && (
        <VStack align="stretch" spacing={2} mt={3}>
          {shares.slice(0, 3).map(([name, pct]) => (
            <Box key={name}>
              <HStack justify="space-between" mb={1}>
                <Text {...type.caption} color={color.textSoft} noOfLines={1}>
                  {name}
                </Text>
                <Text {...type.label} color={color.textSoft}>{`${pct.toFixed(1)}%`}</Text>
              </HStack>
              <ToneProgress value={pct} tone="neutral" h="4px" />
            </Box>
          ))}
        </VStack>
      )}
    </Panel>
  );
};
IndicatorCard.propTypes = {
  icon: PropTypes.elementType.isRequired,
  label: PropTypes.string.isRequired,
  value: PropTypes.string,
  year: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  rank: PropTypes.shape({ rank: PropTypes.number, total: PropTypes.number }),
  shares: PropTypes.array,
  onOpen: PropTypes.func,
  actionLabel: PropTypes.string,
};

/* ─── Drill-down views ────────────────────────────────────────── */

// Sticky, so the way back stays in reach while scrolling a 200-country ranking.
const DetailHeader = ({ title, meta, onBack }) => (
  <Box
    position="sticky"
    top={{ base: -5, sm: -6 }} // the modal body's top padding
    zIndex={1}
    bg={color.surfaceRaised}
    mt={{ base: -5, sm: -6 }}
    pt={{ base: 4, sm: 5 }}
    pb={4}
    mb={3}
    borderBottom="1px solid"
    borderColor={color.hairline}
  >
    <ModalButton variant="ghost" size="sm" leftIcon={<HiArrowLeft />} onClick={onBack} ml={-2} mb={2}>
      All indicators
    </ModalButton>
    <Flex align="center" justify="space-between" gap={3} wrap="wrap">
      <Text {...type.title} fontSize="lg" color={color.text}>
        {title}
      </Text>
      {meta}
    </Flex>
  </Box>
);
DetailHeader.propTypes = { title: PropTypes.string.isRequired, meta: PropTypes.node, onBack: PropTypes.func.isRequired };

const fetchRanking = async (key, year) => {
  if (key === 'hdi') {
    const response = await fetch(buildApiUrl('/api/countries/hdi/ranking'));
    if (!response.ok) throw new Error(`HDI ranking failed: ${response.status}`);
    return response.json();
  }
  const ranking = await fetchFullRanking(WORLD_BANK_CODES[key], year || '2024');
  if (!ranking) throw new Error('Ranking unavailable');
  return ranking;
};

const RankingView = ({ indicator, countryId, onBack }) => {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['indicatorRanking', indicator.key, indicator.year],
    queryFn: () => fetchRanking(indicator.key, indicator.year),
    staleTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });

  // World Bank lists ISO2 codes, the HDI list may use ISO3: match either.
  const iso2 = countryId?.toUpperCase();
  const iso3 = iso2 ? countries.alpha2ToAlpha3(iso2) : null;
  const isCurrent = (row) => [iso2, iso3].includes(String(row.countryCode || '').toUpperCase());
  const current = data?.ranking?.find(isCurrent);

  const currentRef = useRef(null);
  useEffect(() => {
    if (currentRef.current) scrollToCenter(currentRef.current);
  }, [data]);

  return (
    <Box>
      <DetailHeader
        title={indicator.label}
        onBack={onBack}
        meta={data?.year && <ToneBadge tone="neutral">{`${data.year} · ${data.total} countries`}</ToneBadge>}
      />
      {isLoading ? (
        <ModalState kind="loading" title="Loading ranking…" />
      ) : isError || !data?.ranking?.length ? (
        <ModalState
          kind="error"
          title="Ranking unavailable"
          action={
            <ModalButton variant="secondary" size="sm" onClick={() => refetch()}>
              Try again
            </ModalButton>
          }
        >
          The ranking service didn&apos;t respond.
        </ModalState>
      ) : (
        <Box as="ol" listStyleType="none" m={0} p={0} aria-label={`${indicator.label} ranking`}>
          {data.ranking.map((row) => {
            const mine = current && row === current;
            return (
              <HStack
                as="li"
                key={`${row.position}-${row.countryCode}`}
                ref={mine ? currentRef : undefined}
                aria-current={mine ? 'true' : undefined}
                spacing={3}
                px={3}
                py={2.5}
                borderRadius={radius.md}
                bg={mine ? color.primarySoftBg : 'transparent'}
                border="1px solid"
                borderColor={mine ? color.primarySoftBorder : 'transparent'}
                borderBottomColor={mine ? color.primarySoftBorder : color.hairline}
              >
                <Text {...type.data} fontSize="sm" w="44px" flexShrink={0} color={mine ? color.primary : color.textMuted}>
                  {`#${row.position}`}
                </Text>
                <Text fontSize="sm" fontWeight={mine ? 700 : 500} color={color.text} flex={1} minW={0} noOfLines={1}>
                  {row.countryName}
                </Text>
                <Text {...type.data} fontSize="sm" color={mine ? color.text : color.textSoft} flexShrink={0}>
                  {row.formattedValue}
                </Text>
              </HStack>
            );
          })}
        </Box>
      )}
    </Box>
  );
};
RankingView.propTypes = {
  indicator: PropTypes.shape({ key: PropTypes.string, label: PropTypes.string, year: PropTypes.oneOfType([PropTypes.string, PropTypes.number]) }).isRequired,
  countryId: PropTypes.string,
  onBack: PropTypes.func.isRequired,
};

const DistributionView = ({ indicator, onBack }) => (
  <Box>
    <DetailHeader
      title={indicator.label}
      onBack={onBack}
      meta={indicator.year && <ToneBadge tone="neutral">{indicator.year}</ToneBadge>}
    />
    <VStack align="stretch" spacing={4}>
      {indicator.shares.map(([name, pct], index) => (
        <Box key={name}>
          <HStack justify="space-between" mb={1.5}>
            <Text fontSize="sm" fontWeight={index === 0 ? 700 : 500} color={color.text}>
              {name}
            </Text>
            <Text {...type.data} fontSize="sm" color={index === 0 ? color.primary : color.textSoft}>
              {`${pct.toFixed(1)}%`}
            </Text>
          </HStack>
          <ToneProgress value={pct} tone={index === 0 ? 'brand' : 'neutral'} />
        </Box>
      ))}
    </VStack>
  </Box>
);
DistributionView.propTypes = {
  indicator: PropTypes.shape({ label: PropTypes.string, year: PropTypes.oneOfType([PropTypes.string, PropTypes.number]), shares: PropTypes.array }).isRequired,
  onBack: PropTypes.func.isRequired,
};

/* ─── Modal body ──────────────────────────────────────────────── */

/** Body of the "Indicators" BaseModal: tabs of indicator cards, with ranking and distribution drill-downs. */
export default function IndicatorsModal({ countryId, indicatorsData, weatherData, exchange }) {
  const [tab, setTab] = useState('economy');
  // Four labelled tabs fit a phone only without their icons.
  const tabs = useBreakpointValue({ base: TABS.map((t) => ({ ...t, icon: undefined })), sm: TABS }) || TABS;
  // null = the card list; otherwise the indicator being explored.
  const [detail, setDetail] = useState(null);
  const topRef = useRef(null);

  // Drilling in or out starts at the top of the body; a ranking scrolls to the country itself.
  useEffect(() => {
    if (detail?.kind !== 'ranking' && topRef.current) scrollToTop(topRef.current);
  }, [detail]);

  if (detail) {
    const back = () => setDetail(null);
    return (
      <Box ref={topRef}>
        {detail.kind === 'ranking' ? (
          <RankingView indicator={detail} countryId={countryId} onBack={back} />
        ) : (
          <DistributionView indicator={detail} onBack={back} />
        )}
      </Box>
    );
  }

  const cards =
    tab === 'weather'
      ? [
          { key: 'condition', label: 'Condition', icon: HiCloud, value: weatherData?.description || null },
          {
            key: 'temperature',
            label: 'Temperature',
            icon: HiSun,
            value: weatherData?.temperature != null ? `${Math.round(weatherData.temperature)}°C` : null,
          },
          {
            key: 'coordinates',
            label: 'Coordinates',
            icon: HiMapPin,
            value: weatherData?.coord ? `${weatherData.coord.lat.toFixed(2)}, ${weatherData.coord.lon.toFixed(2)}` : null,
          },
        ]
      : INDICATORS[tab].map((item) => {
          const entry = indicatorsData?.[item.key];
          if (item.distribution) {
            const shares = sortedShares(entry?.data);
            const [lead] = shares;
            return {
              ...item,
              year: entry?.year,
              value: lead ? lead[0] : null,
              shares: shares.length ? shares : null,
              onOpen: shares.length
                ? () => setDetail({ kind: 'distribution', label: item.label, year: entry?.year, shares })
                : undefined,
              actionLabel: 'All groups',
            };
          }
          const value = formatValue(item.key, entry);
          const rank = indicatorsData?.rankings?.[item.key];
          const ranked = rank?.rank && rank?.total ? rank : null;
          const year = ranked?.year || entry?.year;
          return {
            ...item,
            value,
            year: entry?.year,
            rank: ranked,
            onOpen: ranked ? () => setDetail({ kind: 'ranking', key: item.key, label: item.label, year }) : undefined,
            actionLabel: 'Ranking',
          };
        });

  if (tab === 'economy') {
    cards.push({ key: 'exchange', label: 'Exchange rate', icon: HiArrowsRightLeft, value: exchange?.label || null });
  }

  return (
    <Box ref={topRef}>
      <Segmented options={tabs} value={tab} onChange={setTab} mb={5} />

      <SimpleGrid columns={{ base: 1, md: 2 }} spacing={3}>
        {cards.map(({ key, ...card }) => (
          <IndicatorCard key={key} {...card} />
        ))}
      </SimpleGrid>

      <HStack spacing={2} mt={5} color={color.textMuted}>
        <Icon as={HiGlobeAlt} boxSize={3.5} />
        <Text {...type.label} color="inherit">
          {`Source: ${SOURCES[tab]}`}
        </Text>
      </HStack>
    </Box>
  );
}

IndicatorsModal.propTypes = {
  countryId: PropTypes.string,
  indicatorsData: PropTypes.object,
  weatherData: PropTypes.shape({
    description: PropTypes.string,
    temperature: PropTypes.number,
    coord: PropTypes.shape({ lat: PropTypes.number, lon: PropTypes.number }),
  }),
  exchange: PropTypes.shape({ label: PropTypes.string }),
};
