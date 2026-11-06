/**
 * Shrinks an image in the browser BEFORE it is uploaded to Firebase Storage.
 *
 * Every admin upload used to go up at full size — a phone photo arrives as a
 * 2-3 MB PNG or JPEG at 1500x1000 or larger, and then EVERY customer downloads
 * that same file, repeatedly. Those oversized images were the single largest
 * contributor to the project's Storage egress bill.
 *
 * This resizes to [MAX_DIM] on the longest side and re-encodes as WebP, which
 * takes a typical 2.6 MB product photo down to roughly 150 KB.
 *
 * Safety: returns the ORIGINAL file whenever anything is off — no canvas
 * support, an animated GIF, a re-encode that came out no smaller, or any
 * thrown error. A shrink step must never be able to block an upload.
 */

const MAX_DIM = 1080;
const WEBP_QUALITY = 0.8;

/**
 * Cache-Control for uploaded media. Upload paths are unique per file
 * (timestamp + random suffix), so a file is never replaced in place and a
 * one-year immutable cache is safe. Without this, browsers re-fetch every
 * image on every visit — the objects only had no cache header at all before.
 */
export const UPLOAD_CACHE_CONTROL = 'public, max-age=31536000, immutable';

export async function compressImage(file: File): Promise<File> {
  try {
    if (!file.type.startsWith('image/')) return file;

    // Animated GIFs would lose their animation if re-encoded; leave them alone.
    if (file.type === 'image/gif') return file;

    if (typeof createImageBitmap !== 'function') return file;

    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_DIM / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close?.();
      return file;
    }

    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', WEBP_QUALITY)
    );

    if (!blob) return file;
    // Never replace a file with something bigger than what the admin chose.
    if (blob.size >= file.size) return file;

    const name = file.name.replace(/\.[^./\\]+$/, '') + '.webp';
    return new File([blob], name, { type: 'image/webp' });
  } catch {
    return file;
  }
}
