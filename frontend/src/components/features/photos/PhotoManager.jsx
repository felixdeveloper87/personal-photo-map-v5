import PropTypes from 'prop-types';
import { useContext, useState, useEffect, useMemo } from 'react';
import PhotoGallery from './PhotoGallery';
import AddPhotosButton from '../CountryDetails/AddPhotosButton';
import JourneyStarterSection from '../CountryDetails/JourneyStarterSection';
import { CountriesContext } from '../../../context/CountriesContext';
import { AuthContext } from '../../../context/AuthContext';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import LoginModal from '../../modals/LoginModal';
import RegisterModal from '../../modals/RegisterModal';
import { buildApiUrl, buildImageUrl } from '../../../utils/apiConfig';
import { useLandingTokens } from '../landing/landingUI';
import {
  Box,
  Text,
  Flex,
  VStack,
  Wrap,
  WrapItem,
  Input,
  InputGroup,
  InputRightElement,
  useToast,
  useDisclosure,
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverBody,
  PopoverArrow,
  Icon,
  IconButton,
} from '@chakra-ui/react';
import { FaPlus, FaTimes } from 'react-icons/fa';
import { HiPhoto } from 'react-icons/hi2';
import ModalButton from '../../modals/ModalButton';
import { Chip, ModalState, Panel } from '../../modals/ModalKit';
import { color as atlas, shadow, type } from '../../../design/tokens';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  showSuccessToast,
  showErrorToast,
  showWarningToast,
} from '../../ui/CustomToast';
import {
  DeleteAllByYearButton,
  DeleteAlbum,
  DeleteByYearButton,
} from '../../ui/buttons/CustomButtons';
import {
  ShowAllButton,
  YearSelectableButton,
  AlbumSelectableButton,
} from '../../ui/buttons/SelectableButtons';
import VideoGeneratorButton from './VideoGeneratorButton';

const getAuthHeaders = () => {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

/* ---------------- Fetchers ---------------- */
async function fetchYears(countryId, toast, handleAuthError) {
  const response = await fetch(buildApiUrl(`/api/images/${countryId}/available-years`), {
    headers: getAuthHeaders(),
  });
  if (!response.ok) {
    if (await handleAuthError(response, toast)) return [];
    throw new Error(`Error fetching years: ${response.status}`);
  }
  return response.json();
}

async function fetchAlbums(countryId, toast, handleAuthError) {
  const response = await fetch(buildApiUrl(`/api/albums/${countryId}`), {
    headers: getAuthHeaders(),
  });
  if (!response.ok) {
    if (await handleAuthError(response, toast)) return [];
    throw new Error(`Error fetching albums: ${response.status}`);
  }
  return response.json();
}

async function fetchImages(countryId, year, albumId, showAllSelected, toast, handleAuthError) {
  let url = buildApiUrl(`/api/images/${countryId}`);
  if (albumId) {
    url = buildApiUrl(`/api/albums/${albumId}/images`);
  } else if (year && !showAllSelected) {
    url += `/${year}`;
  }

  const response = await fetch(url, { headers: getAuthHeaders() });
  if (!response.ok) {
    if (await handleAuthError(response, toast)) return [];
    throw new Error(`Error fetching images: ${response.status}`);
  }
  return response.json();
}

/**
 * PhotoManager
 */
const PhotoManager = ({ countryId, onUploadSuccess }) => {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { isPremium } = useContext(AuthContext);
  const { refreshCountriesWithPhotos, triggerMapUpdate } = useContext(CountriesContext);

  // Trata 401/expiração de sessão
  const handleAuthError = async (response, toastInstance) => {
    if (response.status === 401) {
      toastInstance({
        title: 'Session Expired',
        description: 'Your login session has expired. Please log in again.',
        status: 'warning',
        duration: 5000,
        isClosable: true,
      });
      localStorage.removeItem('token');
      localStorage.removeItem('fullname');
      localStorage.removeItem('email');
      localStorage.removeItem('premium');
      setTimeout(() => (window.location.href = '/'), 1500);
      return true;
    }
    return false;
  };

  // States
  const [selectedYear, setSelectedYear] = useState(null);
  const [selectedAlbum, setSelectedAlbum] = useState(null);
  const [newAlbumName, setNewAlbumName] = useState('');
  const [showAllSelected, setShowAllSelected] = useState(false);
  const createAlbumPopover = useDisclosure();

  const [selectedImageIds, setSelectedImageIds] = useState([]);
  const [isSelectionMode, setIsSelectionMode] = useState(false);

  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const loginModal = useDisclosure();
  const registerModal = useDisclosure();

  const t = useLandingTokens();

  // Confirms
  const {
    isOpen: isDeleteConfirmOpen,
    onOpen: onDeleteConfirmOpen,
    onClose: onDeleteConfirmClose,
  } = useDisclosure();
  const {
    isOpen: isDeleteAlbumOpen,
    onOpen: onDeleteAlbumOpen,
    onClose: onDeleteAlbumClose,
  } = useDisclosure();
  const {
    isOpen: isYearDeleteOpen,
    onOpen: onYearDeleteOpen,
    onClose: onYearDeleteClose,
  } = useDisclosure();
  const {
    isOpen: isAllDeleteOpen,
    onOpen: onAllDeleteOpen,
    onClose: onAllDeleteClose,
  } = useDisclosure();

  // Login check
  useEffect(() => {
    const token = localStorage.getItem('token');
    setIsLoggedIn(!!token);
    if (!token) loginModal.onOpen();
  }, [loginModal]);

  /* ---------------- Selection Logic ---------------- */
  const toggleSelectionMode = () => {
    setIsSelectionMode((prev) => {
      const next = !prev;
      if (!next) setSelectedImageIds([]); // limpa ao sair
      return next;
    });
  };

  const handleImageSelection = (imageId) => {
    const key = String(imageId);
    setSelectedImageIds((prev) =>
      prev.some((id) => String(id) === key)
        ? prev.filter((id) => String(id) !== key)
        : [...prev, imageId]
    );
  };

  // helpers pro “select all” conforme conjunto atual
  const selectAllFrom = (list) => {
    const ids = list.map((img) => img.id);
    setSelectedImageIds(ids);
    if (!isSelectionMode) setIsSelectionMode(true);
  };
  const clearSelection = () => setSelectedImageIds([]);

  /* ---------------- useQuery ---------------- */
  const {
    data: yearsData = [],
  } = useQuery({
    queryKey: ['years', countryId],
    queryFn: () => fetchYears(countryId, toast, handleAuthError),
    enabled: !!countryId && isLoggedIn,
  });

  const {
    data: albumsData = [],
  } = useQuery({
    queryKey: ['albums', countryId],
    queryFn: () => fetchAlbums(countryId, toast, handleAuthError),
    enabled: !!countryId && isLoggedIn,
  });

  const {
    data: allImagesData = [],
    isLoading: isLoadingAllImages,
  } = useQuery({
    queryKey: ['allImages', countryId],
    queryFn: () => fetchImages(countryId, null, null, true, toast, handleAuthError),
    enabled: !!countryId && !!isLoggedIn,
  });

  const {
    data: imagesData = [],
    isLoading: isLoadingImages,
  } = useQuery({
    queryKey: ['images', countryId, selectedYear, selectedAlbum, showAllSelected],
    queryFn: () => fetchImages(countryId, selectedYear, selectedAlbum, showAllSelected, toast, handleAuthError),
    enabled: !!countryId && !!isLoggedIn && !!(selectedYear || selectedAlbum || showAllSelected),
    staleTime: 5 * 60 * 1000,
    cacheTime: 10 * 60 * 1000,
  });

  /* ---------------- Mutations ---------------- */
  const queryInvalidations = async () => {
    await Promise.all([
      queryClient.invalidateQueries(['images']),
      queryClient.invalidateQueries(['years']),
      queryClient.invalidateQueries(['albums']),
      queryClient.invalidateQueries(['allImages']),
    ]);
    await refreshCountriesWithPhotos(true);
    triggerMapUpdate();
  };

  const deleteImagesMutation = useMutation({
    mutationFn: async (ids) => {
      const response = await fetch(buildApiUrl('/api/images/delete-multiple'), {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify(ids),
      });
      if (!response.ok) throw new Error('Error deleting images.');
      return response;
    },
    onSuccess: async (_, ids) => {
      showSuccessToast(toast, `${ids.length} image(s) deleted successfully.`);
      triggerMapUpdate();
      try { await queryInvalidations(); } catch (e) { console.error('❌ Post-delete:', e); }
      setSelectedImageIds([]);
      setIsSelectionMode(false);
    },
    onError: () => showErrorToast(toast, 'There was an error deleting the images.'),
  });

  const createAlbumMutation = useMutation({
    mutationFn: async ({ countryId, albumName, imageIds }) => {
      const response = await fetch(buildApiUrl('/api/albums'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ countryId, albumName, imageIds }),
      });
      if (!response.ok) throw new Error('Error creating album.');
      return response.json();
    },
    onSuccess: () => {
      showSuccessToast(toast, 'The album was successfully created.');
      setSelectedImageIds([]);
      setIsSelectionMode(false);
      // Invalidate the specific query for this country
      queryClient.invalidateQueries(['albums', countryId]);
    },
    onError: () => showErrorToast(toast, 'There was an error creating the album.'),
  });

  const deleteAlbumMutation = useMutation({
    mutationFn: async (albumId) => {
      const response = await fetch(buildApiUrl(`/api/albums/${albumId}`), {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      if (!response.ok) throw new Error(`Error deleting album: ${response.statusText}`);
      return response;
    },
    onSuccess: async () => {
      showSuccessToast(toast, 'The album was deleted successfully.');
      triggerMapUpdate();
      try { await queryInvalidations(); } catch (e) { console.error('❌ Album delete:', e); }
    },
    onError: () => showErrorToast(toast, 'There was an error deleting the album.'),
  });

  const deleteImagesByYearMutation = useMutation({
    mutationFn: async ({ countryId, year }) => {
      const response = await fetch(buildApiUrl(`/api/images/${countryId}/${year}`), {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      if (!response.ok) throw new Error(`Error deleting images from year ${year}: ${response.status}`);
      return response;
    },
    onSuccess: async (_, { year }) => {
      showSuccessToast(toast, `All images from year ${year} were deleted successfully.`);
      triggerMapUpdate();
      try { await queryInvalidations(); } catch (e) { console.error('❌ Year delete:', e); }
      setSelectedYear(null);
    },
    onError: (_, { year }) =>
      showErrorToast(toast, `There was an error deleting images from year ${year}.`),
  });

  const deleteAllImagesByCountryMutation = useMutation({
    mutationFn: async (countryIdParam) => {
      const response = await fetch(buildApiUrl(`/api/images/delete-all-images/${countryIdParam}`), {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      if (!response.ok)
        throw new Error(`Error deleting all images of ${countryIdParam.toUpperCase()}: ${response.statusText}`);
      return response;
    },
    onSuccess: async () => {
      showSuccessToast(toast, 'All images were deleted successfully.');
      triggerMapUpdate();
      try { await queryInvalidations(); } catch (e) { console.error('❌ All delete:', e); }
      setShowAllSelected(false);
    },
    onError: () =>
      showErrorToast(toast, `Error deleting all images of ${countryId?.toUpperCase()}.`),
  });

  /* ---------------- Handlers ---------------- */
  const handleCreateAlbum = () => {
    if (!isPremium) {
      showWarningToast(toast, 'Album creation is available only for premium users.');
      return;
    }
    if (!newAlbumName.trim()) {
      showWarningToast(toast, 'Please enter a name for the album.');
      return;
    }
    if (selectedImageIds.length === 0) {
      showWarningToast(toast, 'Please select at least one image.');
      return;
    }
    createAlbumMutation.mutate(
      { countryId, albumName: newAlbumName.trim(), imageIds: selectedImageIds },
      {
        onSuccess: () => {
          setNewAlbumName('');
          createAlbumPopover.onClose();
        },
      }
    );
  };

  const handleDeleteAlbum = (albumId) => {
    if (!albumId) return;
    onDeleteAlbumOpen();
  };

  const handleDeleteImagesByYear = (year) => {
    if (!year) return;
    onYearDeleteOpen();
  };

  const toggleYearSelection = (year) => {
    setSelectedYear((prev) => (prev === year ? null : year));
    setSelectedAlbum(null);
    setShowAllSelected(false);
    setSelectedImageIds([]); // limpa seleção ao trocar o filtro
  };

  const toggleAlbumSelection = (albumId) => {
    setSelectedAlbum((prev) => (prev === albumId ? null : albumId));
    setSelectedYear(null);
    setShowAllSelected(false);
    setSelectedImageIds([]); // limpa seleção ao trocar o filtro
  };

  const toggleShowAll = () => {
    setShowAllSelected((prev) => !prev);
    setSelectedYear(null);
    setSelectedAlbum(null);
    setSelectedImageIds([]); // limpa seleção ao trocar o filtro
  };

  /* ---------------- Mappers ---------------- */
  const mapImageDto = (image) => ({
    url: buildImageUrl(image.filePath || ''),
    fileName: image.fileName || image.filePath?.split('/').pop(),
    id: image.id,
    year: image.year,
    countryId: image.countryId,
    uploadDate: image.uploadDate,
  });

  const sortYearsNewestFirst = (years) =>
    [...years].sort((a, b) => Number(b) - Number(a));

  const sortImagesNewestFirst = (imageList) =>
    [...imageList].sort((a, b) => {
      const yearDiff = Number(b.year || 0) - Number(a.year || 0);
      if (yearDiff !== 0) return yearDiff;

      const aUploadTime = a.uploadDate ? Date.parse(a.uploadDate) : 0;
      const bUploadTime = b.uploadDate ? Date.parse(b.uploadDate) : 0;
      const uploadDiff = bUploadTime - aUploadTime;
      if (uploadDiff !== 0) return uploadDiff;

      return Number(b.id || 0) - Number(a.id || 0);
    });

  const mapAlbumDto = (album) => ({
    id: album.id,
    name: album.albumName || album.name, // Support both formats
    albumName: album.albumName || album.name,
    countryId: album.countryId,
    userId: album.userId,
    numberOfImages: album.numberOfImages || 0,
  });

  const allImages = useMemo(
    () => (Array.isArray(allImagesData) ? sortImagesNewestFirst(allImagesData.map(mapImageDto)) : []),
    [allImagesData]
  );

  const images = useMemo(
    () => (Array.isArray(imagesData) ? sortImagesNewestFirst(imagesData.map(mapImageDto)) : []),
    [imagesData]
  );

  const sortedYearsData = useMemo(
    () => (Array.isArray(yearsData) ? sortYearsNewestFirst(yearsData) : []),
    [yearsData]
  );

  const albumsWithImages = useMemo(
    () => (Array.isArray(albumsData) 
      ? albumsData
          .map(mapAlbumDto)
          .filter((a) => a.numberOfImages && a.numberOfImages > 0)
      : []),
    [albumsData]
  );

  return (
    <Box
      position="relative"
      bg={t.bg}
    >
      <Box position="relative" zIndex={1}>
      {/* Controles / Filtros */}
      <Box mb={4}>
        {!isLoadingAllImages && allImages.length > 0 && (
          <Flex justify="space-between" align="center" gap={3} wrap="wrap" mb={4}>
            <Text as="h2" {...type.display} color={atlas.text}>
              Photos <Text as="span" fontSize="md" fontFamily="inherit" color={atlas.textSoft}>({allImages.length})</Text>
            </Text>
            <Flex gap={2} align="center" wrap="wrap">
              <ModalButton size="sm" variant="ghost" aria-pressed={isSelectionMode} onClick={toggleSelectionMode}>
                {isSelectionMode ? 'Exit selection' : 'Select photos'}
              </ModalButton>
              <AddPhotosButton countryId={countryId} onUploadSuccess={onUploadSuccess} />
            </Flex>
          </Flex>
        )}
        {!isLoadingAllImages && allImages.length === 0 && (
          <JourneyStarterSection countryId={countryId} onUploadSuccess={onUploadSuccess} />
        )}

        {allImages.length > 0 && (
          <Wrap
            spacing={{ base: 2, sm: 3, md: 3 }}
            justify="flex-start"
            align="center"
          >
            {/* Anos */}
            {sortedYearsData.map((year) => (
              <WrapItem key={year}>
                <YearSelectableButton
                  year={year}
                  isSelected={selectedYear === year}
                  onClick={() => toggleYearSelection(year)}
                />
              </WrapItem>
            ))}

            {/* Álbuns com fotos */}
            {albumsWithImages.map((album) => (
              <WrapItem key={album.id}>
                <AlbumSelectableButton
                  album={album}
                  isSelected={selectedAlbum === album.id}
                  onClick={() => toggleAlbumSelection(album.id)}
                />
              </WrapItem>
            ))}

            {/* Botão para criar novo álbum (Premium) */}
            {isPremium && (
              <WrapItem>
                <Popover
                  isOpen={createAlbumPopover.isOpen}
                  onOpen={createAlbumPopover.onOpen}
                  onClose={createAlbumPopover.onClose}
                  placement="bottom"
                  closeOnBlur={true}
                >
                  <PopoverTrigger>
                    <Chip
                      h={{ base: '32px', sm: '36px' }}
                      px={{ base: 3, sm: 4 }}
                      fontSize={{ base: 'xs', sm: 'sm' }}
                      borderStyle="dashed"
                      borderColor={atlas.primarySoftBorder}
                      color={atlas.primary}
                      icon={FaPlus}
                    >
                      New album
                    </Chip>
                  </PopoverTrigger>
                  <PopoverContent
                    bg={atlas.surfaceRaised}
                    borderColor={atlas.hairlineMid}
                    borderRadius="14px"
                    boxShadow={shadow.lg}
                    w={{ base: "90vw", sm: "320px" }}
                  >
                    <PopoverArrow bg={atlas.surfaceRaised} />
                    <PopoverBody p={4}>
                      <VStack spacing={3} align="stretch">
                        <Text {...type.eyebrow} color={atlas.primary}>
                          Create new album
                        </Text>
                        <InputGroup size="md">
                          <Input
                            placeholder="Album name"
                            value={newAlbumName}
                            onChange={(e) => setNewAlbumName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && newAlbumName.trim() && selectedImageIds.length > 0) {
                                handleCreateAlbum();
                              }
                            }}
                          />
                          {newAlbumName && (
                            <InputRightElement>
                              <IconButton
                                aria-label="Clear album name"
                                icon={<Icon as={FaTimes} boxSize={2.5} />}
                                size="xs"
                                variant="ghost"
                                color={atlas.textMuted}
                                onClick={() => setNewAlbumName('')}
                              />
                            </InputRightElement>
                          )}
                        </InputGroup>
                        <Text fontSize="xs" color={atlas.textMuted}>
                          {selectedImageIds.length > 0
                            ? `${selectedImageIds.length} photo(s) selected`
                            : 'Select photos to add to album'}
                        </Text>
                        <ModalButton
                          size="sm"
                          onClick={handleCreateAlbum}
                          isLoading={createAlbumMutation.isLoading}
                          isDisabled={!newAlbumName.trim() || selectedImageIds.length === 0}
                          w="full"
                        >
                          Create album
                        </ModalButton>
                      </VStack>
                    </PopoverBody>
                  </PopoverContent>
                </Popover>
              </WrapItem>
            )}

            {(sortedYearsData.length > 1 || (sortedYearsData.length >= 1 && albumsWithImages.length >= 1)) && (
              <WrapItem>
                <ShowAllButton isSelected={showAllSelected} onClick={toggleShowAll} />
              </WrapItem>
            )}
          </Wrap>
        )}
      </Box>

      {/* Listagem de imagens */}
      {((selectedYear || selectedAlbum || showAllSelected) && isLoadingImages) ||
      (!(selectedYear || selectedAlbum || showAllSelected) && isLoadingAllImages) ? (
        <ModalState kind="loading" title="Loading photos…" py={8} />
      ) : (selectedYear || selectedAlbum || showAllSelected) ? (
        images.length > 0 ? (
          <PhotoGallery
            images={images}
            onDeleteSelectedImages={() => onDeleteConfirmOpen()}
            selectedImageIds={selectedImageIds}
            isSelectionMode={isSelectionMode}
            toggleSelectionMode={toggleSelectionMode}
            handleImageSelection={handleImageSelection}
            onSelectAll={(list) => selectAllFrom(list)}     // NEW: select all (lista filtrada)
            onClearSelection={clearSelection}               // NEW: unselect all
          />
        ) : (
          <Panel mx={{ base: 2, sm: 3, md: 4 }}>
            <ModalState kind="empty" icon={HiPhoto} title="No photos match these filters" py={6}>
              Try selecting another year or album.
            </ModalState>
          </Panel>
        )
      ) : (
        allImages.length > 0 && (
          <PhotoGallery
            images={allImages}
            onDeleteSelectedImages={() => onDeleteConfirmOpen()}
            selectedImageIds={selectedImageIds}
            isSelectionMode={isSelectionMode}
            toggleSelectionMode={toggleSelectionMode}
            handleImageSelection={handleImageSelection}
            onSelectAll={(list) => selectAllFrom(list)}     // NEW
            onClearSelection={clearSelection}               // NEW
          />
        )
      )}

      {/* Botão de vídeo geral quando não há filtros específicos */}
      {!(selectedYear || selectedAlbum || showAllSelected) && allImages.length > 0 && (
        <Flex mt={4} justify="center">
          <VideoGeneratorButton
            selectedIds={selectedImageIds}
            images={allImages}
            context="country"
            contextName={countryId}
          />
        </Flex>
      )}

      {/* Botões de ação contextual */}
      {(selectedYear || selectedAlbum) && (
        <Flex mt={2} justify="center" direction={{ base: 'column', sm: 'row' }} align="center" gap={3}>
          {/* Botão de vídeo para ano selecionado */}
          {selectedYear && (
            <VideoGeneratorButton
              selectedIds={selectedImageIds}
              images={images}
              context="year"
              contextName={countryId}
              contextYear={selectedYear}
            />
          )}
          
          {/* Botão de vídeo para álbum selecionado */}
          {selectedAlbum && (
            <VideoGeneratorButton
              selectedIds={selectedImageIds}
              images={images}
              context="album"
              contextName={countryId}
              contextAlbum={albumsData.find(a => a.id === selectedAlbum)?.name}
            />
          )}
          
          {/* Botões de delete existentes */}
          {selectedAlbum && (
            <DeleteAlbum onClick={() => handleDeleteAlbum(selectedAlbum)} isLoading={deleteAlbumMutation.isLoading} borderRadius="xl" />
          )}
          {selectedYear && (
            <DeleteByYearButton
              year={selectedYear}
              onClick={() => handleDeleteImagesByYear(selectedYear)}
              isLoading={deleteImagesByYearMutation.isLoading}
            />
          )}
        </Flex>
      )}

      {showAllSelected && (
        <Flex mt={2} justify="center" gap={3}>
          <VideoGeneratorButton
            selectedIds={selectedImageIds}
            images={images}
            context="country"
            contextName={countryId}
          />
          <DeleteAllByYearButton
            year={selectedYear}
            onClick={onAllDeleteOpen}
            isLoading={deleteAllImagesByCountryMutation.isLoading}
          />
        </Flex>
      )}

      {/* Confirmações */}
      <ConfirmDialog
        isOpen={isDeleteConfirmOpen}
        onClose={onDeleteConfirmClose}
        onConfirm={() => {
          deleteImagesMutation.mutate(selectedImageIds.map((id) => Number(id)));
          onDeleteConfirmClose();
        }}
        title="Delete Images"
        message={`Are you sure you want to delete ${selectedImageIds.length} image(s)? This action cannot be undone.`}
      />

      <ConfirmDialog
        isOpen={isDeleteAlbumOpen}
        onClose={onDeleteAlbumClose}
        onConfirm={() => {
          if (selectedAlbum) deleteAlbumMutation.mutate(selectedAlbum);
          onDeleteAlbumClose();
        }}
        title="Delete Album"
        message="Are you sure you want to delete this album and all of its images?"
      />

      <ConfirmDialog
        isOpen={isYearDeleteOpen}
        onClose={onYearDeleteClose}
        onConfirm={() => {
          if (selectedYear) deleteImagesByYearMutation.mutate({ countryId, year: selectedYear });
          onYearDeleteClose();
        }}
        title="Delete Images by Year"
        message={`Are you sure you want to delete all images from year ${selectedYear}? This action cannot be undone.`}
      />

      <ConfirmDialog
        isOpen={isAllDeleteOpen}
        onClose={onAllDeleteClose}
        onConfirm={() => {
          deleteAllImagesByCountryMutation.mutate(countryId);
          onAllDeleteClose();
        }}
        title="Delete All Images"
        message={`Are you sure you want to delete all images of ${countryId.toUpperCase()}? This action cannot be undone.`}
      />

      {/* Auth Modals */}
      <LoginModal
        isOpen={loginModal.isOpen}
        onClose={loginModal.onClose}
        onSwitchToRegister={() => {
          loginModal.onClose();
          registerModal.onOpen();
        }}
      />
      <RegisterModal
        isOpen={registerModal.isOpen}
        onClose={registerModal.onClose}
        onSwitchToLogin={() => {
          registerModal.onClose();
          loginModal.onOpen();
        }}
      />
      </Box>
    </Box>
  );
};

PhotoManager.propTypes = {
  countryId: PropTypes.string.isRequired,
  onUploadSuccess: PropTypes.func,
};

export default PhotoManager;
