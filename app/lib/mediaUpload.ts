/**
 * Client-side media compression and upload helper.
 * Small files (<= 4.4 MB) upload through /api/upload.
 * Larger files (up to 50 MB, e.g. video/audio recordings) upload directly to Vercel Blob
 * via /api/upload/client to bypass Vercel's 4.5 MB serverless body limit.
 */
import { upload as blobClientUpload } from '@vercel/blob/client';

const MAX_SERVER_UPLOAD_BYTES = 4.4 * 1024 * 1024; // Margin below Vercel's 4.5 MB payload cap
const MAX_DIRECT_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB direct client upload cap
const COMPRESS_TRIGGER_BYTES = 3.2 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 1920;

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/webm': 'webm',
};

function resolveFilename(originalName: string, mimeType: string): string {
  const cleanMime = (mimeType || '').split(';')[0].trim().toLowerCase();
  const mappedExt = MIME_TO_EXT[cleanMime];
  const dotIdx = originalName.lastIndexOf('.');
  const base = dotIdx > 0 ? originalName.slice(0, dotIdx) : originalName;
  const currentExt = dotIdx > 0 ? originalName.slice(dotIdx + 1).toLowerCase() : '';

  if (mappedExt) {
    // Preserve matching extension variants like jpeg/jpg, otherwise normalize
    if ((mappedExt === 'jpg' && currentExt === 'jpeg') || currentExt === mappedExt) {
      return `${base}.${currentExt}`;
    }
    return `${base}.${mappedExt}`;
  }

  return originalName;
}

async function compressImageToJpeg(blob: Blob): Promise<Blob> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return blob;
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not process image. Please upload a JPG, PNG, or WebP file.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round((img.width || 1) * scale));
    const height = Math.max(1, Math.round((img.height || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return blob;
    }

    ctx.drawImage(img, 0, 0, width, height);

    const qualities = [0.85, 0.72, 0.58];
    for (const quality of qualities) {
      const encoded = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((result) => resolve(result), 'image/jpeg', quality)
      );
      if (encoded && encoded.size <= MAX_SERVER_UPLOAD_BYTES) {
        return encoded;
      }
      if (quality === qualities[qualities.length - 1] && encoded) {
        return encoded;
      }
    }

    return blob;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function prepareMediaFileForUpload(
  fileOrBlob: Blob,
  defaultName = `upload_${Date.now()}`
): Promise<{ body: Blob; filename: string }> {
  const rawName = (fileOrBlob as File).name || defaultName;
  const mime = (fileOrBlob.type || '').split(';')[0].trim().toLowerCase();
  const isImage = mime.startsWith('image/');
  const isGif = mime === 'image/gif' || rawName.toLowerCase().endsWith('.gif');
  const isHeic =
    mime === 'image/heic' ||
    mime === 'image/heif' ||
    rawName.toLowerCase().endsWith('.heic') ||
    rawName.toLowerCase().endsWith('.heif');

  let body = fileOrBlob;
  let filename = resolveFilename(rawName, mime);

  if (isHeic || (isImage && !isGif && fileOrBlob.size > COMPRESS_TRIGGER_BYTES)) {
    body = await compressImageToJpeg(fileOrBlob);
    const base = rawName.replace(/\.[^.]+$/, '') || 'image';
    filename = `${base}.jpg`;
  }

  if (body.size > MAX_DIRECT_UPLOAD_BYTES) {
    throw new Error('File exceeds the 50 MB upload limit. Please trim or compress the file.');
  }

  return { body, filename };
}

export async function uploadMediaFile(
  fileOrBlob: Blob,
  defaultName = `upload_${Date.now()}`
): Promise<{ url: string; pathname?: string; size?: number }> {
  const { body, filename } = await prepareMediaFileForUpload(fileOrBlob, defaultName);

  // Large files (> 4.4 MB) upload directly from the browser to Vercel Blob
  // so recordings aren't blocked by Vercel's 4.5 MB serverless body limit.
  if (body.size > MAX_SERVER_UPLOAD_BYTES) {
    try {
      const cleanName = filename.replace(/[^a-zA-Z0-9.-]/g, '_');
      const result = await blobClientUpload(`uploads/${Date.now()}-${cleanName}`, body, {
        access: 'public',
        handleUploadUrl: '/api/upload/client',
      });
      return {
        url: result.url,
        pathname: result.pathname,
        size: body.size,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Large file upload failed.';
      throw new Error(msg);
    }
  }

  const response = await fetch(`/api/upload?filename=${encodeURIComponent(filename)}`, {
    method: 'POST',
    body,
  });

  if (!response.ok) {
    let errorMessage = `Upload failed (${response.status})`;
    if (response.status === 413) {
      errorMessage = 'File is too large for upload (max 50 MB). Please use a smaller file.';
    } else {
      try {
        const data = await response.json();
        if (data?.error) errorMessage = data.error;
      } catch {
        // Response body may not be JSON (e.g., edge proxy HTML)
      }
    }
    throw new Error(errorMessage);
  }

  const data = await response.json();
  if (!data?.url) {
    throw new Error('Upload completed without returning a media URL.');
  }
  return data;
}
