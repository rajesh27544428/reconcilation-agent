import multer from 'multer';
import path from 'node:path';

const ALLOWED_EXTENSIONS = new Set(['.csv', '.json']);
const ALLOWED_MIMES = new Set([
  'text/csv',
  'application/csv',
  'application/vnd.ms-excel',
  'text/plain',
  'application/json',
]);

const storage = multer.memoryStorage();

export const reportUpload = multer({
  storage,
  limits: {
    fileSize: 2 * 1024 * 1024, // 2 MB max
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = String(file.mimetype || '').toLowerCase();
    if (ALLOWED_EXTENSIONS.has(ext) && (ALLOWED_MIMES.has(mime) || mime === 'application/octet-stream')) {
      return cb(null, true);
    }
    const err = new Error('Only .csv and .json report files up to 2 MB are allowed.');
    err.statusCode = 400;
    return cb(err);
  },
});
