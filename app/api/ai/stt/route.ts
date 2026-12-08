import { NextResponse } from 'next/server';
import { aiRatelimit, checkRateLimitStrict } from '@/app/lib/ratelimit';

export const runtime = 'nodejs';

// Whisper bills per byte uploaded, and this route used to accept any size from
// any visitor. 5 MB is ~8 minutes of webm speech, which is far past what the
// voice stage ever records before it sends.
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const ALLOWED_AUDIO_TYPES = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-m4a', 'audio/aac'];

export async function POST(req: Request) {
  try {
    const identifier =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (!(await checkRateLimitStrict(aiRatelimit, identifier))) {
      return NextResponse.json(
        { error: 'Voice is busy right now. Please wait a moment and try again.' },
        { status: 429 }
      );
    }

    const formData = await req.formData().catch(() => null);
    const file = formData?.get('file');

    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: 'No audio provided' }, { status: 400 });
    }
    if (file.size === 0 || file.size > MAX_AUDIO_BYTES) {
      return NextResponse.json({ error: 'Recording is too large. Please try again.' }, { status: 413 });
    }
    if (file.type && !ALLOWED_AUDIO_TYPES.includes(file.type)) {
      return NextResponse.json({ error: 'Unsupported audio format' }, { status: 415 });
    }

    const groqKey = process.env.GROQ_API_KEY;
    if (!groqKey) {
      return NextResponse.json({ error: 'Speech-to-text is not configured' }, { status: 503 });
    }

    const groqFormData = new FormData();
    groqFormData.append('file', file, 'speech.webm');
    groqFormData.append('model', 'whisper-large-v3');
    groqFormData.append('temperature', '0.0');

    const groqRes = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${groqKey}`,
      },
      body: groqFormData as any,
      signal: AbortSignal.timeout(15_000),
    });

    if (!groqRes.ok) {
      const errText = await groqRes.text();
      console.error('[Groq STT Error]:', errText);
      return NextResponse.json({ error: 'Failed to transcribe' }, { status: 502 });
    }

    const data = await groqRes.json();
    return NextResponse.json({ transcript: data.text || '' });
  } catch (err) {
    // Upstream messages can carry request details; keep them in the server log.
    console.error('[STT Route Error]:', err);
    return NextResponse.json({ error: 'Could not transcribe that. Please try again.' }, { status: 500 });
  }
}
