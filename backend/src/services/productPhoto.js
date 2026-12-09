import sharp from 'sharp';

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_STORED_BYTES = 1024 * 1024;
const MAX_BASE64_LENGTH = Math.ceil(MAX_FILE_BYTES / 3) * 4;
const FORMATS = new Set(['jpeg', 'png', 'webp']);

export async function normalizeProductPhoto(encoded) {
  if (encoded === undefined) return undefined;
  if (typeof encoded !== 'string' || !encoded.length || encoded.length > MAX_BASE64_LENGTH) return null;

  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length > MAX_FILE_BYTES || bytes.toString('base64') !== encoded) return null;

  const jpeg = bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const webp = bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (!jpeg && !png && !webp) return null;

  try {
    const image = sharp(bytes, { limitInputPixels: 24_000_000, failOn: 'warning' });
    const { format, pages = 1 } = await image.metadata();
    if (!FORMATS.has(format) || pages !== 1) return null;

    const encode = (size, quality) => image.clone().autoOrient()
      .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality })
      .toBuffer();
    const preferred = await encode(1200, 82);
    if (preferred.length <= MAX_STORED_BYTES) return preferred;
    const compact = await encode(800, 70);
    return compact.length <= MAX_STORED_BYTES ? compact : null;
  } catch {
    return null;
  }
}
