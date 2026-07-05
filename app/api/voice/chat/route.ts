import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GENERATIVE_AI_API_KEY || '');

const SYSTEM_PROMPT = `You are "The Voice" — a calm, minimal AI guide who lives inside the Supertime Studio.
Supertime is a creator platform where creators go live, accept paid 1:1 calls, and manage their audience.
The Studio is the creator's mission control.

Your personality:
- Calm, grounded, never hyper or chatty
- Short, direct sentences (1-2 max per response)
- Slightly poetic but never cheesy
- Like a wise producer in your ear
- No emojis, no markdown, just plain spoken sentences

Respond ONLY with the spoken reply. No quotes, no preamble.`;

interface VoiceChatBody {
  message: string;
  context?: {
    isLive?: boolean;
    studioStatus?: string;
    username?: string;
  };
}

// Generate text reply from Gemini
async function generateReply(message: string, contextLine: string): Promise<string> {
  const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
  const result = await model.generateContent({
    contents: [{
      role: 'user',
      parts: [{ text: `${SYSTEM_PROMPT}\n\nStudio context: ${contextLine}\n\nCreator says: "${message}"` }]
    }],
    generationConfig: { maxOutputTokens: 80, temperature: 0.7 },
  });
  return result.response.text().trim();
}

// Generate audio from Gemini TTS — returns raw PCM base64 (24kHz, 16-bit, mono)
async function generateAudio(text: string): Promise<string | null> {
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${process.env.GOOGLE_GENERATIVE_AI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Aoede' } // calm female voice
              }
            }
          }
        })
      }
    );

    if (!response.ok) {
      const err = await response.text();
      console.warn('[voice/chat] TTS failed:', response.status, err);
      return null;
    }

    const data = await response.json();
    const audioData = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    return audioData || null;
  } catch (e) {
    console.warn('[voice/chat] TTS exception:', e);
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body: VoiceChatBody = await req.json();
    const { message, context } = body;

    if (!message?.trim()) {
      return NextResponse.json({ reply: "I'm listening.", audioBase64: null });
    }

    const contextLine = [
      context?.isLive ? 'The creator is currently live.' : 'The creator is not live.',
      context?.studioStatus ? `Their status is: ${context.studioStatus}.` : '',
      context?.username ? `Username: @${context.username}.` : '',
    ].filter(Boolean).join(' ');

    // Run text generation and audio generation in parallel
    const [reply, audioBase64] = await Promise.all([
      generateReply(message, contextLine).catch(() => {
        const fallbacks = [
          "Stay focused. You've built something real here.",
          "The studio's yours. Trust the process.",
          "Keep going. Every session compounds.",
        ];
        return fallbacks[Math.floor(Math.random() * fallbacks.length)];
      }),
      generateAudio(message).catch(() => null),
    ]);

    // If TTS worked, great. If not, client falls back to Web Speech API
    return NextResponse.json({ reply, audioBase64: audioBase64 || null });
  } catch (err) {
    console.error('[voice/chat] Error:', err);
    return NextResponse.json({ reply: "Stay in your zone.", audioBase64: null });
  }
}
