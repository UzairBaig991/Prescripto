import fs from 'fs/promises';

const startsWith = (bytes, signature, offset = 0) => signature.every((byte, index) => bytes[offset + index] === byte);

/** What a file really is, judged by its first bytes rather than the name the browser sent. */
export const detectFileType = (bytes) => {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf';
  return null;
};

/** Runs after multer: deletes and refuses anything that isn't the type it claims to be. */
const verifyFile = async (req, res, next) => {
  if (!req.file) return next();
  try {
    const handle = await fs.open(req.file.path, 'r');
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(12), 0, 12, 0).finally(() => handle.close());
    const type = detectFileType(buffer.subarray(0, bytesRead));
    if (type && type === req.file.mimetype.replace('image/jpg', 'image/jpeg')) return next();
    await fs.unlink(req.file.path).catch(() => {});
    return res.status(400).json({ success: false, message: 'This file is damaged or is not the type it claims to be' });
  } catch (error) {
    await fs.unlink(req.file.path).catch(() => {});
    return next(error);
  }
};

export default verifyFile;
