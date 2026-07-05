import { NextRequest, NextResponse } from 'next/server';

// Debug endpoint to test the full TTS pipeline
export async function GET(req: NextRequest) {
  const key = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!key) return NextResponse.json({ error: 'No API key found' }, { status: 500 });

  try {
    const ttsRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${key}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Hello. The Voice is working.' }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } }
            }
          }
        })
      }
    );

    const raw = await ttsRes.text();

    if (!ttsRes.ok) {
      return NextResponse.json({
        step: 'TTS API call failed',
        status: ttsRes.status,
        error: raw,
      }, { status: 200 });
    }

    const data = JSON.parse(raw);
    const audioData = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

    if (!audioData) {
      return NextResponse.json({
        step: 'No audio in response',
        keys: Object.keys(data),
        candidateKeys: data.candidates?.[0] ? Object.keys(data.candidates[0]) : [],
        raw: raw.slice(0, 500),
      }, { status: 200 });
    }

    return NextResponse.json({
      step: 'Success',
      audioLength: audioData.length,
      preview: audioData.slice(0, 50),
    });
  } catch (e: any) {
    return NextResponse.json({ step: 'Exception', error: e.message }, { status: 200 });
  }
}
