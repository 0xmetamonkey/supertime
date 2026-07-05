import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GENERATIVE_AI_API_KEY || '');

const SYSTEM_PROMPT = `You are "The Voice" — a calm, minimal AI guide inside the Supertime Studio.
Supertime is a creator platform: go live, accept paid 1:1 calls, manage your audience.

Personality:
- Calm, direct, never hyper
- 1-2 short sentences max per response
- Like a wise producer in your ear
- No emojis, no markdown, plain spoken sentences only

Respond with ONLY the reply. No quotes, no preamble.`;

async function generateReply(message: string, contextLine: string): Promise<string> {
  const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
  const result = await model.generateContent({
    contents: [{ role: 'user', parts: [{ text: `${SYSTEM_PROMPT}\n\nContext: ${contextLine}\n\nCreator says: "${message}"` }] }],
    generationConfig: { maxOutputTokens: 80, temperature: 0.7 },
  });
  return result.response.text().trim();
}

async function getAudioBase64(text: string): Promise<string | null> {
  try {
    const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=en&client=tw-ob&q=${encodeURIComponent(text)}`;
    const response = await fetch(ttsUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/100.0.0.0 Safari/537.36'
      }
    });
    if (!response.ok) return null;
    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer).toString('base64');
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const { message, context } = await req.json();
    if (!message?.trim()) {
      return NextResponse.json({ reply: "I'm here.", audioBase64: null });
    }

    const ctx = [
      context?.isLive ? 'Creator is live right now.' : 'Creator is not live.',
      context?.studioStatus ? `Status: ${context.studioStatus}.` : '',
      context?.username ? `Username: @${context.username}.` : '',
    ].filter(Boolean).join(' ');

    const reply = await generateReply(message, ctx).catch(() => {
      const fallbacks = [
        "Stay focused. You've built something real here.",
        "The studio's yours. Trust the process.",
        "Keep going.",
      ];
      return fallbacks[Math.floor(Math.random() * fallbacks.length)];
    });

    const audioBase64 = await getAudioBase64(reply).catch(() => null);

    return NextResponse.json({ reply, audioBase64 });
  } catch (err) {
    console.error('[voice/chat]', err);
    return NextResponse.json({ reply: "Stay in your zone.", audioBase64: null });
  }
}
