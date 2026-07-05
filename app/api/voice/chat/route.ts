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

export async function POST(req: NextRequest) {
  try {
    const { message, context } = await req.json();
    if (!message?.trim()) return NextResponse.json({ reply: "I'm here." });

    const ctx = [
      context?.isLive ? 'Creator is live right now.' : 'Creator is not live.',
      context?.studioStatus ? `Status: ${context.studioStatus}.` : '',
      context?.username ? `Username: @${context.username}.` : '',
    ].filter(Boolean).join(' ');

    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: `${SYSTEM_PROMPT}\n\nContext: ${ctx}\n\nCreator says: "${message}"` }] }],
      generationConfig: { maxOutputTokens: 80, temperature: 0.7 },
    });

    const reply = result.response.text().trim();
    return NextResponse.json({ reply });
  } catch (err) {
    console.error('[voice/chat]', err);
    const fallbacks = [
      "Stay focused. You've built something real here.",
      "The studio's yours. Trust the process.",
      "Keep going.",
    ];
    return NextResponse.json({ reply: fallbacks[Math.floor(Math.random() * fallbacks.length)] });
  }
}
