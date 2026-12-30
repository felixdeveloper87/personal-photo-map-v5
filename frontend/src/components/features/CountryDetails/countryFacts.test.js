import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import countries from 'i18n-iso-countries';
import { formatCurrencies, neighborCountries, summarizeList, travelEssentials } from './countryFacts.js';

countries.registerLocale(createRequire(import.meta.url)('i18n-iso-countries/langs/en.json'));

test('long lists are shortened with a count', () => {
  assert.equal(summarizeList(['a', 'b', 'c']), 'a, b, c');
  assert.equal(summarizeList(['a', 'b', 'c', 'd', 'e']), 'a, b, c +2');
  assert.equal(summarizeList([]), null);
  assert.equal(summarizeList(undefined), null);
});

test('every currency is shown', () => {
  assert.equal(
    formatCurrencies([{ code: 'PAB', name: 'Panamanian balboa' }, { code: 'USD', name: 'United States dollar' }]),
    'Panamanian balboa (PAB), United States dollar (USD)'
  );
  assert.equal(formatCurrencies([]), null);
});

test('essentials skip whatever the API does not know', () => {
  assert.deepEqual(
    travelEssentials({ callingCodes: ['41'], drivingSide: 'right', measurementSystem: 'metric', temperatureScale: 'Celsius', schengen: true, eurozone: false }),
    [
      { label: 'Calling code', value: '+41' },
      { label: 'Drives on the', value: 'right' },
      { label: 'Units', value: '°C, metric' },
      { label: 'Part of', value: 'Schengen Area' },
    ]
  );
  assert.deepEqual(travelEssentials({ callingCodes: null, drivingSide: null }), []);
});

test('neighbors resolve to names, including Kosovo, and mark visited ones', () => {
  const result = neighborCountries(['HRV', 'UNK', 'ZZZ'], [{ countryId: 'hr' }]);
  assert.deepEqual(result.map(({ code, visited }) => [code, visited]), [['HR', true], ['XK', false]]);
  assert.equal(result[1].name, 'Kosovo');
  assert.equal(neighborCountries(['GBR'], [{ countryId: 'uk' }])[0].visited, true);
  assert.deepEqual(neighborCountries(null, undefined), []);
});
