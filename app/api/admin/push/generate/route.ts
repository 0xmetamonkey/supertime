import { NextRequest, NextResponse } from 'next/server';
import { currentUser } from '@clerk/nextjs/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { ADMIN_EMAILS } from '@/app/config';

type GenerateMode = 'philosophy' | 'day' | 'month' | 'event' | 'promo';

const MODEL_CANDIDATES = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];

function getFallbackVariations(params: {
  mode: GenerateMode;
  occasion: string;
  dayName: string;
  monthName: string;
  includeName: boolean;
}): Array<{ title: string; body: string; url: string }> {
  const g = params.includeName ? '{{name}}, ' : '';
  const s = params.includeName ? ', {{name}}' : '';
  const occ = params.occasion.trim();

  switch (params.mode) {
    case 'event':
      return occ
        ? [
            {
              title: `Happy ${occ}${s} ✨`,
              body: `${g}this ${occ}, gift yourself real conversations. Your time is worth showing up for.`,
              url: '/explore',
            },
            {
              title: `Wishing you a bright ${occ}${s}`,
              body: `${g}skip the noisy scroll this ${occ}. Spend a moment talking to someone who matters.`,
              url: '/explore',
            },
            {
              title: `${occ} is here${s}`,
              body: `${g}mark this ${occ} with a real 1:1 conversation or share your time on Supertime.`,
              url: '/dashboard',
            },
            {
              title: `Make this ${occ} count${s}`,
              body: `${g}the best gift on ${occ} is undivided attention. Open a slot or say hi to someone today.`,
              url: '/studio',
            },
          ]
        : [
            {
              title: `Celebrating ${params.monthName}${s} ✨`,
              body: `${g}make this season count. Start a meaningful 1:1 on Supertime today.`,
              url: '/explore',
            },
            {
              title: `A warm note for you${s}`,
              body: `${g}pause the rush for a minute — real human connection beats every feed.`,
              url: '/explore',
            },
            {
              title: `Moments worth keeping${s}`,
              body: `${g}the best memories happen in real conversations, not comment sections.`,
              url: '/dashboard',
            },
          ];

    case 'day':
      return [
        {
          title: `${params.dayName} check-in${s}`,
          body: `${g}protect your energy today and spend your ${params.dayName} with people who value your time.`,
          url: '/dashboard',
        },
        {
          title: `Own your ${params.dayName}${s}`,
          body: `${g}one honest 15-minute conversation can change your whole ${params.dayName}.`,
          url: '/explore',
        },
        {
          title: `Happy ${params.dayName}${s}`,
          body: `${g}your calendar doesn't have to be packed — just filled with the right people.`,
          url: '/dashboard',
        },
        {
          title: `Quick ${params.dayName} nudge${s}`,
          body: `${g}someone out there would love your perspective today. Open a slot when you're ready.`,
          url: '/studio',
        },
      ];

    case 'month':
      return [
        {
          title: `New ${params.monthName} energy${s}`,
          body: `${g}set your availability for ${params.monthName} and turn your time into real value.`,
          url: '/dashboard',
        },
        {
          title: `${params.monthName} is wide open${s}`,
          body: `${g}who do you want to talk to this ${params.monthName}? Make room for conversations that matter.`,
          url: '/explore',
        },
        {
          title: `Fresh start for ${params.monthName}${s}`,
          body: `${g}less passive scrolling, more real face time. Update your Supertime link for ${params.monthName}.`,
          url: '/dashboard',
        },
        {
          title: `Make ${params.monthName} intentional${s}`,
          body: `${g}price your attention, protect your peace, and connect 1:1 on your own terms.`,
          url: '/studio',
        },
      ];

    case 'promo':
      return occ
        ? [
            {
              title: `${occ}`,
              body: `${g}check out ${occ} on Supertime — live right now.`,
              url: '/explore',
            },
            {
              title: `New on Supertime${s}`,
              body: `${g}${occ} is ready for you. Tap to see what's new.`,
              url: '/explore',
            },
            {
              title: `Don't miss this${s}`,
              body: `${g}we just shipped ${occ}. Jump in and give it a try today.`,
              url: '/dashboard',
            },
          ]
        : [
            {
              title: `Your time is valuable${s}`,
              body: `${g}open a slot, share your link, and get paid for real 1:1 conversations.`,
              url: '/dashboard',
            },
            {
              title: `Discover someone worth talking to${s}`,
              body: `${g}skip the algorithm and book a real 1:1 call with creators on Supertime.`,
              url: '/explore',
            },
            {
              title: `Turn expertise into earnings${s}`,
              body: `${g}your link is live — share it once and let people book your time directly.`,
              url: '/studio',
            },
          ];

    case 'philosophy':
    default:
      return [
        {
          title: `Your time matters${s}`,
          body: `${g}the best thing you can share isn't another post — it's your real time. Someone wants to talk to you.`,
          url: '/dashboard',
        },
        {
          title: `Less noise, more presence${s}`,
          body: `${g}one real conversation beats a thousand likes. Value your minutes today.`,
          url: '/explore',
        },
        {
          title: `Attention is rare${s}`,
          body: `${g}don't give your best hours away for free. Spend them where they actually count.`,
          url: '/dashboard',
        },
        {
          title: `Real people, real time${s}`,
          body: `${g}you don't need more followers — you need deeper conversations with the right ones.`,
          url: '/explore',
        },
        {
          title: `Time is the real currency${s}`,
          body: `${g}everything else can be earned back. Show up today with intention.`,
          url: '/dashboard',
        },
      ];
  }
}

function pickFreshFallback(
  params: {
    mode: GenerateMode;
    occasion: string;
    dayName: string;
    monthName: string;
    includeName: boolean;
  },
  previousTitle: string
) {
  const options = getFallbackVariations(params);
  const filtered = previousTitle
    ? options.filter((o) => o.title.toLowerCase() !== previousTitle.toLowerCase())
    : options;
  const pool = filtered.length > 0 ? filtered : options;
  return pool[Math.floor(Math.random() * pool.length)];
}

export async function POST(req: NextRequest) {
  const now = new Date();
  const dayName = now.toLocaleDateString('en-US', { weekday: 'long' });
  const monthName = now.toLocaleDateString('en-US', { month: 'long' });
  const fullDate = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  let mode: GenerateMode = 'philosophy';
  let occasion = '';
  let audience = 'all';
  let includeName = true;
  let previousTitle = '';
  let previousBody = '';

  try {
    const user = await currentUser();
    const emails = (user?.emailAddresses || [])
      .map((e) => e.emailAddress?.toLowerCase().trim())
      .filter(Boolean);

    if (!emails.some((e) => ADMIN_EMAILS.includes(e))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const raw = await req.json().catch(() => ({}));
    mode = ['philosophy', 'day', 'month', 'event', 'promo'].includes(raw?.mode)
      ? raw.mode
      : 'philosophy';
    occasion = typeof raw?.occasion === 'string' ? raw.occasion.trim().slice(0, 120) : '';
    audience = typeof raw?.audience === 'string' ? raw.audience.trim() : 'all';
    includeName = raw?.includeName !== false;
    previousTitle = typeof raw?.previousTitle === 'string' ? raw.previousTitle.trim() : '';
    previousBody = typeof raw?.previousBody === 'string' ? raw.previousBody.trim() : '';

    const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({
        ...pickFreshFallback({ mode, occasion, dayName, monthName, includeName }, previousTitle),
        source: 'template',
      });
    }

    const genAI = new GoogleGenerativeAI(apiKey);

    const modeInstruction: Record<GenerateMode, string> = {
      philosophy:
        'Rooted in Supertime philosophy: human time is the rarest currency; meaningful 1:1 conversations beat endless feeds; value your time and share it intentionally.',
      day: `Inspired by today being ${dayName} (${fullDate}). Keep it grounded, warm, and relevant to the day of the week.`,
      month: `Inspired by the month of ${monthName} (${fullDate}). Encourage fresh intentions, connection, or setting up availability.`,
      event: occasion
        ? `Celebrating or referencing the event/festival: "${occasion}". Keep it warm, genuine, and tied subtly to meaningful human time.`
        : `Seasonal / festive greeting around ${fullDate}, tied subtly to meaningful human time.`,
      promo: occasion
        ? `A crisp, non-spammy announcement/promo about: "${occasion}".`
        : 'A crisp, non-spammy nudge encouraging users to explore creators or open their 1:1 availability on Supertime.',
    };

    const prompt = [
      'You write short, warm, modern mobile push notifications for Supertime (a platform where creators & experts turn their time into real 1:1 calls, messages, and value).',
      `Today is ${fullDate}.`,
      `Target audience: ${audience}.`,
      `Theme: ${modeInstruction[mode]}`,
      includeName
        ? 'Personalization: Naturally include the literal placeholder {{name}} ONCE in either the title or the body (never invent a real name).'
        : 'Do not include any name placeholder.',
      previousTitle || previousBody
        ? `IMPORTANT: Write something completely DIFFERENT from the previous draft (title: "${previousTitle}", body: "${previousBody}"). Use a fresh angle and phrasing.`
        : '',
      `Variation seed: ${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      'Style rules: Minimal, human, zero cringe hype, zero hashtags, at most 1 tasteful emoji (or none).',
      'Constraints: "title" <= 45 chars, "body" <= 120 chars, "url" must be a relative app path like "/dashboard", "/explore", or "/studio".',
      'Respond with ONLY raw valid JSON: {"title":"...","body":"...","url":"..."}',
    ]
      .filter(Boolean)
      .join('\n');

    let lastErr: unknown = null;
    for (const modelName of MODEL_CANDIDATES) {
      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          generationConfig: {
            temperature: 1.0,
            responseMimeType: 'application/json',
          },
        });
        const result = await model.generateContent(prompt);
        const text = result.response.text().trim();
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as { title?: string; body?: string; url?: string };
          if (parsed?.title && parsed?.body) {
            const safeUrl =
              typeof parsed.url === 'string' && parsed.url.startsWith('/') ? parsed.url : '/dashboard';
            return NextResponse.json({
              title: parsed.title.trim().slice(0, 80),
              body: parsed.body.trim().slice(0, 200),
              url: safeUrl,
              source: 'ai',
              model: modelName,
            });
          }
        }
      } catch (err) {
        lastErr = err;
        console.warn(`[Admin Push Generate] Model ${modelName} failed, trying next:`, err);
      }
    }

    if (lastErr) {
      console.error('[Admin Push Generate] All Gemini models failed, using varied template:', lastErr);
    }

    return NextResponse.json({
      ...pickFreshFallback({ mode, occasion, dayName, monthName, includeName }, previousTitle),
      source: 'template',
    });
  } catch (err) {
    console.error('[Admin Push Generate API] Error:', err);
    return NextResponse.json({
      ...pickFreshFallback({ mode, occasion, dayName, monthName, includeName }, previousTitle),
      source: 'template',
    });
  }
}
