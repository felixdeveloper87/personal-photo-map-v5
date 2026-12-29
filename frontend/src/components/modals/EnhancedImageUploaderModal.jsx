// frontend/src/components/modals/EnhancedImageUploaderModal.jsx
import { useState, useContext, useMemo, useCallback, useEffect, useRef } from 'react';
import {
  Box,
  Collapse,
  HStack,
  Flex,
  Spinner,
  Icon,
  Image,
  NumberDecrementStepper,
  NumberIncrementStepper,
  NumberInput,
  NumberInputField,
  NumberInputStepper,
  SimpleGrid,
  Text,
  VStack,
  useDisclosure,
  useToast,
} from '@chakra-ui/react';
import {
  HiCheckCircle,
  HiChevronDown,
  HiCloudArrowUp,
  HiMapPin,
  HiPhoto,
  HiXCircle,
} from 'react-icons/hi2';
import PropTypes from 'prop-types';
import countries from 'i18n-iso-countries';
import EnhancedFlag from '../features/CountryDetails/EnhancedFlag';
import BaseModal from './BaseModal';
import ModalButton from './ModalButton';
import { ModalNotice, ToneProgress } from './ModalKit';
import { CountriesContext } from '../../context/CountriesContext';
import { buildApiUrl } from '../../utils/apiConfig';
import { extractPhotoMetadata as extractMetadata } from '../../utils/photoMetadataExtractor';
import { color, font, tones } from '../../design/tokens';

const CURRENT_YEAR = new Date().getFullYear();
const RECENT_YEARS = Array.from({ length: 16 }, (_, i) => CURRENT_YEAR - i);
const MIN_YEAR = 1900;
const MAX_FILES = 20;

const EnhancedImageUploaderModal = ({ isOpen, onClose, onUploadSuccess, countryId }) => {
  const toast = useToast({ position: 'top' });
  const { refreshCountriesWithPhotos } = useContext(CountriesContext);
  const { isOpen: isAutoDetailsOpen, onToggle: onAutoDetailsToggle } = useDisclosure();
  const fileInputRef = useRef(null);

  // Files & EXIF
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [photoMetadata, setPhotoMetadata] = useState({}); // { [file.name]: { year, date, hasGPS, original } }
  const [isLoading, setIsLoading] = useState(false);
  const [fileProgress, setFileProgress] = useState({});
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResults, setUploadResults] = useState([]);
  const [isDragging, setIsDragging] = useState(false);

  // Year strategy: 'auto' (per-photo EXIF) | 'manual' (one year for all)
  const [yearStrategy, setYearStrategy] = useState('auto');
  const [manualYear, setManualYear] = useState('');

  // Thumbnails: one object URL per file, revoked when the selection changes or the modal unmounts.
  const previews = useMemo(() => selectedFiles.map((f) => URL.createObjectURL(f)), [selectedFiles]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  // ----- helpers -----
  const showToast = useCallback(
    (title, description, status = 'info') => {
      toast({ title, description, status, duration: 3500, isClosable: true });
    },
    [toast]
  );

  const getAuthHeaders = () => {
    const token = localStorage.getItem('token');
    if (!token || token.trim() === '' || token === 'null' || token === 'undefined') {
      return {};
    }
    return { Authorization: `Bearer ${token}` }; // Do not set Content-Type with FormData
  };

  const extractPhotoMetadata = async (file) => {
    try {
      const metadata = await extractMetadata(file);
      return {
        year: metadata.year,
        date: metadata.photoDate,
        hasGPS: metadata.hasGPS,
        original: metadata.originalExif,
      };
    } catch (error) {
      console.error('Erro ao extrair metadados:', error);
      const fileDate = new Date(file.lastModified);
      return {
        year: fileDate.getFullYear(),
        date: fileDate.toISOString(),
        hasGPS: false,
        original: null,
      };
    }
  };

  const readAllExif = async (files) => {
    const meta = {};
    for (const f of files) {
      meta[f.name] = await extractPhotoMetadata(f);
    }
    return meta;
  };

  const asInt = (v) => {
    const n = typeof v === 'string' ? parseInt(v, 10) : v;
    return Number.isNaN(n) ? null : n;
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const totalFileSize = selectedFiles.reduce((total, file) => total + file.size, 0);

  // ----- derived -----
  const detectedYears = useMemo(() => {
    if (selectedFiles.length === 0) return [];
    return selectedFiles.map((f) => photoMetadata[f.name]?.year).filter((y) => y != null && !Number.isNaN(y));
  }, [selectedFiles, photoMetadata]);

  const uniqueYears = useMemo(() => Array.from(new Set(detectedYears)).sort((a, b) => b - a), [detectedYears]);

  const hasMultipleYears = uniqueYears.length > 1;

  const mostCommonYear = useMemo(() => {
    if (detectedYears.length === 0) return null;
    const counts = detectedYears.reduce((acc, y) => {
      acc[y] = (acc[y] || 0) + 1;
      return acc;
    }, {});
    return parseInt(Object.entries(counts).sort(([, a], [, b]) => b - a)[0][0], 10);
  }, [detectedYears]);

  const groupedFilesByYear = useMemo(() => {
    if (selectedFiles.length === 0) return {};
    const groups = {};
    for (const f of selectedFiles) {
      const y = photoMetadata[f.name]?.year ?? CURRENT_YEAR;
      groups[y] = groups[y] || [];
      groups[y].push(f);
    }
    return groups;
  }, [selectedFiles, photoMetadata]);

  const effectiveManualYear = useMemo(() => {
    const y = asInt(manualYear);
    if (!y) return null;
    if (y < MIN_YEAR || y > CURRENT_YEAR) return null;
    return y;
  }, [manualYear]);

  const uploadSummaryText = useMemo(() => {
    if (selectedFiles.length === 0) return 'No photos selected yet';
    if (yearStrategy === 'manual') {
      return effectiveManualYear ? `Year ${effectiveManualYear} for all photos` : 'Pick a valid year to continue';
    }
    if (hasMultipleYears) return `Grouped by year: ${uniqueYears.join(', ')}`;
    if (detectedYears.length > 0) return `Year ${detectedYears[0]} (auto-detected)`;
    return `Year ${CURRENT_YEAR} (no EXIF found)`;
  }, [selectedFiles.length, yearStrategy, effectiveManualYear, hasMultipleYears, uniqueYears, detectedYears]);

  const resetState = () => {
    setSelectedFiles([]);
    setPhotoMetadata({});
    setFileProgress({});
    setUploadResults([]);
    setYearStrategy('auto');
    setManualYear('');
  };

  // ----- handlers -----
  const handleFiles = async (incoming) => {
    if (incoming.length === 0) return;

    const valid = incoming.filter((f) => f.type?.startsWith('image/'));
    if (valid.length !== incoming.length) {
      showToast('Some files were ignored', 'Only image files are allowed.', 'warning');
    }
    if (valid.length === 0) return;

    // Limit number of files to prevent memory issues on low memory VPS
    if (valid.length > MAX_FILES) {
      showToast('Too many files', `Please select no more than ${MAX_FILES} photos at once for better performance.`, 'warning');
      return;
    }

    setIsLoading(true);
    try {
      const meta = await readAllExif(valid);
      setSelectedFiles(valid);
      setPhotoMetadata(meta);
      setYearStrategy('auto');
      setManualYear('');
      setFileProgress({});
      setUploadResults([]);
      showToast('Photos analyzed', `${valid.length} photo(s) ready to upload.`, 'success');
    } catch {
      showToast('Analysis error', 'Could not read photo metadata.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileSelect = (event) => {
    handleFiles(Array.from(event.target.files || []));
    // Allow re-selecting the same files after a reset.
    event.target.value = '';
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    if (isUploading) return;
    handleFiles(Array.from(event.dataTransfer?.files || []));
  };

  const uploadPhotosWithYear = async (files, year) => {
    if (!countryId) {
      throw new Error('Please select a country before uploading.');
    }

    const token = localStorage.getItem('token');
    if (!token || token.trim() === '' || token === 'null' || token === 'undefined') {
      throw new Error('You must be logged in to upload photos.');
    }

    const initialProgress = {};
    files.forEach((file) => {
      initialProgress[file.name] = 0;
    });
    setFileProgress((prev) => ({ ...prev, ...initialProgress }));

    const formData = new FormData();
    files.forEach((file) => formData.append('images', file));
    formData.append('year', year);
    formData.append('countryId', countryId);

    const uploadUrl = buildApiUrl('/api/images/upload');

    // Simulated progress (fetch doesn't expose upload progress)
    const progressInterval = setInterval(() => {
      setFileProgress((prev) => {
        const newProgress = { ...prev };
        files.forEach((file) => {
          if (newProgress[file.name] < 90) {
            newProgress[file.name] = Math.min(newProgress[file.name] + Math.random() * 10, 90);
          }
        });
        return newProgress;
      });
    }, 300);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 120000); // 2 minutes timeout for low memory VPS

      const response = await fetch(uploadUrl, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: formData,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      clearInterval(progressInterval);

      if (!response.ok) {
        const errorText = await response.text();
        if (response.status === 403) {
          throw new Error('Access denied. Please log in and try again.');
        }
        throw new Error(`Upload failed: ${response.status} - ${errorText}`);
      }

      const result = await response.json();
      const uploadedUrls = result.imageUrls || [];

      const successful = uploadedUrls.length;
      const failed = files.length - successful;

      setFileProgress((prev) => {
        const newProgress = { ...prev };
        files.forEach((file, index) => {
          newProgress[file.name] = index < successful ? 100 : 0;
        });
        return newProgress;
      });

      const results = files.map((file, index) => ({
        fileName: file.name,
        status: index < successful ? 'success' : 'error',
        message: index < successful ? 'Upload successful' : 'Upload failed - file not processed',
        imageUrl: index < successful ? uploadedUrls[index] : null,
      }));

      return { successful, failed, results };
    } catch (error) {
      clearInterval(progressInterval);

      setFileProgress((prev) => {
        const newProgress = { ...prev };
        files.forEach((file) => {
          newProgress[file.name] = 0;
        });
        return newProgress;
      });

      let errorMessage = 'Upload failed';
      if (error.name === 'AbortError') {
        errorMessage = 'Upload timeout - please try with fewer photos or smaller file sizes';
      } else if (error.message) {
        errorMessage = error.message;
      }

      const results = files.map((file) => ({
        fileName: file.name,
        status: 'error',
        message: errorMessage,
        imageUrl: null,
      }));

      return { successful: 0, failed: files.length, results };
    }
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0) return;
    if (!countryId) {
      showToast('Country required', 'Please select a country before uploading.', 'warning');
      return;
    }

    setIsLoading(true);
    setIsUploading(true);

    let totalUploaded = 0;
    let totalFailed = 0;
    const results = [];

    try {
      if (yearStrategy === 'manual') {
        if (!effectiveManualYear) {
          throw new Error('Provide a valid year (1900—current).');
        }
        const result = await uploadPhotosWithYear(selectedFiles, effectiveManualYear);
        totalUploaded = result.successful;
        totalFailed = result.failed;
        results.push(...result.results);
      } else {
        const entries = Object.entries(groupedFilesByYear);
        const settled = await Promise.allSettled(entries.map(([y, files]) => uploadPhotosWithYear(files, parseInt(y, 10))));

        settled.forEach((result, index) => {
          if (result.status === 'fulfilled') {
            totalUploaded += result.value.successful;
            totalFailed += result.value.failed;
            results.push(...result.value.results);
          } else {
            const yearFiles = entries[index][1];
            totalFailed += yearFiles.length;
            results.push(
              ...yearFiles.map((file) => ({
                fileName: file.name,
                status: 'error',
                message: result.reason?.message || 'Upload failed',
              }))
            );
          }
        });
      }

      setUploadResults(results);

      if (totalUploaded > 0) {
        await refreshCountriesWithPhotos();
        onUploadSuccess?.();
      }

      if (totalFailed === 0) {
        showToast('Upload complete', `${totalUploaded} photo(s) uploaded successfully.`, 'success');
        resetState();
        onClose();
      } else if (totalUploaded > 0) {
        showToast('Upload completed with errors', `${totalUploaded} photo(s) uploaded successfully, ${totalFailed} failed.`, 'warning');
      } else {
        showToast('Upload failed', 'No photos were uploaded successfully.', 'error');
      }
    } catch (error) {
      showToast('Upload error', error?.message || 'Try again.', 'error');
    } finally {
      setIsLoading(false);
      setIsUploading(false);
    }
  };

  const handleClose = () => {
    setYearStrategy('auto');
    setManualYear('');
    setFileProgress({});
    setUploadResults([]);
    setIsUploading(false);
    onClose();
  };

  const quickPickYears = Array.from(new Set([...(uniqueYears || []), ...RECENT_YEARS])).slice(0, 16);
  const hasFiles = selectedFiles.length > 0;

  const uploadLabel = (() => {
    if (isUploading) return `Uploading ${selectedFiles.length}…`;
    if (!hasFiles) return 'Upload photos';
    if (yearStrategy === 'manual' && !effectiveManualYear) return 'Pick a year';
    return `Upload ${selectedFiles.length} photo${selectedFiles.length > 1 ? 's' : ''}`;
  })();

  const code = countryId?.toUpperCase();
  const country = code && (countries.getName(code, 'en') || code);

  const footer = (
    <Flex w="full" align="center" wrap="wrap" gap={3} justify="flex-end">
      {hasFiles && (
        <Text fontSize="xs" color={color.textSoft} flex={{ base: '1 0 100%', md: '1 1 170px' }}
          textAlign={{ base: 'center', md: 'left' }}>
          {uploadSummaryText}
        </Text>
      )}
      <HStack spacing={2} w={{ base: 'full', sm: 'auto' }}>
        <ModalButton variant="ghost" onClick={handleClose} isDisabled={isUploading} px={3}>
          Cancel
        </ModalButton>
        <ModalButton
          variant="primary"
          onClick={handleUpload}
          isLoading={isUploading}
          loadingText={uploadLabel}
          leftIcon={<HiCloudArrowUp />}
          flex={{ base: 1, sm: 'none' }}
          px={{ base: 3, sm: 5 }}
          isDisabled={!hasFiles || !countryId || (yearStrategy === 'manual' && !effectiveManualYear)}
        >
          {uploadLabel}
        </ModalButton>
      </HStack>
    </Flex>
  );

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={handleClose}
      eyebrow={country || 'Add to your map'}
      title="Upload photos"
      headerMark={code && <Box flexShrink={0} w="64px" h="40px"><EnhancedFlag countryCode={code} balanced /></Box>}
      size={{ base: 'full', sm: 'xl', md: '2xl' }}
      bodyProps={{ px: { base: 4, sm: 6 }, pt: hasFiles ? 0 : 5 }}
      closeOnOverlayClick={!isUploading}
      footer={footer}
    >
      <VStack spacing={5} align="stretch">
        <Box>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleFileSelect}
            style={{ display: 'none' }}
            id="photo-upload"
          />
          <Flex
            as="label"
            htmlFor="photo-upload"
            direction={hasFiles ? 'row' : 'column'}
            align="center"
            justify={hasFiles ? 'space-between' : 'center'}
            gap={2}
            minH={hasFiles ? '60px' : { base: '168px', md: '200px' }}
            px={hasFiles ? 0 : 4}
            py={hasFiles ? 2 : 5}
            borderRadius={hasFiles ? 0 : '10px'}
            border={hasFiles ? 'none' : '1px dashed'}
            borderColor={isDragging ? color.primary : color.hairlineMid}
            bg={isDragging ? color.primarySoftBg : hasFiles ? 'transparent' : color.surfaceSubtle}
            cursor={isLoading || isUploading ? 'progress' : 'pointer'}
            textAlign={hasFiles ? 'left' : 'center'}
            transition="background .2s ease, border-color .2s ease"
            _hover={{ borderColor: color.primary, bg: hasFiles ? color.surfaceHover : color.primarySoftBg }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            _focusVisible={{ outline: 'none', boxShadow: `0 0 0 3px ${color.focusRing}` }}
          >
            {isLoading && !isUploading ? (
              <HStack color={color.textSoft} fontSize="sm" role="status">
                <Spinner size="sm" color={color.primary} /><Text>Reading photo details…</Text>
              </HStack>
            ) : hasFiles ? (
              <>
                <Text fontSize="sm" color={color.text}>
                  {selectedFiles.length} {selectedFiles.length === 1 ? 'photo' : 'photos'}
                  <Text as="span" color={color.textSoft}> · {formatFileSize(totalFileSize)}</Text>
                </Text>
                <Text color={color.primary} fontSize="sm" fontWeight={500}>Choose again</Text>
              </>
            ) : (
              <>
                <Icon as={HiPhoto} boxSize={8} color={color.primary} aria-hidden="true" mb={1} />
                <Text fontFamily={font.display} color={color.text} fontSize="1.8rem" lineHeight="1.1">
                  {isDragging ? 'Drop photos here' : 'Choose photos'}
                </Text>
                <Text color={color.textSoft} fontSize="sm">
                  <Text as="span" display={{ base: 'none', sm: 'inline' }}>Drag and drop or </Text>
                  <Text as="span" color={color.primary} textDecoration="underline" textUnderlineOffset="3px">
                    <Text as="span" display={{ base: 'inline', sm: 'none' }}>Browse your library</Text>
                    <Text as="span" display={{ base: 'none', sm: 'inline' }}>browse files</Text>
                  </Text>
                </Text>
                <Text fontSize="xs" color={color.textSoft}>Up to {MAX_FILES} photos at once</Text>
              </>
            )}
          </Flex>

          {hasFiles && (
            <SimpleGrid columns={{ base: 3, sm: 4, md: 5 }} spacing={3} maxH="min(34dvh, 300px)" overflowY="auto">
              {selectedFiles.map((file, idx) => {
                const meta = photoMetadata[file.name];
                const progress = fileProgress[file.name];
                return (
                  <Box key={file.name + '-' + idx} minW={0}>
                    <Box position="relative" bg={color.surfaceSubtle} borderRadius="6px" overflow="hidden">
                      <Image src={previews[idx]} alt={file.name} w="full" aspectRatio={1} objectFit="cover" />
                      {(meta?.year || meta?.hasGPS) && (
                        <HStack position="absolute" bottom={1} left={1} spacing={1} bg="rgba(8,10,15,.78)"
                          px={1.5} py={0.5} borderRadius="4px" color={color.text} fontSize="11px" fontFamily={font.mono}>
                          {meta.year && <Text>{meta.year}</Text>}
                          {meta.hasGPS && <Icon as={HiMapPin} aria-label="GPS" boxSize={3} />}
                        </HStack>
                      )}
                    </Box>
                    <Text mt={1} fontSize="xs" color={color.textSoft} noOfLines={1} title={file.name}>{file.name}</Text>
                    {isUploading && progress !== undefined && <ToneProgress value={progress} h="3px" mt={1} />}
                  </Box>
                );
              })}
            </SimpleGrid>
          )}
        </Box>

        {uploadResults.length > 0 && (
          <Box maxH="200px" overflowY="auto">
            <Text as="h3" fontFamily={font.display} fontSize="xl" mb={2}>Upload results</Text>
            {uploadResults.map((result, index) => {
              const ok = result.status === 'success';
              return (
                <HStack key={result.fileName + '-' + index} justify="space-between" py={2}
                  borderTop="1px solid" borderColor={color.hairline}>
                  <Text fontSize="sm" color={color.text} noOfLines={1}>{result.fileName}</Text>
                  <HStack color={ok ? tones.success.fg : tones.danger.fg} flexShrink={0} spacing={1} fontSize="sm">
                    <Icon as={ok ? HiCheckCircle : HiXCircle} />
                    <Text>{ok ? 'Uploaded' : 'Failed'}</Text>
                  </HStack>
                </HStack>
              );
            })}
          </Box>
        )}

        {hasFiles ? (
          <Box borderTop="1px solid" borderColor={color.hairlineMid}>
            <Flex align="center" justify="space-between" wrap="wrap" gap={2} borderBottom="1px solid" borderColor={color.hairline}>
              <Text as="h3" fontFamily={font.display} fontSize="xl" color={color.text}>Year</Text>
              <HStack spacing={4} role="group" aria-label="Photo year">
                {['auto', 'manual'].map(strategy => {
                  const active = yearStrategy === strategy;
                  return (
                    <Box key={strategy} as="button" type="button" aria-pressed={active} onClick={() => setYearStrategy(strategy)}
                      minH="48px" fontSize="sm" fontWeight={500} borderBottom="2px solid"
                      borderColor={active ? color.primary : 'transparent'} color={active ? color.primary : color.textSoft}
                      _hover={{ color: color.text }}>
                      {strategy === 'auto' ? 'Auto-detect' : 'Set year'}
                    </Box>
                  );
                })}
              </HStack>
            </Flex>

            {yearStrategy === 'auto' && (
              <Box>
                <HStack as="button" type="button" w="full" justify="space-between" py={3} onClick={onAutoDetailsToggle}
                  aria-expanded={isAutoDetailsOpen} color={color.text}>
                  <Text fontSize="sm" fontWeight={500}>
                    {hasMultipleYears ? uniqueYears.length + ' years found' : 'Year ' + (detectedYears[0] ?? CURRENT_YEAR)}
                  </Text>
                  <Icon as={HiChevronDown} transform={isAutoDetailsOpen ? 'rotate(180deg)' : 'none'} color={color.primary} />
                </HStack>
                <Collapse in={isAutoDetailsOpen} animateOpacity>
                  <Box fontSize="sm" pb={3} color={color.textSoft}>
                    <Text mb={2}>Most common year · {mostCommonYear ?? 'N/A'}</Text>
                    {hasMultipleYears && Object.entries(groupedFilesByYear)
                      .sort((a, b) => b[0] - a[0])
                      .map(([y, files]) => (
                        <Flex key={y} justify="space-between" py={2} borderTop="1px solid" borderColor={color.hairline}>
                          <Text color={color.text}>{y}</Text>
                          <Text>{files.length} {files.length === 1 ? 'photo' : 'photos'}</Text>
                        </Flex>
                      ))}
                  </Box>
                </Collapse>
                <Text fontSize="sm" color={color.textSoft}>
                  Photos are grouped by year using the date taken or the file date.
                </Text>
              </Box>
            )}

            {yearStrategy === 'manual' && (
              <VStack align="stretch" spacing={3} pt={4}>
                <Text fontSize="sm" color={color.textSoft}>Choose or type one year for all selected photos.</Text>
                <SimpleGrid columns={{ base: 4, md: 8 }} gap={1}>
                  {quickPickYears.map(y => (
                    <Box as="button" type="button" key={y} aria-pressed={effectiveManualYear === y}
                      onClick={() => setManualYear(String(y))} minH="40px" fontSize="sm" borderRadius="6px"
                      fontVariantNumeric="tabular-nums" color={effectiveManualYear === y ? color.primary : color.text}
                      bg={effectiveManualYear === y ? color.primarySoftBg : 'transparent'}
                      _hover={{ bg: color.surfaceHover }}>
                      {y}
                    </Box>
                  ))}
                </SimpleGrid>
                <Flex gap={3} wrap="wrap" align="center">
                  <NumberInput maxW="140px" min={MIN_YEAR} max={CURRENT_YEAR} value={manualYear}
                    onChange={(_, num) => setManualYear(Number.isNaN(num) ? '' : String(num))}
                    clampValueOnBlur keepWithinRange>
                    <NumberInputField aria-label="Year for all photos" placeholder={'e.g. ' + CURRENT_YEAR} fontFamily={font.mono} />
                    <NumberInputStepper>
                      <NumberIncrementStepper />
                      <NumberDecrementStepper />
                    </NumberInputStepper>
                  </NumberInput>
                  <Text fontSize="sm" color={effectiveManualYear ? color.textSoft : color.primary}>
                    {MIN_YEAR}–{CURRENT_YEAR}
                  </Text>
                </Flex>
              </VStack>
            )}
          </Box>
        ) : (
          <Text fontSize="sm" color={color.textSoft} lineHeight="1.6">
            Photos are grouped by date. You can also set one year for the whole selection.
          </Text>
        )}

        {hasFiles && !countryId && (
          <ModalNotice tone="warning" title="Country not selected">
            Select a country to associate the photos before uploading.
          </ModalNotice>
        )}

      </VStack>
    </BaseModal>
  );
};

EnhancedImageUploaderModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onUploadSuccess: PropTypes.func,
  countryId: PropTypes.string,
};

export default EnhancedImageUploaderModal;
