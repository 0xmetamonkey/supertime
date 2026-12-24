import { NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
import { currentUser } from "@clerk/nextjs/server";
import { trackPlatformEvent } from '@/app/lib/analytics';

export async function POST(req: Request) {
  try {
    const user = await currentUser();
    const email = user?.emailAddresses?.[0]?.emailAddress || 'anonymous@supertime.app';

    const body = await req.json();
    const { details, fileUrl } = body;

    if (!details) {
      return NextResponse.json({ error: 'Details are required' }, { status: 400 });
    }

    const feedbackPayload = {
      id: Date.now().toString(),
      email,
      details,
      fileUrl: fileUrl || null,
      timestamp: new Date().toISOString(),
      status: 'open'
    };

    // Store in KV as a list of feedbacks
    await kv.lpush('global_feedback', feedbackPayload);

    void trackPlatformEvent({
      type: 'feedback_submitted',
      path: '/',
      actorEmail: email === 'anonymous@supertime.app' ? undefined : email.toLowerCase(),
      label: String(details).slice(0, 80),
    });

    return NextResponse.json({ success: true, id: feedbackPayload.id });
  } catch (error) {
    console.error('Feedback submission error:', error);
    return NextResponse.json({ error: 'Failed to submit feedback' }, { status: 500 });
  }
}
