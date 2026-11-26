const getAssetUrl = (image, backendUrl) => {
  if (!image) return '';
  if (/^(https?:|data:|blob:)/i.test(image)) return image;

  const normalizedPath = image.replace(/\\/g, '/');
  const uploadedFile = normalizedPath.match(/(?:^|\/)uploads\/([^/]+)$/i);
  if (uploadedFile) {
    return `${backendUrl.replace(/\/+$/, '')}/uploads/${encodeURIComponent(uploadedFile[1])}`;
  }
  return `${backendUrl.replace(/\/+$/, '')}/${normalizedPath.replace(/^\/+/, '')}`;
};

export default getAssetUrl;
