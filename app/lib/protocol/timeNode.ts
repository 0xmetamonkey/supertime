import crypto from 'crypto';
import { kv } from '@/app/lib/kv';
import { verifyMessage, type Hex } from 'viem';
import {
  TIME_EPOCH_SECONDS,
  TIME_GENESIS_PREV_HASH,
  TIME_NODE_ONLINE_TTL_MS,
  TIME_REWARD_PER_EPOCH,
  TimeEpochPayload,
  TimeNetworkStats,
  TimeNodeSummary,
  deriveNodeId,
  formatEpochSignPayload,
  normalizeBeneficiary,
  validateEpochMath,
} from './timeNodeSpec';

const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

declare global {
  var mockTimeNodeStore: Map<string, unknown> | undefined;
}
if (!global.mockTimeNodeStore) {
  global.mockTimeNodeStore = new Map<string, unknown>();
}

async function kvGet<T>(key: string): Promise<T | null> {
  if (process.env.KV_URL) {
    try {
      return await kv.get<T>(key);
    } catch (err) {
      console.warn(`[TimeNode] KV get failed for ${key}, using memory fallback:`, err);
    }
  }
  return (global.mockTimeNodeStore?.get(key) as T) ?? null;
}

async function kvSet<T>(key: string, value: T, options?: { ex?: number }): Promise<void> {
  if (process.env.KV_URL) {
    try {
      if (options?.ex) {
        await kv.set(key, value, { ex: options.ex });
      } else {
        await kv.set(key, value);
      }
      return;
    } catch (err) {
      console.warn(`[TimeNode] KV set failed for ${key}, using memory fallback:`, err);
    }
  }
  global.mockTimeNodeStore?.set(key, value);
}

/**
 * Verify a cryptographic signature over a $TIME epoch payload.
 * Supports both zero-dep CLI Ed25519 keys and browser/wallet EIP-191 keys.
 */
export async function verifyEpochSignature(epoch: TimeEpochPayload): Promise<boolean> {
  const payload = formatEpochSignPayload(epoch.epochHash);

  if (epoch.sigType === 'ed25519') {
    try {
      const cleanPub = epoch.publicKey.replace(/^0x/i, '').toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(cleanPub)) return false;
      const cleanSig = epoch.signature.replace(/^0x/i, '').toLowerCase();
      if (!/^[a-f0-9]{128}$/.test(cleanSig)) return false;

      const spkiDer = Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(cleanPub, 'hex')]);
      const keyObj = crypto.createPublicKey({ key: spkiDer, format: 'der', type: 'spki' });
      return crypto.verify(
        null,
        Buffer.from(payload, 'utf8'),
        keyObj,
        Buffer.from(cleanSig, 'hex')
      );
    } catch {
      return false;
    }
  }

  if (epoch.sigType === 'eip191') {
    try {
      if (!/^0x[a-fA-F0-9]{40}$/.test(epoch.publicKey)) return false;
      return await verifyMessage({
        address: epoch.publicKey as Hex,
        message: payload,
        signature: epoch.signature as Hex,
      });
    } catch {
      return false;
    }
  }

  return false;
}

interface StoredNetworkLedger {
  totalMintedTime: number;
  totalEpochs: number;
  nodeIds: string[];
  recentEpochs: TimeNetworkStats['recentEpochs'];
}

const NETWORK_KEY = 'st_time_network_ledger';

async function getNetworkLedger(): Promise<StoredNetworkLedger> {
  const existing = await kvGet<StoredNetworkLedger>(NETWORK_KEY);
  return (
    existing ?? {
      totalMintedTime: 0,
      totalEpochs: 0,
      nodeIds: [],
      recentEpochs: [],
    }
  );
}

export async function getTimeNode(nodeId: string): Promise<TimeNodeSummary | null> {
  if (!nodeId || typeof nodeId !== 'string') return null;
  return await kvGet<TimeNodeSummary>(`st_time_node:${nodeId}`);
}

export async function getTimeNodeEpochs(nodeId: string): Promise<TimeEpochPayload[]> {
  if (!nodeId) return [];
  return (await kvGet<TimeEpochPayload[]>(`st_time_node_epochs:${nodeId}`)) ?? [];
}

export async function getBeneficiaryTimeBalance(beneficiaryRaw: string): Promise<number> {
  const normalized = normalizeBeneficiary(beneficiaryRaw);
  if (!normalized) return 0;
  return (await kvGet<number>(`st_time_beneficiary:${normalized}`)) ?? 0;
}

/**
 * Record an active heartbeat / registration for a node before or between epochs.
 */
export async function touchTimeNodeHeartbeat(params: {
  publicKey: string;
  sigType: 'ed25519' | 'eip191';
  beneficiary?: string | null;
  label?: string;
}): Promise<TimeNodeSummary> {
  const nodeId = deriveNodeId(params.publicKey);
  const existing = await getTimeNode(nodeId);
  const now = Date.now();
  const normalizedBen = normalizeBeneficiary(params.beneficiary);

  const summary: TimeNodeSummary = existing
    ? {
        ...existing,
        beneficiary: normalizedBen ?? existing.beneficiary,
        label: params.label?.slice(0, 40) || existing.label,
        lastSeenAt: now,
      }
    : {
        nodeId,
        publicKey: params.publicKey.trim(),
        sigType: params.sigType,
        beneficiary: normalizedBen,
        label: params.label?.slice(0, 40),
        height: 0,
        mintedTime: 0,
        lastEpochHash: TIME_GENESIS_PREV_HASH,
        lastMintedAt: null,
        lastSeenAt: now,
        createdAt: now,
      };

  await kvSet(`st_time_node:${nodeId}`, summary);

  const ledger = await getNetworkLedger();
  if (!ledger.nodeIds.includes(nodeId)) {
    ledger.nodeIds.push(nodeId);
    await kvSet(NETWORK_KEY, ledger);
  }

  return summary;
}

/**
 * Verify and record a freshly minted $TIME epoch from any permissionless node.
 */
export async function submitTimeEpoch(
  epoch: TimeEpochPayload,
  options?: { skipTimingCheck?: boolean }
): Promise<
  | { success: true; node: TimeNodeSummary; epoch: TimeEpochPayload }
  | { success: false; error: string }
> {
  const nodeId = deriveNodeId(epoch.publicKey ?? '');
  const existing = await getTimeNode(nodeId);

  const expectedPrev = existing
    ? {
        index: existing.height,
        prevHash: existing.lastEpochHash,
        prevMintedAt: existing.lastMintedAt,
      }
    : {
        index: 0,
        prevHash: TIME_GENESIS_PREV_HASH,
        prevMintedAt: null,
      };

  const mathCheck = validateEpochMath(epoch, expectedPrev, {
    skipTimingCheck: options?.skipTimingCheck,
  });
  if (!mathCheck.ok) {
    return { success: false, error: mathCheck.error };
  }

  const sigValid = await verifyEpochSignature(epoch);
  if (!sigValid) {
    return { success: false, error: 'Invalid epoch cryptographic signature' };
  }

  const now = Date.now();
  const lockKey = `lock:st_time_node:${nodeId}`;
  const lockToken = `${now}-${crypto.randomBytes(4).toString('hex')}`;
  if (process.env.KV_URL) {
    const ok = await kv.set(lockKey, lockToken, { nx: true, ex: 10 });
    if (ok !== 'OK') {
      return { success: false, error: 'Node state is busy, retry shortly' };
    }
  }

  try {
    // Re-read inside lock to avoid double-mint races on identical index
    const latest = await getTimeNode(nodeId);
    const currentHeight = latest?.height ?? 0;
    if (epoch.index !== currentHeight) {
      return {
        success: false,
        error: `Stale epoch index: expected ${currentHeight}, got ${epoch.index}`,
      };
    }

    const updatedNode: TimeNodeSummary = {
      nodeId,
      publicKey: epoch.publicKey,
      sigType: epoch.sigType,
      beneficiary: epoch.beneficiary,
      label: latest?.label,
      height: currentHeight + 1,
      mintedTime: (latest?.mintedTime ?? 0) + epoch.reward,
      lastEpochHash: epoch.epochHash,
      lastMintedAt: epoch.mintedAt,
      lastSeenAt: now,
      createdAt: latest?.createdAt ?? now,
    };

    await kvSet(`st_time_node:${nodeId}`, updatedNode);

    const nodeEpochs = await getTimeNodeEpochs(nodeId);
    nodeEpochs.push(epoch);
    if (nodeEpochs.length > 100) {
      nodeEpochs.splice(0, nodeEpochs.length - 100);
    }
    await kvSet(`st_time_node_epochs:${nodeId}`, nodeEpochs);

    if (epoch.beneficiary) {
      const prevBal = await getBeneficiaryTimeBalance(epoch.beneficiary);
      await kvSet(`st_time_beneficiary:${epoch.beneficiary}`, prevBal + epoch.reward);
    }

    const ledger = await getNetworkLedger();
    ledger.totalMintedTime += epoch.reward;
    ledger.totalEpochs += 1;
    if (!ledger.nodeIds.includes(nodeId)) {
      ledger.nodeIds.push(nodeId);
    }
    ledger.recentEpochs.unshift({
      nodeId,
      beneficiary: epoch.beneficiary,
      index: epoch.index,
      epochHash: epoch.epochHash,
      reward: epoch.reward,
      mintedAt: epoch.mintedAt,
    });
    if (ledger.recentEpochs.length > 50) {
      ledger.recentEpochs.length = 50;
    }
    await kvSet(NETWORK_KEY, ledger);

    return { success: true, node: updatedNode, epoch };
  } finally {
    if (process.env.KV_URL) {
      try {
        if ((await kv.get<string>(lockKey)) === lockToken) {
          await kv.del(lockKey);
        }
      } catch {
        // Lock expires via TTL
      }
    }
  }
}

export async function getTimeNetworkStats(): Promise<TimeNetworkStats> {
  const ledger = await getNetworkLedger();
  const now = Date.now();

  const nodeSummaries = await Promise.all(
    ledger.nodeIds.slice(-100).map((id) => getTimeNode(id))
  );
  const validNodes = nodeSummaries.filter((n): n is TimeNodeSummary => n !== null);

  const activeNodes = validNodes.filter(
    (n) => now - n.lastSeenAt <= TIME_NODE_ONLINE_TTL_MS
  ).length;

  const topNodes = [...validNodes]
    .sort((a, b) => b.mintedTime - a.mintedTime || b.lastSeenAt - a.lastSeenAt)
    .slice(0, 12)
    .map((n) => ({
      nodeId: n.nodeId,
      beneficiary: n.beneficiary,
      height: n.height,
      mintedTime: n.mintedTime,
      lastSeenAt: n.lastSeenAt,
    }));

  return {
    totalMintedTime: ledger.totalMintedTime,
    totalEpochs: ledger.totalEpochs,
    totalNodes: ledger.nodeIds.length,
    activeNodes,
    epochSeconds: TIME_EPOCH_SECONDS,
    rewardPerEpoch: TIME_REWARD_PER_EPOCH,
    recentEpochs: ledger.recentEpochs.slice(0, 20),
    topNodes,
  };
}
