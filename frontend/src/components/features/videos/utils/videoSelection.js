export const photoKey = photo => String(photo.id ?? photo.url);

export function initialSelection(images, selectedIds = []) {
  const keys = new Set(selectedIds.map(String));
  return images.some(photo => keys.has(photoKey(photo))) ? keys : 'highlights';
}

export function videoPhotos(images, selection) {
  if (selection instanceof Set) return images.filter(photo => selection.has(photoKey(photo)));
  return images;
}
