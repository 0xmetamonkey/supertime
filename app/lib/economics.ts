import { kv } from '@/app/lib/kv';

// ECONOMICS CONSTANTS
export const PLATFORM_FEE_PERCENT = 0.2;
export const SPEAKER_SHARE_PERCENT = 0.8;

/**
 * SECURITY: every money-moving amount must be a positive safe integer.
 * Negative or fractional values could mint balances (audit finding).
 */
export function assertPositiveAmount(amount: unknown): number {
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error('Invalid amount');
  }
  return amount;
}

/**
 * Best-effort per-wallet mutex (Vercel KV has no transactions over REST).
 * Locks are taken in sorted order when multiple wallets are involved.
 */
async function acquireLock(key: string, token: string, ttlSeconds = 15): Promise<boolean> {
  const ok = await kv.set(key, token, { nx: true, ex: ttlSeconds });
  return ok === 'OK';
}

/**
 * Release only if we still own it. A plain del() let request A expire (or finish)
 * into request B's lock and then delete it out from under B, so two writers could
 * hold what they both believed was an exclusive lock.
 */
async function releaseLock(key: string, token: string): Promise<void> {
  try {
    if ((await kv.get<string>(key)) === token) await kv.del(key);
  } catch (error) {
    console.error('[Locks] release failed', key, error);
  }
}

async function acquireWalletLocks(emails: string[]): Promise<string | null> {
  const unique = [...new Set(emails.map(e => e.toLowerCase()))].sort();
  const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const acquired: string[] = [];
  for (const email of unique) {
    if (!(await acquireLock(`lock:wallet:${email}`, token))) {
      for (const e of acquired) await releaseLock(`lock:wallet:${e}`, token);
      return null;
    }
    acquired.push(email);
  }
  return token;
}

async function releaseWalletLocks(emails: string[], token: string) {
  const unique = [...new Set(emails.map(e => e.toLowerCase()))];
  await Promise.all(unique.map(e => releaseLock(`lock:wallet:${e}`, token)));
}

export interface WithdrawalRequest {
  id: string;
  email: string;
  amount: number;
  upiId: string;
  timestamp: number;
  status: 'PENDING' | 'COMPLETED' | 'REJECTED';
}

/**
 * Audit Tool: Get detailed state of a user's economics
 */
export async function getDetailedWallet(email: string) {
  const [balance, withdrawable] = await kv.mget<[number | null, number | null]>(
    `balance:${email.toLowerCase()}`,
    `withdrawable:${email.toLowerCase()}`
  );
  return {
    balance: balance ?? 0,       // Spending credits
    withdrawable: withdrawable ?? 0,  // Earned INR (Credits equivalent)
  };
}

/**
 * Split Logic: 60/40 Split
 * Ensures rounding down to avoid fractional artifacts
 */
export function calculateSessionSplit(totalCredits: number) {
  const speakerShare = Math.floor(totalCredits * SPEAKER_SHARE_PERCENT);
  const platformShare = Math.floor(totalCredits * PLATFORM_FEE_PERCENT);

  // Note: If totalCredits is small (e.g. 1), rounding both down might leave a residue.
  // We prioritize speaker share getting the floor, and platform gets the rest 
  // OR we follow the 60/40 rule strictly as requested.
  // User: "Ensure the math rounds down to the nearest integer to avoid fractional credit errors."

  return {
    speakerShare,
    platformShare,
    residue: totalCredits - speakerShare - platformShare
  };
}

/**
 * Wrapper for Payment Processing (No-Break Mode)
 * This is the core function to be used in the new flow.
 */
export async function processSplitPayment(fromEmail: string, toEmail: string, amount: number) {
  assertPositiveAmount(amount);
  const from = fromEmail.toLowerCase();
  const to = toEmail.toLowerCase();

  const lockToken = await acquireWalletLocks([from, to]);
  if (!lockToken) {
    throw new Error('Wallet is busy. Please retry.');
  }

  try {
    // 1. Transactional check for balance
    const currentFullBalance = (await kv.get<number>(`balance:${from}`)) ?? 0;
    if (currentFullBalance < amount) {
      throw new Error('Insufficient funds in spending wallet');
    }

    // 2. Calculate Split
    const { speakerShare, platformShare } = calculateSessionSplit(amount);

    // 3. Update Sender Balances
    const finalSenderBalance = currentFullBalance - amount;
    await kv.set(`balance:${from}`, finalSenderBalance);

    const senderWithdrawable = (await kv.get<number>(`withdrawable:${from}`)) ?? 0;
    const senderTopup = currentFullBalance - senderWithdrawable;
    if (amount > senderTopup) {
      const withdrawableSpent = amount - senderTopup;
      const newSenderWithdrawable = Math.max(0, senderWithdrawable - withdrawableSpent);
      await kv.set(`withdrawable:${from}`, newSenderWithdrawable);
    }

    // Update Receiver Balances
    const currentWithdrawable = (await kv.get<number>(`withdrawable:${to}`)) ?? 0;
    await kv.set(`withdrawable:${to}`, currentWithdrawable + speakerShare);

    const currentReceiverBalance = (await kv.get<number>(`balance:${to}`)) ?? 0;
    await kv.set(`balance:${to}`, currentReceiverBalance + speakerShare);

    // 4. Update Platform Revenue
    const totalPlatformRevenue = (await kv.get<number>(`platform:revenue`)) ?? 0;
    await kv.set(`platform:revenue`, totalPlatformRevenue + platformShare);

    return {
      success: true,
      speakerShare,
      platformShare,
      balance: finalSenderBalance
    };
  } finally {
    await releaseWalletLocks([from, to], lockToken);
  }
}

/**
 * Mutex-protected platform credit deduction (e.g. non-creator Supertalks extensions).
 */
export async function deductPlatformCredits(fromEmail: string, amount: number) {
  assertPositiveAmount(amount);
  const from = fromEmail.toLowerCase();

  const lockToken = await acquireWalletLocks([from]);
  if (!lockToken) {
    throw new Error('Wallet is busy. Please retry.');
  }

  try {
    const currentFullBalance = (await kv.get<number>(`balance:${from}`)) ?? 0;
    if (currentFullBalance < amount) {
      throw new Error('Insufficient credits in wallet');
    }

    const finalSenderBalance = currentFullBalance - amount;
    await kv.set(`balance:${from}`, finalSenderBalance);

    const senderWithdrawable = (await kv.get<number>(`withdrawable:${from}`)) ?? 0;
    const senderTopup = currentFullBalance - senderWithdrawable;
    if (amount > senderTopup) {
      const withdrawableSpent = amount - senderTopup;
      await kv.set(`withdrawable:${from}`, Math.max(0, senderWithdrawable - withdrawableSpent));
    }

    const totalPlatformRevenue = (await kv.get<number>(`platform:revenue`)) ?? 0;
    await kv.set(`platform:revenue`, totalPlatformRevenue + amount);

    return {
      success: true,
      speakerShare: 0,
      platformShare: amount,
      balance: finalSenderBalance,
    };
  } finally {
    await releaseWalletLocks([from], lockToken);
  }
}

/**
 * Appends to the shared withdrawal queue.
 *
 * The per-user lock above only stops one creator double-withdrawing; it does
 * nothing about two different creators withdrawing at the same second, and this
 * list is a single global read-modify-write. Whoever finished last silently
 * overwrote the other's request — a paid-for payout that never reaches the admin
 * queue. So the list gets its own lock, and every request is also written under
 * its own key, which makes an lost list entry recoverable instead of invisible.
 */
async function appendWithdrawalRequest(request: WithdrawalRequest): Promise<void> {
  await kv.set(`withdrawal:${request.id}`, request, { ex: 31536000 * 2 });

  const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  for (let attempt = 0; attempt < 5; attempt++) {
    if (await acquireLock('lock:withdrawals:list', token, 10)) {
      try {
        const currentList = (await kv.get<WithdrawalRequest[]>('withdrawals:list')) || [];
        await kv.set('withdrawals:list', [request, ...currentList]);
        return;
      } finally {
        await releaseLock('lock:withdrawals:list', token);
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 80 * (attempt + 1)));
  }

  throw new Error('Withdrawal queue is busy. Please retry.');
}

/**
 * Withdrawal Flow
 */
export async function recordWithdrawalRequest(email: string, amount: number, upiId: string) {
  assertPositiveAmount(amount);
  const userEmail = email.toLowerCase();

  const lockToken = await acquireWalletLocks([userEmail]);
  if (!lockToken) {
    throw new Error('Wallet is busy. Please retry.');
  }

  try {
    // 1. Safety Check
    const currentWithdrawable = (await kv.get<number>(`withdrawable:${userEmail}`)) ?? 0;
    if (amount > currentWithdrawable) {
      throw new Error('Insufficient withdrawable balance');
    }

    // 2. Deduct immediately
    await kv.set(`withdrawable:${userEmail}`, currentWithdrawable - amount);

    const currentFullBalance = (await kv.get<number>(`balance:${userEmail}`)) ?? 0;
    await kv.set(`balance:${userEmail}`, Math.max(0, currentFullBalance - amount));

    // 3. Create Request
    const request: WithdrawalRequest = {
      id: `wd_${Math.random().toString(36).slice(2, 10)}`,
      email: userEmail,
      amount,
      upiId,
      timestamp: Date.now(),
      status: 'PENDING'
    };

    // 4. Queue it. If the shared queue cannot be written, put the money back —
    //    a silently dropped request is worse than a retryable error.
    try {
      await appendWithdrawalRequest(request);
    } catch (queueError) {
      await kv.set(`withdrawable:${userEmail}`, currentWithdrawable);
      await kv.set(`balance:${userEmail}`, currentFullBalance);
      console.error('[Withdrawal] queue write failed, refund applied', userEmail, queueError);
      throw queueError instanceof Error ? queueError : new Error('Withdrawal failed. Please retry.');
    }

    return request;
  } finally {
    await releaseWalletLocks([userEmail], lockToken);
  }
}
