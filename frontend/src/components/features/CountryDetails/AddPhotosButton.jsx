import { useContext } from 'react';
import PropTypes from 'prop-types';
import { Button, useDisclosure } from '@chakra-ui/react';
import { AddIcon } from '@chakra-ui/icons';
import { AuthContext } from '../../../context/AuthContext';
import { color } from '../../../design/tokens';
import EnhancedImageUploaderModal from '../../modals/EnhancedImageUploaderModal';

export default function AddPhotosButton({ countryId, onUploadSuccess, first = false }) {
  const { isOpen, onOpen, onClose } = useDisclosure();
  const { isLoggedIn } = useContext(AuthContext);
  if (!isLoggedIn) return null;
  return (
    <>
      <Button size="sm" minH="40px" px={4} borderRadius="8px" bg={color.primary} color={color.textOnBrand}
        _hover={{ bg: color.primaryHover }} onClick={onOpen} leftIcon={<AddIcon boxSize={3} />}>
        {first ? 'Add first photo' : 'Add photos'}
      </Button>
      <EnhancedImageUploaderModal isOpen={isOpen} onClose={onClose} onUploadSuccess={onUploadSuccess} countryId={countryId} />
    </>
  );
}

AddPhotosButton.propTypes = {
  countryId: PropTypes.string.isRequired,
  onUploadSuccess: PropTypes.func,
  first: PropTypes.bool,
};
