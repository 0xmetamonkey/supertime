export interface EmailAttachment {
  filename: string;
  /** UTF-8 string or base64 content (Resend accepts base64). */
  content: string;
  contentType?: string;
}

export async function sendEmail({
  to,
  subject,
  html,
  attachments,
}: {
  to: string | string[];
  subject: string;
  html: string;
  attachments?: EmailAttachment[];
}) {
  const RESEND_API_KEY = process.env.RESEND_API_KEY;

  if (!RESEND_API_KEY) {
    console.error('[Resend API] Missing RESEND_API_KEY in environment variables.');
    return { success: false, error: 'Missing API Key' };
  }

  const encodedAttachments = attachments?.map((att) => ({
    filename: att.filename,
    content: Buffer.from(att.content, 'utf8').toString('base64'),
    ...(att.contentType ? { content_type: att.contentType } : {}),
  }));

  try {
    let res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Supertime <hello@supertime.wtf>',
        to: Array.isArray(to) ? to : [to],
        subject,
        html,
        ...(encodedAttachments?.length ? { attachments: encodedAttachments } : {}),
      }),
    });

    let data = await res.json();

    // If custom domain fails (e.g. unverified sandbox account), try onboarding@resend.dev fallback
    if (!res.ok) {
      console.warn('[Resend API] Custom domain send failed. Retrying with onboarding@resend.dev sandbox fallback...', data);
      res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'Supertime <onboarding@resend.dev>',
          to: Array.isArray(to) ? to : [to],
          subject,
          html,
          ...(encodedAttachments?.length ? { attachments: encodedAttachments } : {}),
        }),
      });
      data = await res.json();
    }

    if (!res.ok) {
      console.error('[Resend API] Both attempts failed:', data);
      return { success: false, error: data.message || 'Error sending email' };
    }

    console.log('[Resend API] Successfully sent email to:', to);
    return { success: true, data };
  } catch (error: unknown) {
    console.error('[Resend API] Fatal network error:', error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    return { success: false, error: errorMessage };
  }
}
