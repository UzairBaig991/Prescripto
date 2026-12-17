import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const EXTENSIONS = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'application/pdf': '.pdf' };

/** Kept outside /uploads, which is public. Files are only served through checked API routes. */
export const recordsDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../private/medical-records');

const uploadRecord = multer({
  storage: multer.diskStorage({
    destination: (req, file, callback) => {
      fs.mkdirSync(recordsDirectory, { recursive: true });
      callback(null, recordsDirectory);
    },
    filename: (req, file, callback) =>
      callback(null, `record-${crypto.randomBytes(16).toString('hex')}${EXTENSIONS[file.mimetype]}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) =>
    EXTENSIONS[file.mimetype]
      ? callback(null, true)
      : callback(Object.assign(new Error('Please choose a PDF, JPEG, PNG or WEBP file'), { status: 400 }), false),
});

export default uploadRecord;
