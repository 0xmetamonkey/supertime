import { NextRequest, NextResponse } from 'next/server';
import { createNorpoPayment, getNorpoConfig } from '@/app/lib/norpo';

export const runtime = 'nodejs';
export const revalidate = 0;

export async function POST(req: NextRequest) {
  const config = getNorpoConfig();
  if (!config) {
    return NextResponse.json(
      { error: 'NORPO_API_KEY not configured' },
      { status: 500 }
    );
  }

  try {
    const body = await req.json();
    const { amount, currency, reference, callbackUrl, redirectUrl, customerEmail } = body;

    if (!amount || amount < 1) {
      return NextResponse.json({ error: 'Invalid amount' }, { status: 400 });
    }
    if (!reference) {
      return NextResponse.json({ error: 'Missing reference' }, { status: 400 });
    }

    const payment = await createNorpoPayment(
      {
        amount,
        currency: currency || 'USD',
        reference,
        callbackUrl,
        redirectUrl,
        customerEmail,
      },
      config
    );

    return NextResponse.json({
      success: true,
      paymentId: payment.paymentId,
      reference: payment.reference,
      status: payment.status,
      orderUrl: payment.order.url,
      checkoutUrl: payment.order.checkoutUrl,
      settleAsset: payment.order.settleAsset,
      callbackSecret: payment.callbackSecret,
    });
  } catch (error: any) {
    console.error('[Norpo create-order] Error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to create Norpo payment' },
      { status: 500 }
    );
  }
}
