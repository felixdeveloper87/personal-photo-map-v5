import PropTypes from 'prop-types';
import { useState } from 'react';
import { useDisclosure, Text, HStack, Icon } from '@chakra-ui/react';
import { FaVideo, FaPlay } from 'react-icons/fa';
import { HiFilm } from 'react-icons/hi2';
import TimelineVideoGeneratorRefactored from '../videos/components/TimelineVideoGeneratorRefactored';
import BaseModal from '../../modals/BaseModal';
import ModalButton from '../../modals/ModalButton';
import { ToneBadge } from '../../modals/ModalKit';
import { color } from '../../../design/tokens';

/**
 * VideoGeneratorButton - Botão para gerar vídeos de fotos filtradas
 * 
 * Funcionalidades:
 * - Gera vídeos de fotos por país, ano ou álbum
 * - Mostra preview das fotos que serão incluídas
 * - Abre modal com gerador de vídeo
 * - Suporte a diferentes contextos (país, ano, álbum)
 */
const VideoGeneratorButton = ({ 
  images = [], 
  context = 'country', 
  contextName = '', 
  contextYear = null,
  selectedIds,
  contextAlbum = null,
  isDisabled = false 
}) => {
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [isHovered, setIsHovered] = useState(false);

  // Determina o título baseado no contexto
  const getContextTitle = () => {
    if (contextAlbum) return `Album: ${contextAlbum}`;
    if (context === 'timeline' && contextYear) return `Timeline - ${contextYear}`;
    if (context === 'timeline') return 'Complete Timeline';
    if (contextYear) return `Year: ${contextYear}`;
    return `Country: ${contextName}`;
  };

  // Determina o subtítulo baseado no contexto
  const getContextSubtitle = () => {
    if (contextAlbum) return `${images.length} photos in album`;
    if (context === 'timeline' && contextYear) return `${images.length} photos from ${contextYear}`;
    if (context === 'timeline') return `${images.length} photos from your timeline`;
    if (contextYear) return `${images.length} photos from ${contextYear}`;
    return `${images.length} photos from ${contextName}`;
  };

  // Verifica se pode gerar vídeo
  const canGenerateVideo = images.length >= 2; // Mínimo 2 fotos para vídeo
  const count = selectedIds?.length || images.length;

  if (isDisabled || !canGenerateVideo) {
    return null;
  }

  return (
    <>
      <ModalButton
        variant="secondary"
        size="sm"
        h={{ base: '34px', sm: '36px' }}
        px={{ base: 3, sm: 4 }}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onClick={onOpen}
        isDisabled={!canGenerateVideo}
        aria-label={`Generate video from ${count} ${count === 1 ? 'photo' : 'photos'}`}
      >
        <HStack spacing={2}>
          <Icon as={isHovered ? FaPlay : FaVideo} color={color.primary} />
          <Text as="span" display={{ base: 'none', sm: 'inline' }}>
            Generate video
          </Text>
          <ToneBadge tone="brand" display={{ base: 'none', sm: 'inline-flex' }} px={2} py={0.5}>
            {count}
          </ToneBadge>
        </HStack>
      </ModalButton>

      <BaseModal
        isOpen={isOpen}
        onClose={onClose}
        eyebrow={getContextTitle()}
        title="Video generator"
        subtitle={getContextSubtitle()}
        icon={HiFilm}
        size={{ base: 'full', sm: '2xl', md: '4xl', xl: '6xl' }}
        maxHeight="90vh"
      >
        <TimelineVideoGeneratorRefactored images={images} selectedIds={selectedIds} onClose={onClose} />
      </BaseModal>
    </>
  );
};

export default VideoGeneratorButton;

VideoGeneratorButton.propTypes = {
  images: PropTypes.array,
  selectedIds: PropTypes.array,
  context: PropTypes.string,
  contextName: PropTypes.string,
  contextYear: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  contextAlbum: PropTypes.string,
  isDisabled: PropTypes.bool,
};
