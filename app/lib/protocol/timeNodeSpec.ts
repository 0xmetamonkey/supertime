import { sha256 } from 'viem';

/**
 * Supertime $TIME Minting Node Specification (v1)
 *
 * Permissionless Proof-of-Elapsed-Time + sequential hash-chain protocol.
 * Anyone can run a node (CLI or browser) and mint 1 $TIME per verified 60s epoch.
 */
export const TIME_NODE_VERSION = 1;
export const TIME_EPOCH_SECONDS = 60;
export const TIME_EPOCH_MIN_MS = 58_000; // 2s jitter tolerance on relay
export const TIME_MAX_FUTURE_MS = 30_000;
export const TIME_MIN_ITERATIONS = 2_000;
export const TIME_DEFAULT_ITERATIONS = 5_000;
export const TIME_MAX_ITERATIONS = 25_000;
export const TIME_REWARD_PER_EPOCH = 1;
export const TIME_NODE_ONLINE_TTL_MS = 180_000; // 3 minutes
export const TIME_GENESIS_PREV_HASH =
  '0000000000000000000000000000000000000000000000000000000000000000';

export type TimeNodeSigType = 'ed25519' | 'eip191';

export interface TimeEpochPayload {
  version: number;
  nodeId: string;
  publicKey: string;
  sigType: TimeNodeSigType;
  beneficiary: string | null;
  index: number;
  prevHash: string;
  startedAt: number;
  mintedAt: number;
  iterations: number;
  seedHash: string;
  workProof: string;
  reward: number;
  epochHash: string;
  signature: string;
}

export interface TimeNodeSummary {
  nodeId: string;
  publicKey: string;
  sigType: TimeNodeSigType;
  beneficiary: string | null;
  label?: string;
  height: number;
  mintedTime: number;
  lastEpochHash: string;
  lastMintedAt: number | null;
  lastSeenAt: number;
  createdAt: number;
}

export interface TimeNetworkStats {
  totalMintedTime: number;
  totalEpochs: number;
  totalNodes: number;
  activeNodes: number;
  epochSeconds: number;
  rewardPerEpoch: number;
  recentEpochs: Array<{
    nodeId: string;
    beneficiary: string | null;
    index: number;
    epochHash: string;
    reward: number;
    mintedAt: number;
  }>;
  topNodes: Array<{
    nodeId: string;
    beneficiary: string | null;
    height: number;
    mintedTime: number;
    lastSeenAt: number;
  }>;
}

const textEncoder = new TextEncoder();

export function sha256Hex(input: string): string {
  return sha256(textEncoder.encode(input)).slice(2).toLowerCase();
}

export function normalizeBeneficiary(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  if (/^0x[a-f0-9]{40}$/.test(trimmed)) return trimmed;
  const cleaned = trimmed.startsWith('@') ? trimmed.slice(1) : trimmed;
  const withSt = cleaned.endsWith('.st') ? cleaned : `${cleaned}.st`;
  if (/^[a-z0-9][a-z0-9_-]{1,28}[a-z0-9]\.st$/.test(withSt)) {
    return withSt;
  }
  return null;
}

export function deriveNodeId(publicKey: string): string {
  return `st_node_${sha256Hex(publicKey.trim().toLowerCase()).slice(0, 16)}`;
}

export function computeSeedHash(params: {
  version?: number;
  nodeId: string;
  index: number;
  prevHash: string;
  startedAt: number;
  beneficiary: string | null;
}): string {
  const version = params.version ?? TIME_NODE_VERSION;
  return sha256Hex(
    [
      version,
      params.nodeId,
      params.index,
      params.prevHash.toLowerCase(),
      params.startedAt,
      params.beneficiary ?? '',
    ].join('|')
  );
}

export function computeWorkProof(seedHash: string, iterations: number): string {
  let current = seedHash.toLowerCase();
  for (let i = 0; i < iterations; i += 1) {
    current = sha256Hex(current);
  }
  return current;
}

export function computeEpochHash(
  epoch: Omit<TimeEpochPayload, 'epochHash' | 'signature'>
): string {
  return sha256Hex(
    [
      epoch.version,
      epoch.nodeId,
      epoch.publicKey.toLowerCase(),
      epoch.sigType,
      epoch.beneficiary ?? '',
      epoch.index,
      epoch.prevHash.toLowerCase(),
      epoch.startedAt,
      epoch.mintedAt,
      epoch.iterations,
      epoch.seedHash.toLowerCase(),
      epoch.workProof.toLowerCase(),
      epoch.reward,
    ].join('|')
  );
}

export function formatEpochSignPayload(epochHash: string): string {
  return `supertime:time-node:v1:${epochHash.toLowerCase()}`;
}

export function validateEpochMath(
  epoch: TimeEpochPayload,
  expectedPrev?: { index: number; prevHash: string; prevMintedAt?: number | null },
  options?: { skipTimingCheck?: boolean; nowMs?: number }
): { ok: true } | { ok: false; error: string } {
  if (!epoch || typeof epoch !== 'object') {
    return { ok: false, error: 'Malformed epoch payload' };
  }
  if (epoch.version !== TIME_NODE_VERSION) {
    return { ok: false, error: `Unsupported protocol version: ${epoch.version}` };
  }
  if (epoch.sigType !== 'ed25519' && epoch.sigType !== 'eip191') {
    return { ok: false, error: 'Unsupported signature type' };
  }
  if (deriveNodeId(epoch.publicKey) !== epoch.nodeId) {
    return { ok: false, error: 'nodeId does not match publicKey' };
  }
  if (!Number.isInteger(epoch.index) || epoch.index < 0) {
    return { ok: false, error: 'Invalid epoch index' };
  }
  if (epoch.reward !== TIME_REWARD_PER_EPOCH) {
    return { ok: false, error: `Invalid epoch reward (expected ${TIME_REWARD_PER_EPOCH})` };
  }
  if (
    !Number.isInteger(epoch.iterations) ||
    epoch.iterations < TIME_MIN_ITERATIONS ||
    epoch.iterations > TIME_MAX_ITERATIONS
  ) {
    return {
      ok: false,
      error: `iterations must be between ${TIME_MIN_ITERATIONS} and ${TIME_MAX_ITERATIONS}`,
    };
  }
  if (epoch.beneficiary !== null && normalizeBeneficiary(epoch.beneficiary) !== epoch.beneficiary) {
    return { ok: false, error: 'Invalid beneficiary format (expected .st handle or 0x address)' };
  }

  if (expectedPrev) {
    if (epoch.index !== expectedPrev.index) {
      return { ok: false, error: `Expected epoch index ${expectedPrev.index}, got ${epoch.index}` };
    }
    if (epoch.prevHash.toLowerCase() !== expectedPrev.prevHash.toLowerCase()) {
      return { ok: false, error: 'prevHash does not match current node tip' };
    }
  } else if (epoch.index === 0 && epoch.prevHash.toLowerCase() !== TIME_GENESIS_PREV_HASH) {
    return { ok: false, error: 'Genesis epoch must link to genesis prevHash' };
  }

  if (!options?.skipTimingCheck) {
    const now = options?.nowMs ?? Date.now();
    if (!Number.isFinite(epoch.startedAt) || !Number.isFinite(epoch.mintedAt)) {
      return { ok: false, error: 'Invalid timestamps' };
    }
    if (epoch.mintedAt > now + TIME_MAX_FUTURE_MS) {
      return { ok: false, error: 'Epoch timestamp is too far in the future' };
    }
    if (epoch.mintedAt - epoch.startedAt < TIME_EPOCH_MIN_MS) {
      return { ok: false, error: `Epoch elapsed time below minimum (${TIME_EPOCH_SECONDS}s)` };
    }
    if (
      expectedPrev?.prevMintedAt != null &&
      epoch.mintedAt - expectedPrev.prevMintedAt < TIME_EPOCH_MIN_MS
    ) {
      return { ok: false, error: 'Epoch minted too soon after previous epoch' };
    }
  }

  const expectedSeed = computeSeedHash({
    version: epoch.version,
    nodeId: epoch.nodeId,
    index: epoch.index,
    prevHash: epoch.prevHash,
    startedAt: epoch.startedAt,
    beneficiary: epoch.beneficiary,
  });
  if (epoch.seedHash.toLowerCase() !== expectedSeed) {
    return { ok: false, error: 'seedHash mismatch' };
  }

  const expectedWork = computeWorkProof(expectedSeed, epoch.iterations);
  if (epoch.workProof.toLowerCase() !== expectedWork) {
    return { ok: false, error: 'workProof verification failed' };
  }

  const expectedEpochHash = computeEpochHash({
    version: epoch.version,
    nodeId: epoch.nodeId,
    publicKey: epoch.publicKey,
    sigType: epoch.sigType,
    beneficiary: epoch.beneficiary,
    index: epoch.index,
    prevHash: epoch.prevHash,
    startedAt: epoch.startedAt,
    mintedAt: epoch.mintedAt,
    iterations: epoch.iterations,
    seedHash: epoch.seedHash,
    workProof: epoch.workProof,
    reward: epoch.reward,
  });
  if (epoch.epochHash.toLowerCase() !== expectedEpochHash) {
    return { ok: false, error: 'epochHash mismatch' };
  }

  return { ok: true };
}
