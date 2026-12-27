import { NextResponse } from 'next/server';
import { currentUser } from '@clerk/nextjs/server';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { uploadRatelimit, checkRateLimit } from '@/app/lib/ratelimit';

const ALLOWED_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/mp4',
  'audio/webm',
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'application/pdf',
];

const MAX_CLIENT_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB direct to Vercel Blob

export async function POST(request: Request): Promise<NextResponse> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json(
      { error: 'Direct cloud upload is not configured.' },
      { status: 503 }
    );
  }

  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: 'Invalid upload request.' }, { status: 400 });
  }

  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async () => {
        const user = await currentUser();
        const email = (
          user?.primaryEmailAddress?.emailAddress ||
          user?.emailAddresses?.[0]?.emailAddress
        )?.toLowerCase();

        if (!user || !email) {
          throw new Error('Unauthorized');
        }

        const allowed = await checkRateLimit(uploadRatelimit, email);
        if (!allowed) {
          throw new Error('Upload rate limit exceeded. Try again shortly.');
        }

        return {
          allowedContentTypes: ALLOWED_CONTENT_TYPES,
          maximumSizeInBytes: MAX_CLIENT_UPLOAD_BYTES,
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {
        // Post creation/metadata attachment is handled by the caller after upload resolves.
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Upload authorization failed';
    const status = message === 'Unauthorized' ? 401 : message.includes('rate limit') ? 429 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
