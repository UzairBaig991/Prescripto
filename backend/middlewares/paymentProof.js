import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { proofsDirectory } from '../utils/paymentService.js';

const EXTENSIONS = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

/**
 * Payment screenshots show account details, so they are kept outside /uploads
 * (which is public) and only served to finance staff through an API route.
 */
const uploadProof = multer({
  storage: multer.diskStorage({
    destination: (req, file, callback) => {
      fs.mkdirSync(proofsDirectory, { recursive: true });
      callback(null, proofsDirectory);
    },
    filename: (req, file, callback) =>
      callback(null, `proof-${crypto.randomBytes(16).toString('hex')}${EXTENSIONS[file.mimetype]}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) =>
    EXTENSIONS[file.mimetype]
      ? callback(null, true)
      : callback(new Error('Only images (JPEG, PNG, WEBP) are allowed!'), false),
});

export default uploadProof;
