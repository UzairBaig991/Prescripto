import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";

const uploadsDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../uploads");

// Define storage for uploaded files
const storage = multer.diskStorage({
    destination: function (req, file, callback) {
        // Create uploads directory if it doesn't exist
        if (!fs.existsSync(uploadsDirectory)) {
            fs.mkdirSync(uploadsDirectory, { recursive: true });
        }
        callback(null, uploadsDirectory);
    },
    filename: function (req, file, callback) {
        // Never reuse the client-supplied name: it can contain path tricks,
        // HTML, or unicode that breaks URLs. Keep only a known-safe extension.
        const ext = ALLOWED_EXTENSIONS[path.extname(file.originalname).toLowerCase()] || ".jpg";
        callback(null, `img-${Date.now()}-${crypto.randomBytes(8).toString("hex")}${ext}`);
    }
});

const ALLOWED_EXTENSIONS = { ".jpg": ".jpg", ".jpeg": ".jpg", ".png": ".png", ".webp": ".webp" };
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

// File filter to allow only images
const fileFilter = (req, file, callback) => {
    const extName = Boolean(ALLOWED_EXTENSIONS[path.extname(file.originalname).toLowerCase()]);
    const mimeType = ALLOWED_MIME_TYPES.has(String(file.mimetype).toLowerCase());

    if (extName && mimeType) {
        callback(null, true);
    } else {
        callback(new Error("Only images (JPEG, PNG, WEBP) are allowed!"), false);
    }
};

// Set Multer upload limits and apply filters
const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // Limit file size to 5MB
    fileFilter
});

export default upload;