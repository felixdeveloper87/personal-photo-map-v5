/**
 * API Configuration Utility
 * Centralizes the logic for API URL handling
 */

/**
 * Gets the base API URL
 * In development (Docker): uses proxy via relative URLs
 * In production: uses environment variable or defaults
 */
export const getApiBaseUrl = () => {
  // If VITE_BACKEND_URL is defined (production), use it
  if (import.meta.env.VITE_BACKEND_URL) {
    return import.meta.env.VITE_BACKEND_URL;
  }
  
  // In development (Docker with Vite proxy), use empty string for relative URLs test
  return '';
};

/**
 * Builds a complete API URL
 * @param {string} endpoint - The API endpoint (e.g., '/api/auth/login')
 * @returns {string} Complete URL
 */
export const buildApiUrl = (endpoint) => {
  const baseUrl = getApiBaseUrl();
  
  // If we have a base URL (production), combine it with endpoint
  if (baseUrl) {
    const cleanEndpoint = endpoint.replace(/^\//, '');
    return `${baseUrl}/${cleanEndpoint}`;
  }
  
  // In development without base URL, use relative path for proxy
  return endpoint;
};

/**
 * Builds image URL for display
 * @param {string} filePath - The file path from the API
 * @returns {string} Complete image URL
 */
export const buildImageUrl = (filePath) => {
  // If filePath is empty or null, return empty strings
  if (!filePath) {
    return '';
  }
  
  
  // If it's already a full URL (S3 or local storage), return as is
  if (filePath.includes('http')) {
    return filePath;
  }
  
  // If filePath already starts with /api, it's already a complete path
  if (filePath.startsWith('/api/')) {
    const baseUrl = getApiBaseUrl();
    const result = baseUrl ? `${baseUrl}${filePath}` : filePath;
    return result;
  }
  
  // If filePath is just a filename, prepend the uploads path
  if (!filePath.startsWith('/')) {
    const baseUrl = getApiBaseUrl();
    const uploadsPath = '/api/images/uploads/';
    const result = baseUrl ? `${baseUrl}${uploadsPath}${filePath}` : `${uploadsPath}${filePath}`;
    return result;
  }
  
  // Otherwise, build with API base URL
  const baseUrl = getApiBaseUrl();
  const result = baseUrl ? `${baseUrl}${filePath}` : filePath;
  return result;
};

const UPLOADS_PATH = '/api/images/uploads/';

/**
 * URL of a smaller copy of an uploaded image, made by the backend on first request.
 * Other URLs (external, bundled assets) are returned unchanged.
 * @param {string} imageUrl - URL from buildImageUrl
 * @param {'thumb'|'medium'} size - thumb is 400px, medium 800px on the longest edge
 */
export const buildSizedImageUrl = (imageUrl, size = 'thumb') => {
  if (!imageUrl || !imageUrl.includes(UPLOADS_PATH) || imageUrl.includes('/size/')) {
    return imageUrl;
  }
  return `${imageUrl}/size/${size}`;
};

/**
 * srcSet for a grid tile, so the browser picks thumb or medium by tile width and screen density.
 * Undefined for images that are not uploads.
 */
export const buildImageSrcSet = (imageUrl) => {
  if (!imageUrl || !imageUrl.includes(UPLOADS_PATH)) return undefined;
  return `${buildSizedImageUrl(imageUrl, 'thumb')} 400w, ${buildSizedImageUrl(imageUrl, 'medium')} 800w`;
};

/**
 * Test image URL accessibility
 * @param {string} imageUrl - The image URL to test
 * @returns {Promise<boolean>} Whether the image is accessible
 */
export const testImageAccess = async (imageUrl) => {
  try {
    const response = await fetch(imageUrl, { method: 'HEAD' });
    const isAccessible = response.ok;
    return isAccessible;
  } catch (error) {
    console.error('❌ Image accessibility test failed:', imageUrl, error);
    return false;
  }
};