import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { Box, Button, Flex, HStack, Image, Select, SimpleGrid, Text } from '@chakra-ui/react';
import { HiCheck } from 'react-icons/hi2';
import { buildSizedImageUrl } from '../../../../utils/apiConfig';
import { color, radius, type } from '../../../../design/tokens';
import ModalButton from '../../../modals/ModalButton';
import { ModalActions, Panel } from '../../../modals/ModalKit';
import { selectPhotos } from '../utils/reel';
import { places } from '../utils/atlas';
import { photoKey } from '../utils/videoSelection';

const countryName = id => places[id?.toUpperCase()]?.[0] || id;
const options = (photos, field) => [...new Set(photos.map(p => p[field]).filter(Boolean).map(String))];

export default function VideoPhotoPicker({ images, initial, onApply, onCancel }) {
  const [selected, setSelected] = useState(() => new Set(initial.map(photoKey)));
  const [year, setYear] = useState('');
  const [country, setCountry] = useState('');
  const ordered = useMemo(() => selectPhotos(images, true), [images]);
  const years = useMemo(() => options(ordered, 'year').sort((a, b) => b - a), [ordered]);
  const countries = useMemo(() => options(ordered, 'countryId').sort((a, b) =>
    countryName(a).localeCompare(countryName(b))), [ordered]);
  const visible = ordered.filter(p => (!year || String(p.year) === year) && (!country || p.countryId === country));
  const count = images.filter(photo => selected.has(photoKey(photo))).length;
  const allVisible = visible.length > 0 && visible.every(photo => selected.has(photoKey(photo)));

  function change(list, include) {
    setSelected(previous => {
      const next = new Set(previous);
      for (const photo of list) {
        if (include) next.add(photoKey(photo));
        else next.delete(photoKey(photo));
      }
      return next;
    });
  }

  return (
    <Panel display="flex" flexDirection="column" maxH="75dvh" p={{ base: 2, md: 4 }}>
      <HStack justify="space-between" mb={3}>
        <Text {...type.eyebrow} color={color.primary}>Choose photos</Text>
        <Text fontSize="sm" role="status">{count} of {images.length} selected</Text>
      </HStack>
      <Flex gap={2} wrap="wrap" mb={3} align="center">
        {years.length > 1 && (
          <Select size="sm" w="auto" aria-label="Filter by year" value={year} onChange={e => setYear(e.target.value)}>
            <option value="">All years</option>
            {years.map(y => <option key={y} value={y}>{y}</option>)}
          </Select>
        )}
        {countries.length > 1 && (
          <Select size="sm" w="auto" maxW="100%" aria-label="Filter by country" value={country} onChange={e => setCountry(e.target.value)}>
            <option value="">All countries</option>
            {countries.map(id => <option key={id} value={id}>{countryName(id)}</option>)}
          </Select>
        )}
        <Button size="sm" variant="outline" isDisabled={!visible.length} onClick={() => change(visible, !allVisible)}>
          {allVisible ? 'Deselect' : 'Select'} {year || country ? 'visible' : 'all'} ({visible.length})
        </Button>
        <Button size="sm" variant="ghost" isDisabled={!count} onClick={() => setSelected(new Set())}>Clear all</Button>
      </Flex>
      <Box flex="1 1 auto" overflowY="auto" minH="110px" p={1} maxH="55dvh">
        {!visible.length && <Text color={color.textSoft}>No photos match these filters.</Text>}
        <SimpleGrid columns={{ base: 3, sm: 4, md: 6, xl: 8 }} spacing={2}>
          {visible.map((item, i) => {
            const checked = selected.has(photoKey(item));
            const label = [item.fileName || 'Photo ' + (i + 1), countryName(item.countryId), item.year].filter(Boolean).join(' · ');
            return (
              <Box key={photoKey(item)} as="button" type="button" aria-label={label} title={label}
                aria-pressed={checked} onClick={() => change([item], !checked)}
                position="relative" overflow="hidden" border="2px solid" borderRadius={radius.md}
                borderColor={checked ? color.primary : color.hairlineMid} sx={{ aspectRatio: '1' }}>
                <Image src={buildSizedImageUrl(item.url)} alt="" loading="lazy" w="100%" h="100%" objectFit="cover"
                  onError={e => { if (e.currentTarget.getAttribute('src') !== item.url) e.currentTarget.src = item.url; }} />
                <Flex position="absolute" top={1} right={1} borderRadius="full" boxSize={5} align="center" justify="center"
                  bg={checked ? color.primary : 'blackAlpha.500'} border="1px solid white" color="black">
                  {checked && <HiCheck />}
                </Flex>
              </Box>
            );
          })}
        </SimpleGrid>
      </Box>
      <Box pt={3}>
        <ModalActions align="center">
          <ModalButton variant="secondary" onClick={onCancel}>Cancel</ModalButton>
          <ModalButton variant="primary" isDisabled={!count} onClick={() => onApply(selected)}>
            Use {count} {count === 1 ? 'photo' : 'photos'}
          </ModalButton>
        </ModalActions>
      </Box>
    </Panel>
  );
}

VideoPhotoPicker.propTypes = {
  images: PropTypes.array.isRequired, initial: PropTypes.array.isRequired,
  onApply: PropTypes.func.isRequired, onCancel: PropTypes.func.isRequired,
};
