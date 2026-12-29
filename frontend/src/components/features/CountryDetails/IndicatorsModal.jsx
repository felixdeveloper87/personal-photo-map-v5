import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Box, Icon, Tab, TabList, TabPanel, TabPanels, Tabs } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import countries from 'i18n-iso-countries';
import { HiArrowLeft, HiChevronRight, HiMagnifyingGlass } from 'react-icons/hi2';
import { fetchFullRanking } from '../../../data/worldBankService';
import { buildApiUrl } from '../../../utils/apiConfig';
import ModalButton from '../../modals/ModalButton';
import { ModalState } from '../../modals/ModalKit';
import { color, font } from '../../../design/tokens';
import styles from './Indicators.module.css';

const TABS = [
  { value: 'economy', label: 'Economy' },
  { value: 'society', label: 'Society' },
  { value: 'services', label: 'Services' },
  { value: 'weather', label: 'Weather' },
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
    { key: 'gdp', label: 'GDP' },
    { key: 'gdpGrowth', label: 'GDP growth' },
    { key: 'gdpPerCapitaCurrent', label: 'GDP per capita' },
    { key: 'debtToGDP', label: 'Public debt (% of GDP)' },
    { key: 'inflationCPI', label: 'Inflation (CPI)' },
  ],
  society: [
    { key: 'hdi', label: 'Human Development Index' },
    { key: 'lifeExpectancy', label: 'Life expectancy' },
    { key: 'internetUsers', label: 'Internet users' },
    { key: 'urbanPopulation', label: 'Urban population' },
    { key: 'education', label: 'Literacy rate' },
    { key: 'netMigration', label: 'Net migration' },
    { key: 'religion', label: 'Religion', distribution: true },
    { key: 'ethnicGroups', label: 'Ethnic groups', distribution: true },
  ],
  services: [
    { key: 'accessToEletricity', label: 'Electricity access' },
    { key: 'healthExpenses', label: 'Health spending (% of GDP)' },
  ],
};

const SOURCES = {
  economy: 'World Bank · ExchangeRate-API',
  society: 'World Bank · UNDP (HDI)',
  services: 'World Bank',
  weather: 'OpenWeatherMap · live',
};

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
const scrollToCenter = (el, header) => {
  const scroller = scrollerOf(el);
  if (!scroller) return;
  const box = el.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  const pinned = header && getComputedStyle(header).position === 'sticky' ? header.offsetHeight : 0;
  scroller.scrollTop += box.top - view.top - (scroller.clientHeight + pinned - box.height) / 2;
};

const hasValue = (value) => value != null && value !== '' && value !== 'N/A';

const formatValue = (key, entry) => {
  if (!entry) return null;
  if (key === 'hdi' && typeof entry.value === 'number') return entry.value.toFixed(3);
  return hasValue(entry.value) ? String(entry.value) : null;
};

const yearType = PropTypes.oneOfType([PropTypes.string, PropTypes.number]);

function Rank({ rank, total }) {
  const upper = rank <= Math.ceil(total / 2);
  const percentile = Math.ceil((upper ? rank : total - rank + 1) / total * 100);
  const position = total > 1 ? (rank - 1) / (total - 1) : 0;
  return (
    <span className={styles.rank} title="World rank">
      <span>#{rank} <span>of {total}</span></span>
      <span className={styles.scale} aria-hidden="true">
        <span style={{ left: position * 100 + '%' }} />
      </span>
      <span>{upper ? 'Top ' : 'Bottom '}{percentile}%</span>
    </span>
  );
}
Rank.propTypes = { rank: PropTypes.number.isRequired, total: PropTypes.number.isRequired };

function Shares({ shares }) {
  return (
    <span className={styles.shares}>
      {shares.map(([name, pct]) => (
        <span key={name}>
          <span>{name}</span>
          <span>{pct.toFixed(1)}%</span>
          <span className={styles.bar} aria-hidden="true">
            <span style={{ width: Math.min(100, Math.max(0, pct)) + '%' }} />
          </span>
        </span>
      ))}
    </span>
  );
}
Shares.propTypes = { shares: PropTypes.array.isRequired };

function IndicatorRow({ label, value, year, rank, shares, onOpen }) {
  const Row = onOpen ? 'button' : 'div';
  return (
    <Row className={styles.row} type={onOpen ? 'button' : undefined} onClick={onOpen}>
      <span className={styles.label}>
        {label}
        {year && <span className={styles.year}>{year}</span>}
      </span>
      <span className={styles.value}>
        {shares ? 'All groups' : value || <small>No recent data</small>}
        {onOpen && <Icon as={HiChevronRight} aria-hidden="true" />}
      </span>
      {rank && <Rank {...rank} />}
      {shares && <Shares shares={shares.slice(0, 3)} />}
    </Row>
  );
}
IndicatorRow.propTypes = {
  label: PropTypes.string.isRequired, value: PropTypes.string, year: yearType,
  rank: PropTypes.object, shares: PropTypes.array, onOpen: PropTypes.func,
};

function DetailHeader({ title, meta, onBack, children }) {
  const backRef = useRef(null);
  useEffect(() => { backRef.current.focus({ preventScroll: true }); }, []);
  return (
    <div className={styles.detail}>
      <button ref={backRef} type="button" onClick={onBack}><Icon as={HiArrowLeft} /> All indicators</button>
      <div>
        <h3>{title}</h3>
        <span>{meta}</span>
      </div>
      {children}
    </div>
  );
}
DetailHeader.propTypes = {
  title: PropTypes.string.isRequired, meta: PropTypes.node, onBack: PropTypes.func.isRequired, children: PropTypes.node,
};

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

  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const rows = data?.ranking?.filter(row =>
    !term || row.countryName?.toLowerCase().includes(term) || row.countryCode?.toLowerCase() === term);
  const currentRef = useRef(null);
  const listRef = useRef(null);
  useEffect(() => {
    if (!term && currentRef.current) scrollToCenter(currentRef.current, listRef.current?.firstElementChild);
    else scrollToTop(listRef.current);
  }, [data, term]);

  const count = data?.total ?? data?.ranking?.length;
  return (
    <div ref={listRef}>
      <DetailHeader title={indicator.label} onBack={onBack}
        meta={[data?.year || indicator.year, count && count + ' countries'].filter(Boolean).join(' · ')}>
        {data?.ranking?.length > 0 && (
          <label className={styles.search}>
            <Icon as={HiMagnifyingGlass} />
            <input type="search" placeholder="Find a country" aria-label="Find a country"
              value={query} onChange={e => setQuery(e.target.value)} />
          </label>
        )}
      </DetailHeader>
      {isLoading ? (
        <ModalState kind="loading" title="Loading ranking…" />
      ) : isError || !data?.ranking?.length ? (
        <ModalState kind="error" title="Ranking unavailable"
          action={<ModalButton variant="secondary" size="sm" onClick={() => refetch()}>Try again</ModalButton>}>
          The ranking service didn&apos;t respond.
        </ModalState>
      ) : !rows.length ? (
        <p role="status" className={styles.source}>No countries found.</p>
      ) : (
        <ol className={styles.ranking} aria-label={indicator.label + ' ranking'}>
          {rows.map(row => (
            <li key={row.position + '-' + row.countryCode} ref={row === current ? currentRef : undefined}
              aria-current={row === current ? 'true' : undefined}>
              <span>#{row.position}</span>
              <span>{row.countryName}</span>
              <span>{row.formattedValue}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
RankingView.propTypes = {
  indicator: PropTypes.shape({ key: PropTypes.string, label: PropTypes.string, year: yearType }).isRequired,
  countryId: PropTypes.string,
  onBack: PropTypes.func.isRequired,
};

function Weather({ weather, capital }) {
  const coord = weather?.coord;
  const hasCoordinates = Number.isFinite(coord?.lat) && Number.isFinite(coord?.lon);
  return (
    <div className={styles.weather}>
      <p>{capital || 'Current weather'}</p>
      <strong>{Number.isFinite(weather?.temperature) ? Math.round(weather.temperature) + '°C' : '—'}</strong>
      <p>{weather?.description || 'Condition unavailable'}</p>
      {hasCoordinates && <span>{Math.abs(coord.lat).toFixed(2)}° {coord.lat < 0 ? 'S' : 'N'} &nbsp;
        {Math.abs(coord.lon).toFixed(2)}° {coord.lon < 0 ? 'W' : 'E'}</span>}
    </div>
  );
}
Weather.propTypes = {
  capital: PropTypes.string,
  weather: PropTypes.shape({
    description: PropTypes.string,
    temperature: PropTypes.number,
    coord: PropTypes.shape({ lat: PropTypes.number, lon: PropTypes.number }),
  }),
};

export default function IndicatorsModal({ countryId, capital, indicatorsData, weatherData, exchange }) {
  const [index, setIndex] = useState(0);
  const [detail, setDetail] = useState(null);
  const root = useRef(null);
  const previous = useRef(null);
  const tab = TABS[index].value;

  function open(item) {
    previous.current = { key: item.key, scroll: scrollerOf(root.current)?.scrollTop || 0 };
    setDetail(item);
  }

  useEffect(() => {
    if (detail) {
      if (detail.shares) scrollToTop(root.current);
      return;
    }
    const saved = previous.current;
    if (!saved) return;
    previous.current = null;
    const scroller = scrollerOf(root.current);
    if (scroller) scroller.scrollTop = saved.scroll;
    root.current.querySelector('[data-indicator="' + saved.key + '"] button')?.focus({ preventScroll: true });
  }, [detail]);

  const back = () => setDetail(null);
  return (
    <Box ref={root} className={styles.body} style={{
      '--ink': color.text, '--soft': color.textSoft, '--rule': color.hairlineMid,
      '--accent': color.primary, '--paper': color.surfaceRaised, '--hover': color.surfaceHover,
      '--highlight': color.primarySoftBg, '--display': font.display, '--mono': font.mono,
    }}>
      {detail ? (
        detail.shares ? (
          <>
            <DetailHeader title={detail.label} meta={detail.year} onBack={back} />
            <Shares shares={detail.shares} />
          </>
        ) : <RankingView indicator={detail} onBack={back} countryId={countryId} />
      ) : (
        <Tabs variant="unstyled" index={index} onChange={next => {
          setIndex(next);
          scrollToTop(root.current);
        }} isLazy>
          <TabList className={styles.tabs} aria-label="Indicator categories">
            {TABS.map(({ label, value }) => (
              <Tab key={value} p={0} minW={0} minH="48px" fontSize="inherit" fontWeight="500"
                color={color.textSoft} borderBottom="2px solid transparent"
                _selected={{ color: color.primary, borderColor: color.primary }}
                _hover={{ color: color.text }}>{label}</Tab>
            ))}
          </TabList>
          <TabPanels>
            {TABS.map(({ value: category }) => (
              <TabPanel key={category} p={0}>
                {category === 'weather' ? <Weather weather={weatherData} capital={capital} /> : (
                  <>
                    <div className={styles.columns} aria-hidden="true">
                      <span>Indicator</span><span>Value</span><span>World rank</span>
                    </div>
                    {INDICATORS[category].map(({ key, label, distribution }) => {
                      const entry = indicatorsData?.[key];
                      const shares = distribution ? sortedShares(entry?.data) : [];
                      const ranking = indicatorsData?.rankings?.[key];
                      const rank = ranking?.rank > 0 && ranking.rank <= ranking.total ? ranking : null;
                      const year = entry?.year || rank?.year;
                      const show = shares.length ? () => open({ key, label, year, shares })
                        : rank ? () => open({ key, label, year: rank.year || year }) : undefined;
                      return (
                        <div key={key} data-indicator={key}>
                          <IndicatorRow label={label} value={formatValue(key, entry)} year={year}
                            shares={shares.length ? shares : null} rank={rank} onOpen={show} />
                        </div>
                      );
                    })}
                    {category === 'economy' && <IndicatorRow label="Exchange rate" value={exchange?.label} />}
                  </>
                )}
              </TabPanel>
            ))}
          </TabPanels>
          <p className={styles.source}>Source · {SOURCES[tab]}</p>
        </Tabs>
      )}
    </Box>
  );
}

IndicatorsModal.propTypes = {
  countryId: PropTypes.string,
  capital: PropTypes.string,
  indicatorsData: PropTypes.object,
  weatherData: Weather.propTypes.weather,
  exchange: PropTypes.shape({ label: PropTypes.string }),
};
