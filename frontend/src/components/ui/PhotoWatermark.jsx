import PropTypes from 'prop-types';
import { Box, Text } from '@chakra-ui/react';
import { font, palette, type } from '../../design/tokens';

const SIZES = {
  sm: { name: { base: '12px', md: '14px' }, year: { base: '7px', md: '8px' }, gap: { base: 1, md: 1.5 } },
  lg: { name: { base: '17px', md: '21px' }, year: { base: '8px', md: '9px' }, gap: { base: 2, md: 2.5 } },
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
      opacity={0.8}
      textShadow="0 0 2px rgba(0,0,0,0.45), 0 1px 3px rgba(0,0,0,0.5)"
      _after={{ content: '""', position: 'absolute', left: 0, top: '2px', bottom: '1px', w: '1px', bg: palette.amber[500], opacity: 0.6 }}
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
