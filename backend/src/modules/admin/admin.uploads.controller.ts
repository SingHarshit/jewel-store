import { prisma } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

function detectMimeFromBuffer(buf: Buffer): string | null {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'image/png';
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buf.length >= 6 && buf.toString('ascii', 0, 6).startsWith('GIF8')) {
    return 'image/gif';
  }
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export const adminUploadsController = {
  upload: asyncHandler(async (req, res) => {
    const { dataUrl, filename } = req.body ?? {};
    if (typeof dataUrl !== 'string' || !dataUrl.trim()) {
      throw new ApiError(400, 'Image dataUrl is required.');
    }

    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(
      dataUrl.trim()
    );
    if (!match) {
      throw new ApiError(400, 'Invalid image format. Please upload a PNG, JPG, WebP, or GIF file.');
    }

    const declaredMime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(declaredMime)) {
      throw new ApiError(400, 'Unsupported image type. Allowed: PNG, JPG, WebP, GIF.');
    }

    const base64Body = match[2].replace(/\s+/g, '');
    const buffer = Buffer.from(base64Body, 'base64');
    if (buffer.length === 0) {
      throw new ApiError(400, 'Uploaded image file is empty.');
    }
    if (buffer.length > MAX_FILE_BYTES) {
      throw new ApiError(400, 'Image is too large. Maximum size is 5 MB.');
    }

    const detectedMime = detectMimeFromBuffer(buffer);
    if (!detectedMime || !ALLOWED_MIME_TYPES.has(detectedMime)) {
      throw new ApiError(400, 'File content does not match a valid PNG, JPG, WebP, or GIF image.');
    }

    const safeName =
      typeof filename === 'string' && filename.trim()
        ? filename.trim().replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120)
        : `upload-${Date.now()}`;

    const record = await prisma.uploadedImage.create({
      data: {
        filename: safeName,
        mimeType: detectedMime,
        data: buffer,
        sizeBytes: buffer.length,
      },
      select: {
        id: true,
        filename: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
      },
    });

    res.status(201).json({
      id: record.id,
      filename: record.filename,
      mimeType: record.mimeType,
      sizeBytes: record.sizeBytes,
      url: `/api/v1/uploads/${record.id}`,
      createdAt: record.createdAt.toISOString(),
    });
  }),

  getById: asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? '').trim();
    if (!id) {
      throw new ApiError(404, 'Image not found.');
    }

    const image = await prisma.uploadedImage.findUnique({ where: { id } });
    if (!image) {
      throw new ApiError(404, 'Image not found.');
    }

    res.setHeader('Content-Type', image.mimeType);
    res.setHeader('Content-Length', String(image.sizeBytes));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.status(200).send(Buffer.from(image.data));
  }),
};
