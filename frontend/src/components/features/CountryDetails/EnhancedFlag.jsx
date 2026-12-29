import { useState } from 'react';
import PropTypes from 'prop-types';
import { Box, Icon } from '@chakra-ui/react';
import Flag from 'react-world-flags';
import { FaGlobe } from 'react-icons/fa';
import countries from 'i18n-iso-countries';
import { getCachedFlag, normalizeCountryCode } from '../../../utils/flagNormalizer';

// The overview reserves a 1.6:1 slot. Aim for the same visible area across
// flag shapes, then cap both dimensions to keep the entire silhouette inside.
function balanceFlag({ currentTarget: image }) {
  const ratio = image.naturalWidth / image.naturalHeight;
  if (!Number.isFinite(ratio) || ratio <= 0) return;
  const width = Math.sqrt(ratio);
  image.style.width = Math.min(100, width / 1.6 * 100) + '%';
  image.style.height = Math.min(100, 100 / width) + '%';
}

export default function EnhancedFlag({ countryCode, balanced = false }) {
  const code = normalizeCountryCode(countryCode);
  const [fallback, setFallback] = useState(null);
  const alt = 'Flag of ' + (countries.getName(code || '', 'en') || code);
  const unavailable = (
    <Box role="img" aria-label={alt + ' (not available)'} color="inherit" display="grid" placeItems="center" h="full">
      <Icon as={FaGlobe} boxSize={balanced ? 10 : '1em'} />
    </Box>
  );

  async function tryFallback() {
    setFallback({ code });
    try {
      const url = await getCachedFlag(code, { preferFormat: 'png', maxRetries: 2, timeout: 3000 });
      if (url) setFallback({ code, url });
    } catch {
      // Leave the accessible placeholder in place.
    }
  }

  const props = {
    alt,
    onLoad: balanced ? balanceFlag : undefined,
    style: { width: '100%', height: '100%', display: 'block', objectFit: 'contain', objectPosition: 'center' },
  };

  return (
    <Box w="full" h="full" display="grid" placeItems="center"
      sx={{ gridTemplateRows: 'minmax(0, 1fr)', gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fallback?.code === code ? (
        fallback.url ? <img {...props} src={fallback.url} onError={() => setFallback({ code })} /> : unavailable
      ) : (
        <Flag key={code} {...props} code={code} onError={tryFallback} fallback={unavailable} />
      )}
    </Box>
  );
}

EnhancedFlag.propTypes = {
  countryCode: PropTypes.string.isRequired,
  balanced: PropTypes.bool,
};
