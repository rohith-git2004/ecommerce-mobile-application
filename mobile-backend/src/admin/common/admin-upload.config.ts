import { BadRequestException } from '@nestjs/common';
import { existsSync, mkdirSync } from 'fs';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { APP_ROOT } from '../../config/load-env';

export const PRODUCT_UPLOAD_ROOT = join(APP_ROOT, 'uploads', 'products');
if (!existsSync(PRODUCT_UPLOAD_ROOT)) mkdirSync(PRODUCT_UPLOAD_ROOT, { recursive: true });

const ALLOWED_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']);

export const productUploadOptions = {
  storage: diskStorage({
    destination: (_req, _file, cb) => cb(null, PRODUCT_UPLOAD_ROOT),
    filename: (_req, file, cb) => {
      const ext = extname(file.originalname || '').toLowerCase() || '.jpg';
      const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.jpg';
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 8 },
  fileFilter: (_req: any, file: any, cb: any) => {
    if (!ALLOWED_MIME.has(String(file.mimetype || '').toLowerCase())) {
      return cb(new BadRequestException('Only JPG, PNG, WEBP, and GIF image files are allowed.'), false);
    }
    cb(null, true);
  },
};
