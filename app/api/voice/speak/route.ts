import { NextRequest, NextResponse } from 'next/server';

// Simple TTS-only endpoint for scripted lines (greetings, status reactions, etc.)
// Uses Gemini TTS — returns base64 PCM audio (24kHz, 16-bit, mono)
export async function POST(req: NextRequest) {
  try {
    const { text } = await req.json();
    if (!text?.trim()) return NextResponse.json({ audioBase64: null });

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
                prebuiltVoiceConfig: { voiceName: 'Aoede' }
              }
            }
          }
        })
      }
    );

    if (!response.ok) {
      console.warn('[voice/speak] TTS failed:', response.status);
      return NextResponse.json({ audioBase64: null });
    }

    const data = await response.json();
    const audioBase64 = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data || null;
    return NextResponse.json({ audioBase64 });
  } catch (e) {
    console.warn('[voice/speak] Exception:', e);
    return NextResponse.json({ audioBase64: null });
  }
}
