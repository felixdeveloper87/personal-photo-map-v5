import { useContext } from 'react';
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { CheckIcon } from '@chakra-ui/icons';
import { VisuallyHidden } from '@chakra-ui/react';
import { CountriesContext } from '../../../context/CountriesContext';
import EnhancedFlag from './EnhancedFlag';
import { countryOrganizations, neighborCountries, travelEssentials } from './countryFacts.js';
import organizationFlags from './organizationFlags';
import styles from './CountryOverview.module.css';

export default function TravelFacts({ facts }) {
  const { countriesWithPhotos } = useContext(CountriesContext);
  const essentials = travelEssentials(facts);
  const organizations = countryOrganizations(facts.memberships);
  const neighbors = neighborCountries(facts.borders, countriesWithPhotos);
  const visitedCount = neighbors.filter(({ visited }) => visited).length;

  if (!essentials.length && !organizations.length && !neighbors.length) return null;

  return (
    <div className={styles.travel}>
      {(essentials.length > 0 || organizations.length > 0) && (
        <section aria-labelledby="travel-essentials">
          <VisuallyHidden as="h2" id="travel-essentials">Good to know before you go</VisuallyHidden>
          <dl className={styles.essentials}>
            {essentials.map(({ label, value }) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}
            {organizations.length > 0 && (
              <div className={styles.organizations}>
                <dt>Member of</dt>
                {organizations.map(({ key, name }) => (
                  <dd key={key}>
                    {organizationFlags[key] && <img src={organizationFlags[key]} alt="" />}
                    {name}
                  </dd>
                ))}
              </div>
            )}
          </dl>
        </section>
      )}

      {neighbors.length > 0 && (
        <section aria-labelledby="neighboring-countries">
          <div className={styles.neighborsHeading}>
            <h2 id="neighboring-countries">Neighboring countries</h2>
            {visitedCount > 0 && <p>You have photos from {visitedCount} of {neighbors.length}</p>}
          </div>
          <ul className={styles.neighbors}>
            {neighbors.map(({ code, name, visited }) => (
              <li key={code}>
                <Link to={'/countries/' + code.toLowerCase()} className={visited ? styles.visited : undefined}>
                  <span className={styles.neighborFlag} aria-hidden="true"><EnhancedFlag countryCode={code} /></span>
                  {name}
                  {visited && <><CheckIcon boxSize={3} aria-hidden="true" /><VisuallyHidden>, you have photos here</VisuallyHidden></>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

TravelFacts.propTypes = {
  facts: PropTypes.shape({
    borders: PropTypes.arrayOf(PropTypes.string),
    memberships: PropTypes.arrayOf(PropTypes.string),
  }).isRequired,
};
