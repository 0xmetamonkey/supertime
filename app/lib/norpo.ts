import crypto from 'crypto';

const NORPO_BASE = 'https://api.norpo.io';

export interface NorpoCreatePaymentInput {
  amount: number; // e.g. 49.00 (not cents)
  currency?: string; // default USD
  reference: string; // your order id
  callbackUrl?: string;
  redirectUrl?: string;
  customerEmail?: string;
}

export interface NorpoCreatePaymentResponse {
  paymentId: string;
  reference: string;
  status: string;
  order: {
    kind: string;
    url: string;
    checkoutUrl: string;
    settleAsset: string;
  };
  callbackFormat: string;
  callbackSecret: string;
}

export interface NorpoCallbackEvent {
  id: string;
  event: string; // 'payment.paid' | 'payment.settled' | 'order.paid' | ...
  created: number;
  data: {
    id: string;
    status: string;
    reference: string;
    amount: number;
    currency?: string;
    coin?: string;
    amountReceived?: string;
    txHash?: string;
  };
}

export interface NorpoConfig {
  apiKey: string;
  webhookSecret?: string;
}

/**
 * Create a Norpo payment (cards + crypto in one checkout).
 * Returns the payment + order.url to send the customer to.
 */
export async function createNorpoPayment(
  input: NorpoCreatePaymentInput,
  config: NorpoConfig
): Promise<NorpoCreatePaymentResponse> {
  const res = await fetch(`${NORPO_BASE}/v1/payments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: input.amount,
      currency: input.currency || 'USD',
      reference: input.reference,
      callbackUrl: input.callbackUrl,
      callbackFormat: 'json',
      redirectUrl: input.redirectUrl,
      customerEmail: input.customerEmail,
    }),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      `Norpo create payment failed (${res.status}): ${body.message || JSON.stringify(body.issues || body)}`
    );
  }

  return res.json();
}

/**
 * Create a Norpo crypto-only order (named coin on named chain).
 * Returns deposit address (payTo) to show the customer.
 */
export async function createNorpoCryptoOrder(
  { ticker, amount, reference, callbackUrl }: { ticker: string; amount: number; reference: string; callbackUrl?: string },
  config: NorpoConfig
): Promise<{ id: string; status: string; ticker: string; amount: number; payTo: string; callbackSecret: string }> {
  const res = await fetch(`${NORPO_BASE}/v1/orders`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ticker,
      amount,
      reference,
      callbackUrl,
      callbackFormat: 'json',
    }),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      `Norpo create crypto order failed (${res.status}): ${body.message || JSON.stringify(body.issues || body)}`
    );
  }

  return res.json();
}

/**
 * Verify a Norpo webhook/callback signature.
 * Signature scheme: HMAC-SHA256 of `{t}.{body}` using the callbackSecret (or webhook secret).
 */
export function verifyNorpoSignature(
  payload: string,
  signature: string,
  secret: string
): boolean {
  // Signature format: "t=1790497260000,v1=5f2c…"
  const parts = signature.split(',');
  const timestampPart = parts.find((p) => p.startsWith('t='));
  const hashPart = parts.find((p) => p.startsWith('v1='));

  if (!timestampPart || !hashPart) return false;

  const timestamp = timestampPart.slice(2);
  const expectedHash = hashPart.slice(3);

  const signedPayload = `${timestamp}.${payload}`;
  const computed = crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');

  return computed === expectedHash;
}

/**
 * Get Norpo config from env. Returns null if not configured.
 */
export function getNorpoConfig(): NorpoConfig | null {
  const apiKey = process.env.NORPO_API_KEY;
  const webhookSecret = process.env.NORPO_WEBHOOK_SECRET;

  if (!apiKey) return null;

  return { apiKey, webhookSecret };
}
