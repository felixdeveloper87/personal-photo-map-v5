import countries from 'i18n-iso-countries';

// REST Countries uses UNK for Kosovo, which has no official ISO code.
const toAlpha2 = (alpha3) => (alpha3 === 'UNK' ? 'XK' : countries.alpha3ToAlpha2(alpha3));

export function summarizeList(items, max = 3) {
  if (!items?.length) return null;
  const hidden = items.length - max;
  return items.slice(0, max).join(', ') + (hidden > 0 ? ' +' + hidden : '');
}

export function formatCurrencies(currencies) {
  const labels = (currencies ?? [])
    .filter(({ code, name }) => code || name)
    .map(({ code, name }) => (code && name ? name + ' (' + code + ')' : name || code));
  return summarizeList(labels);
}

// The UN is left out because nearly every country belongs to it.
const ORGANIZATIONS = [
  ['eu', 'European Union'],
  ['african_union', 'African Union'],
  ['arab_league', 'Arab League'],
  ['asean', 'ASEAN'],
  ['commonwealth', 'Commonwealth'],
  ['nato', 'NATO'],
  ['opec', 'OPEC'],
  ['schengen', 'Schengen Area'],
  ['eurozone', 'Eurozone'],
  ['brics', 'BRICS'],
  ['g7', 'G7'],
  ['g20', 'G20'],
];

export function countryOrganizations(memberships) {
  return ORGANIZATIONS
    .filter(([key]) => memberships?.includes(key))
    .map(([key, name]) => ({ key, name }));
}

export function travelEssentials(facts) {
  const { callingCodes, drivingSide, measurementSystem, temperatureScale } = facts;
  const units = [
    temperatureScale && '°' + temperatureScale[0].toUpperCase(),
    measurementSystem,
  ].filter(Boolean).join(', ');

  return [
    { label: 'Calling code', value: summarizeList(callingCodes?.map((code) => '+' + code)) },
    { label: 'Drives on the', value: drivingSide },
    { label: 'Units', value: units },
  ].filter(({ value }) => value);
}

export function neighborCountries(borders, countriesWithPhotos) {
  const visited = new Set(
    (countriesWithPhotos ?? []).map((item) => {
      const code = String(item?.countryId ?? item).toUpperCase();
      return code === 'UK' ? 'GB' : code;
    })
  );
  return (borders ?? [])
    .map(toAlpha2)
    .filter(Boolean)
    .map((code) => ({ code, name: countries.getName(code, 'en') || code, visited: visited.has(code) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
