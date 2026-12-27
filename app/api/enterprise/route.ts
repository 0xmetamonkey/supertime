import { NextRequest, NextResponse } from 'next/server';
import { kv, hasKV } from '@/app/lib/kv';
import { trackPlatformEvent } from '@/app/lib/analytics';

interface EnterpriseLead {
  id: string;
  name: string;
  company: string;
  email: string;
  teamSize: string;
  useCase: string;
  notes: string;
  createdAt: number;
}

const LEADS_KEY = 'enterprise:leads';
const MAX_LEADS = 500;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const company = typeof body?.company === 'string' ? body.company.trim().slice(0, 160) : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 180) : '';
    const teamSize = typeof body?.teamSize === 'string' ? body.teamSize.trim().slice(0, 40) : '5-25';
    const useCase = typeof body?.useCase === 'string' ? body.useCase.trim().slice(0, 120) : 'Capture & Advisory';
    const notes = typeof body?.notes === 'string' ? body.notes.trim().slice(0, 1000) : '';

    if (!name || !company || !email || !email.includes('@')) {
      return NextResponse.json(
        { error: 'Please provide your name, company, and a valid work email.' },
        { status: 400 }
      );
    }

    const lead: EnterpriseLead = {
      id: `ent_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name,
      company,
      email,
      teamSize,
      useCase,
      notes,
      createdAt: Date.now(),
    };

    if (hasKV) {
      const existing = (await kv.get<EnterpriseLead[]>(LEADS_KEY)) || [];
      await kv.set(LEADS_KEY, [lead, ...existing].slice(0, MAX_LEADS));
    }

    void trackPlatformEvent({
      type: 'enterprise_inquiry',
      category: 'growth',
      path: '/enterprise',
      actorEmail: email,
      label: `${company} (${teamSize}) · ${useCase}`,
      metadata: {
        name,
        company,
        teamSize,
        useCase,
      },
    });

    return NextResponse.json({ success: true, id: lead.id });
  } catch (error) {
    console.error('[Enterprise API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to submit pilot request. Please email support@supertime.wtf.' },
      { status: 500 }
    );
  }
}
