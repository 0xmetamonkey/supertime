#!/usr/bin/env node
/**
 * Supertime $TIME Minting Node (Standalone CLI Daemon)
 *
 * Zero external dependencies — runs on any Node.js 18+ runtime.
 * Generates a self-custody Ed25519 identity, runs a sequential Proof-of-Time
 * hash-chain each 60-second epoch, signs every minted $TIME block, and
 * optionally anchors epochs to a Supertime relay (/api/st/node).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const PROTOCOL_VERSION = 1;
const EPOCH_SECONDS = 60;
const EPOCH_MS = EPOCH_SECONDS * 1000;
const DEFAULT_ITERATIONS = 5_000;
const REWARD_PER_EPOCH = 1;
const GENESIS_PREV_HASH =
  '0000000000000000000000000000000000000000000000000000000000000000';
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

function sha256Hex(input) {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function normalizeBeneficiary(raw) {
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

function deriveNodeId(publicKey) {
  return `st_node_${sha256Hex(publicKey.trim().toLowerCase()).slice(0, 16)}`;
}

function computeSeedHash({ version, nodeId, index, prevHash, startedAt, beneficiary }) {
  return sha256Hex(
    [
      version,
      nodeId,
      index,
      prevHash.toLowerCase(),
      startedAt,
      beneficiary ?? '',
    ].join('|')
  );
}

function computeWorkProof(seedHash, iterations) {
  let current = seedHash.toLowerCase();
  for (let i = 0; i < iterations; i += 1) {
    current = sha256Hex(current);
  }
  return current;
}

function computeEpochHash(epoch) {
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

function formatEpochSignPayload(epochHash) {
  return `supertime:time-node:v1:${epochHash.toLowerCase()}`;
}

function parseArgs(argv) {
  const args = {
    dataDir: process.env.SUPERTIME_NODE_DIR || path.join(os.homedir(), '.supertime-node'),
    beneficiary: process.env.SUPERTIME_BENEFICIARY || null,
    relay: process.env.SUPERTIME_RELAY_URL || null,
    label: process.env.SUPERTIME_NODE_LABEL || null,
    rpcPort: null,
    status: false,
    verify: false,
    once: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--help' || token === '-h') args.help = true;
    else if (token === '--status') args.status = true;
    else if (token === '--verify') args.verify = true;
    else if (token === '--once') args.once = true;
    else if (token === '--data-dir' && argv[i + 1]) args.dataDir = path.resolve(argv[++i]);
    else if (token === '--beneficiary' && argv[i + 1]) args.beneficiary = argv[++i];
    else if (token === '--relay' && argv[i + 1]) args.relay = argv[++i].replace(/\/+$/, '');
    else if (token === '--label' && argv[i + 1]) args.label = argv[++i];
    else if (token === '--rpc-port' && argv[i + 1]) args.rpcPort = Number(argv[++i]);
  }
  return args;
}

function printHelp() {
  console.log(`
Supertime $TIME Minting Node (v${PROTOCOL_VERSION})

Usage:
  node node/time-node.mjs [options]

Options:
  --beneficiary <handle.st|0x...>   Attribute minted $TIME to a .st name or EVM address
  --relay <url>                     Optional relay URL (e.g. https://supertime.wtf or http://localhost:3000)
  --data-dir <path>                 State directory (default: ~/.supertime-node)
  --label <name>                    Optional public label for this node
  --rpc-port <port>                 Expose read-only local status JSON on 127.0.0.1:<port>
  --status                          Print current local node ledger summary and exit
  --verify                          Cryptographically verify every epoch in local ledger.json
  --once                            Mint a single 60s epoch and exit
  -h, --help                        Show this help message
`);
}

function loadOrCreateIdentity(dataDir, beneficiaryInput) {
  fs.mkdirSync(dataDir, { recursive: true });
  const idPath = path.join(dataDir, 'identity.json');
  const parsedBeneficiary = beneficiaryInput ? normalizeBeneficiary(beneficiaryInput) : null;

  if (beneficiaryInput && !parsedBeneficiary) {
    throw new Error(`Invalid beneficiary "${beneficiaryInput}". Expected handle.st or 0x address.`);
  }

  if (fs.existsSync(idPath)) {
    const existing = JSON.parse(fs.readFileSync(idPath, 'utf8'));
    if (parsedBeneficiary && parsedBeneficiary !== existing.beneficiary) {
      existing.beneficiary = parsedBeneficiary;
      fs.writeFileSync(idPath, JSON.stringify(existing, null, 2), { mode: 0o600 });
    }
    return existing;
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const spkiDer = publicKey.export({ type: 'spki', format: 'der' });
  const rawPubHex = spkiDer.subarray(12).toString('hex');
  const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const nodeId = deriveNodeId(rawPubHex);

  const identity = {
    version: PROTOCOL_VERSION,
    nodeId,
    sigType: 'ed25519',
    publicKey: rawPubHex,
    privateKeyPem,
    beneficiary: parsedBeneficiary,
    createdAt: Date.now(),
  };

  fs.writeFileSync(idPath, JSON.stringify(identity, null, 2), { mode: 0o600 });
  return identity;
}

function loadOrCreateLedger(dataDir, nodeId) {
  const ledgerPath = path.join(dataDir, 'ledger.json');
  if (fs.existsSync(ledgerPath)) {
    return JSON.parse(fs.readFileSync(ledgerPath, 'utf8'));
  }
  const initial = {
    version: PROTOCOL_VERSION,
    nodeId,
    height: 0,
    mintedTime: 0,
    lastEpochHash: GENESIS_PREV_HASH,
    epochs: [],
  };
  fs.writeFileSync(ledgerPath, JSON.stringify(initial, null, 2));
  return initial;
}

function saveLedger(dataDir, ledger) {
  const ledgerPath = path.join(dataDir, 'ledger.json');
  fs.writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2));
}

function verifyLedger(ledger) {
  let prevHash = GENESIS_PREV_HASH;
  let prevMintedAt = null;

  for (let i = 0; i < ledger.epochs.length; i += 1) {
    const epoch = ledger.epochs[i];
    if (epoch.index !== i) {
      return { ok: false, error: `Epoch ${i} has unexpected index ${epoch.index}` };
    }
    if (epoch.prevHash !== prevHash) {
      return { ok: false, error: `Epoch ${i} prevHash mismatch` };
    }
    if (epoch.mintedAt - epoch.startedAt < 58_000) {
      return { ok: false, error: `Epoch ${i} elapsed duration too short` };
    }
    if (prevMintedAt !== null && epoch.mintedAt - prevMintedAt < 58_000) {
      return { ok: false, error: `Epoch ${i} minted too soon after epoch ${i - 1}` };
    }

    const expectedSeed = computeSeedHash(epoch);
    if (epoch.seedHash !== expectedSeed) {
      return { ok: false, error: `Epoch ${i} seedHash mismatch` };
    }
    const expectedWork = computeWorkProof(expectedSeed, epoch.iterations);
    if (epoch.workProof !== expectedWork) {
      return { ok: false, error: `Epoch ${i} workProof mismatch` };
    }
    const expectedHash = computeEpochHash(epoch);
    if (epoch.epochHash !== expectedHash) {
      return { ok: false, error: `Epoch ${i} epochHash mismatch` };
    }

    const spki = Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(epoch.publicKey, 'hex')]);
    const pubKey = crypto.createPublicKey({ key: spki, format: 'der', type: 'spki' });
    const sigOk = crypto.verify(
      null,
      Buffer.from(formatEpochSignPayload(epoch.epochHash), 'utf8'),
      pubKey,
      Buffer.from(epoch.signature, 'hex')
    );
    if (!sigOk) {
      return { ok: false, error: `Epoch ${i} signature invalid` };
    }

    prevHash = epoch.epochHash;
    prevMintedAt = epoch.mintedAt;
  }

  return { ok: true, count: ledger.epochs.length, mintedTime: ledger.mintedTime };
}

async function postRelay(relayUrl, body) {
  if (!relayUrl) return null;
  try {
    const res = await fetch(`${relayUrl}/api/st/node`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || `HTTP ${res.status}` };
    }
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function buildAndSignEpoch(identity, ledger, startedAt, mintedAt) {
  const index = ledger.height;
  const prevHash = ledger.lastEpochHash;
  const seedHash = computeSeedHash({
    version: PROTOCOL_VERSION,
    nodeId: identity.nodeId,
    index,
    prevHash,
    startedAt,
    beneficiary: identity.beneficiary ?? null,
  });
  const workProof = computeWorkProof(seedHash, DEFAULT_ITERATIONS);

  const unsigned = {
    version: PROTOCOL_VERSION,
    nodeId: identity.nodeId,
    publicKey: identity.publicKey,
    sigType: 'ed25519',
    beneficiary: identity.beneficiary ?? null,
    index,
    prevHash,
    startedAt,
    mintedAt,
    iterations: DEFAULT_ITERATIONS,
    seedHash,
    workProof,
    reward: REWARD_PER_EPOCH,
  };

  const epochHash = computeEpochHash(unsigned);
  const privKey = crypto.createPrivateKey(identity.privateKeyPem);
  const signature = crypto
    .sign(null, Buffer.from(formatEpochSignPayload(epochHash), 'utf8'), privKey)
    .toString('hex');

  return {
    ...unsigned,
    epochHash,
    signature,
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  const identity = loadOrCreateIdentity(args.dataDir, args.beneficiary);
  const ledger = loadOrCreateLedger(args.dataDir, identity.nodeId);

  if (args.status) {
    console.log(
      JSON.stringify(
        {
          nodeId: identity.nodeId,
          publicKey: identity.publicKey,
          beneficiary: identity.beneficiary,
          height: ledger.height,
          mintedTime: ledger.mintedTime,
          lastEpochHash: ledger.lastEpochHash,
          dataDir: args.dataDir,
        },
        null,
        2
      )
    );
    return;
  }

  if (args.verify) {
    const result = verifyLedger(ledger);
    if (!result.ok) {
      console.error(`[verify] FAILED: ${result.error}`);
      process.exit(1);
    }
    console.log(
      `[verify] OK — ${result.count} epochs verified, ${result.mintedTime} $TIME minted by ${identity.nodeId}`
    );
    return;
  }

  let running = true;
  let rpcServer = null;

  const shutdown = () => {
    running = false;
    if (rpcServer) {
      rpcServer.close();
    }
    console.log(`\n[time-node] Stopped cleanly. Total minted: ${ledger.mintedTime} $TIME`);
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  if (args.rpcPort && Number.isInteger(args.rpcPort)) {
    rpcServer = http.createServer((req, res) => {
      if (req.url === '/status' || req.url === '/') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            nodeId: identity.nodeId,
            beneficiary: identity.beneficiary,
            height: ledger.height,
            mintedTime: ledger.mintedTime,
            lastEpochHash: ledger.lastEpochHash,
          })
        );
        return;
      }
      res.writeHead(404);
      res.end('Not found');
    });
    rpcServer.listen(args.rpcPort, '127.0.0.1', () => {
      console.log(`[time-node] Local status RPC listening at http://127.0.0.1:${args.rpcPort}/status`);
    });
  }

  console.log('──────────────────────────────────────────────────────────');
  console.log(`  supertime $TIME node · v${PROTOCOL_VERSION}`);
  console.log(`  node id     : ${identity.nodeId}`);
  console.log(`  beneficiary : ${identity.beneficiary || '(unbound — local key only)'}`);
  console.log(`  data dir    : ${args.dataDir}`);
  console.log(`  chain tip   : height ${ledger.height} · ${ledger.mintedTime} $TIME`);
  if (args.relay) {
    console.log(`  relay       : ${args.relay}`);
  } else {
    console.log('  relay       : offline / local sovereign ledger');
  }
  console.log('──────────────────────────────────────────────────────────');

  if (args.relay) {
    const hb = await postRelay(args.relay, {
      action: 'heartbeat',
      publicKey: identity.publicKey,
      sigType: 'ed25519',
      beneficiary: identity.beneficiary,
      label: args.label,
    });
    if (hb?.ok) {
      console.log(`[relay] Heartbeat acknowledged (relay height: ${hb.data.node.height})`);
      if (ledger.epochs.length === 0 && hb.data.node.height > 0) {
        ledger.height = hb.data.node.height;
        ledger.mintedTime = hb.data.node.mintedTime;
        ledger.lastEpochHash = hb.data.node.lastEpochHash;
        saveLedger(args.dataDir, ledger);
      }
    } else if (hb) {
      console.warn(`[relay] Heartbeat skipped (${hb.error}) — continuing locally`);
    }
  }

  while (running) {
    const startedAt = Date.now();
    console.log(`[epoch #${ledger.height}] Accumulating ${EPOCH_SECONDS}s of presence...`);

    const stepMs = 10_000;
    while (running && Date.now() - startedAt < EPOCH_MS) {
      const remaining = EPOCH_MS - (Date.now() - startedAt);
      await sleep(Math.min(stepMs, Math.max(250, remaining)));
    }
    if (!running) break;

    const mintedAt = Date.now();
    const epoch = buildAndSignEpoch(identity, ledger, startedAt, mintedAt);

    ledger.epochs.push(epoch);
    ledger.height += 1;
    ledger.mintedTime += epoch.reward;
    ledger.lastEpochHash = epoch.epochHash;
    saveLedger(args.dataDir, ledger);

    let relayTag = 'local';
    if (args.relay) {
      const synced = await postRelay(args.relay, { action: 'mint', epoch });
      relayTag = synced?.ok ? 'anchored' : `local (${synced?.error || 'relay unreachable'})`;
    }

    console.log(
      `[minted] +${epoch.reward} $TIME · epoch #${epoch.index} · hash ${epoch.epochHash.slice(0, 12)}… · total ${ledger.mintedTime} $TIME [${relayTag}]`
    );

    if (args.once) break;
  }
}

main().catch((err) => {
  console.error('[time-node] Fatal error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
