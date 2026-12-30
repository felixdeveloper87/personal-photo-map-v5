import PropTypes from 'prop-types';
import { Box, Button, Collapse, Icon, IconButton, Text, Tooltip, useDisclosure } from '@chakra-ui/react';
import { ArrowBackIcon, ChevronDownIcon, ChevronUpIcon, ExternalLinkIcon } from '@chakra-ui/icons';
import { useNavigate } from 'react-router-dom';
import countries from 'i18n-iso-countries';
import { HiArrowsRightLeft, HiChartBar } from 'react-icons/hi2';
import EnhancedFlag from './EnhancedFlag';
import LiveClock from './LiveClock';
import TravelFacts from './TravelFacts';
import { formatCurrencies, summarizeList } from './countryFacts.js';
import BaseModal from '../../modals/BaseModal';
import IndicatorsModal from './IndicatorsModal';
import { color, font } from '../../../design/tokens';
import styles from './CountryOverview.module.css';

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const available = value => value != null && value !== '' && value !== 'N/A';
const display = value => available(value) ? value : '—';

function coordinates({ latitude, longitude }) {
  if (![latitude, longitude].every(v => available(v) && Number.isFinite(Number(v)))) return null;
  const lat = Math.abs(latitude).toFixed(2) + '° ' + (latitude < 0 ? 'S' : 'N');
  const lon = Math.abs(longitude).toFixed(2) + '° ' + (longitude < 0 ? 'W' : 'E');
  return lat + '  ' + lon;
}

export default function HeroHeader({
  countryId, countryInfo, weatherData, exchange, onCycleBaseCurrency, indicatorsData,
}) {
  const navigate = useNavigate();
  const modal = useDisclosure();
  const overview = useDisclosure({ defaultIsOpen: true });
  const code = countryId.toUpperCase();
  const name = countries.getName(code, 'en') || code;
  const location = coordinates(countryInfo);
  const capital = available(countryInfo.capital) ? countryInfo.capital : null;
  const facts = countryInfo.travelFacts;
  const currency = formatCurrencies(facts?.currencies) || (available(countryInfo.currency) && (
    available(countryInfo.currencyName) && countryInfo.currencyName !== 'Unknown Currency'
      ? countryInfo.currencyName + ' (' + countryInfo.currency + ')'
      : countryInfo.currency
  ));
  const languages = facts?.languages ?? [];
  const temperature = weatherData?.temperature;
  const metrics = [
    { label: languages.length > 1 ? 'Languages' : 'Language',
      value: summarizeList(languages) || countryInfo.officialLanguage,
      hint: languages.length > 3 ? languages.join(', ') : null },
    { label: 'Population', value: countryInfo.population ? compact.format(countryInfo.population) : null,
      hint: countryInfo.population ? Number(countryInfo.population).toLocaleString('en-US') + ' people' : null },
    { label: capital ? 'Now in ' + capital : 'Temperature',
      value: Number.isFinite(temperature) ? Math.round(temperature) + '°C' : null,
      hint: weatherData?.description },
    { label: 'GDP per capita', value: indicatorsData?.gdpPerCapitaCurrent?.value },
    { label: 'Life expectancy', value: indicatorsData?.lifeExpectancy?.value },
    { label: 'Exchange rate', value: exchange?.label, cycle: !!exchange,
      hint: exchange && 'Switch base currency (USD, EUR, GBP, BRL)' },
  ];

  function back() {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else navigate('/');
  }

  return (
    <Box as="header" className={styles.overview} color={color.text}
      style={{ '--rule': color.hairlineMid, '--soft': color.textSoft, '--accent': color.primary }}>
      <div className={styles.navigation}>
        <Button variant="unstyled" display="inline-flex" alignItems="center" gap={2} onClick={back}
          fontWeight="500" fontSize="sm" color={color.textSoft} _hover={{ color: color.primary }}>
          <ArrowBackIcon boxSize={4} /> Back
        </Button>
        {overview.isOpen ? (
          <LiveClock offsetSeconds={weatherData?.timezone} showDate fontFamily={font.mono} className={styles.clock} />
        ) : (
          <Text as="h1" textAlign="center" fontFamily={font.display} fontSize="xl" lineHeight="1.1" overflowWrap="anywhere">
            {name}
          </Text>
        )}
        <IconButton variant="ghost" justifySelf="end" color={color.textSoft}
          aria-label={overview.isOpen ? 'Collapse country overview' : 'Expand country overview'}
          aria-expanded={overview.isOpen} aria-controls="country-overview" onClick={overview.onToggle}
          icon={overview.isOpen ? <ChevronUpIcon boxSize={5} /> : <ChevronDownIcon boxSize={5} />} />
      </div>

      <Collapse in={overview.isOpen} animateOpacity unmountOnExit>
        <div id="country-overview">
          <div className={styles.identity}>
            <div className={styles.flag}>
              <EnhancedFlag key={code} countryCode={code} balanced />
            </div>
            <div className={styles.title}>
              <Text as="div" className={styles.coordinates} fontFamily={font.mono}>
                <span>{code}</span>{location && <span>{location}</span>}
              </Text>
              <Text as="h1" fontFamily={font.display} className={styles.name}>{name}</Text>
              <div className={styles.subtitle}>
                {capital && <span>Capital <strong>{capital}</strong></span>}
                {currency && <span>{currency}</span>}
              </div>
              {facts?.description && <p className={styles.description}>{facts.description}</p>}
            </div>
            <nav className={styles.links} aria-label="Travel and country data">
              <a href={'https://www.google.com/travel/flights?q=' + encodeURIComponent('Flights to ' + name)}
                target="_blank" rel="noopener noreferrer">Flights <ExternalLinkIcon /></a>
              <a href={'https://www.booking.com/searchresults.html?ss=' + encodeURIComponent(name)}
                target="_blank" rel="noopener noreferrer">Hotels <ExternalLinkIcon /></a>
              <button type="button" onClick={modal.onOpen}>Indicators <Icon as={HiChartBar} /></button>
            </nav>
          </div>
          <dl className={styles.facts}>
            {metrics.map(({ label, value, hint, cycle }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <Tooltip label={hint} isDisabled={!hint} hasArrow>
                    {cycle ? (
                      <button type="button" onClick={onCycleBaseCurrency} aria-label={value + ', switch base currency'}>
                        {value} <Icon as={HiArrowsRightLeft} />
                      </button>
                    ) : <span>{display(value)}</span>}
                  </Tooltip>
                </dd>
              </div>
            ))}
          </dl>
          {facts && <TravelFacts facts={facts} />}
        </div>
      </Collapse>

      <BaseModal isOpen={modal.isOpen} onClose={modal.onClose} eyebrow={name} title="Indicators"
        headerMark={<Box flexShrink={0} w="64px" h="40px"><EnhancedFlag countryCode={code} balanced /></Box>}
        bodyProps={{ pt: 0, px: { base: 4, sm: 6 } }}
        size={{ base: 'full', sm: 'xl', md: '2xl' }}>
        <IndicatorsModal countryId={countryId} capital={capital} indicatorsData={indicatorsData} weatherData={weatherData} exchange={exchange} />
      </BaseModal>
    </Box>
  );
}

HeroHeader.propTypes = {
  countryId: PropTypes.string.isRequired,
  countryInfo: PropTypes.shape({
    capital: PropTypes.string, currency: PropTypes.string, currencyName: PropTypes.string,
    officialLanguage: PropTypes.string, population: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    latitude: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    longitude: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    travelFacts: PropTypes.object,
  }).isRequired,
  weatherData: PropTypes.shape({ temperature: PropTypes.number, description: PropTypes.string, timezone: PropTypes.number }),
  exchange: PropTypes.shape({ label: PropTypes.string }),
  onCycleBaseCurrency: PropTypes.func.isRequired,
  indicatorsData: PropTypes.shape({ gdpPerCapitaCurrent: PropTypes.object, lifeExpectancy: PropTypes.object }),
};
