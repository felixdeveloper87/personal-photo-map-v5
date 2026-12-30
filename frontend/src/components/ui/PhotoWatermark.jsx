import PropTypes from 'prop-types';
import { Box, Text } from '@chakra-ui/react';
import { font, palette, type } from '../../design/tokens';

const SIZES = {
  sm: { name: { base: '13px', md: '17px' }, year: { base: '8px', md: '9px' }, gap: { base: 1.5, md: 2 } },
  lg: { name: { base: '22px', md: '30px' }, year: { base: '10px', md: '11px' }, gap: { base: 2.5, md: 3 } },
};

/** Country + year signature laid over a photo. Position it through the style props. */
const PhotoWatermark = ({ countryName, year, size = 'sm', ...rest }) => {
  if (!countryName && !year) return null;
  const s = SIZES[size];

  return (
    <Box
      pointerEvents="none"
      userSelect="none"
      pl={s.gap}
      opacity={0.95}
      textShadow="0 1px 2px rgba(0,0,0,0.55)"
      _after={{ content: '""', position: 'absolute', left: 0, top: '2px', bottom: '1px', w: '2px', borderRadius: 'full', bg: palette.amber[500] }}
      position="relative"
      {...rest}
    >
      {countryName && (
        <Text fontFamily={font.display} fontSize={s.name} fontWeight="400" lineHeight="1.15" letterSpacing="0.01em" color={palette.amber[500]} isTruncated>
          {countryName}
        </Text>
      )}
      {year && (
        <Text {...type.label} fontSize={s.year} fontWeight="500" letterSpacing="0.2em" color={palette.cream[100]} mt={countryName ? '2px' : 0}>
          {year}
        </Text>
      )}
    </Box>
  );
};

PhotoWatermark.propTypes = {
  countryName: PropTypes.string,
  year: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  size: PropTypes.oneOf(['sm', 'lg']),
};

export default PhotoWatermark;
