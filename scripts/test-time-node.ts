import assert from 'assert';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import {
  TIME_DEFAULT_ITERATIONS,
  TIME_GENESIS_PREV_HASH,
  TIME_NODE_VERSION,
  TIME_REWARD_PER_EPOCH,
  TimeEpochPayload,
  computeEpochHash,
  computeSeedHash,
  computeWorkProof,
  deriveNodeId,
  formatEpochSignPayload,
  getBeneficiaryTimeBalance,
  getTimeNetworkStats,
  normalizeSTName,
  submitTimeEpoch,
} from '../app/lib/protocol';

const ED25519_SPKI_PREFIX_LEN = 12;

async function runTests() {
  console.log('🧪 Starting $TIME Node Protocol Test Suite...\n');

  // 1. Reserved names check
  assert.strictEqual(normalizeSTName('time-node').isValid, false);
  assert.strictEqual(normalizeSTName('node').isValid, false);
  assert.strictEqual(normalizeSTName('time').isValid, false);
  console.log('Test 1 ✅ Reserved node route names blocked');

  // 2. EIP-191 browser-style node minting + beneficiary credit
  const account = privateKeyToAccount(generatePrivateKey());
  const evmNodeId = deriveNodeId(account.address);
  const startedAt0 = Date.now() - 61_000;
  const mintedAt0 = Date.now();
  const seed0 = computeSeedHash({
    version: TIME_NODE_VERSION,
    nodeId: evmNodeId,
    index: 0,
    prevHash: TIME_GENESIS_PREV_HASH,
    startedAt: startedAt0,
    beneficiary: 'aman.st',
  });
  const work0 = computeWorkProof(seed0, TIME_DEFAULT_ITERATIONS);
  const unsigned0 = {
    version: TIME_NODE_VERSION,
    nodeId: evmNodeId,
    publicKey: account.address,
    sigType: 'eip191' as const,
    beneficiary: 'aman.st',
    index: 0,
    prevHash: TIME_GENESIS_PREV_HASH,
    startedAt: startedAt0,
    mintedAt: mintedAt0,
    iterations: TIME_DEFAULT_ITERATIONS,
    seedHash: seed0,
    workProof: work0,
    reward: TIME_REWARD_PER_EPOCH,
  };
  const hash0 = computeEpochHash(unsigned0);
  const sig0 = await account.signMessage({ message: formatEpochSignPayload(hash0) });
  const epoch0: TimeEpochPayload = { ...unsigned0, epochHash: hash0, signature: sig0 };

  const res0 = await submitTimeEpoch(epoch0);
  assert.strictEqual(res0.success, true, `Expected EIP-191 epoch0 success: ${!res0.success && res0.error}`);
  assert.strictEqual(res0.node.mintedTime, 1);
  assert.strictEqual(await getBeneficiaryTimeBalance('aman.st'), 1);
  console.log('Test 2 ✅ EIP-191 genesis epoch minted +1 $TIME to aman.st');

  // 3. Reject too-fast epoch (< 58s elapsed)
  const fastStarted = Date.now() - 5_000;
  const fastMinted = Date.now();
  const fastSeed = computeSeedHash({
    version: TIME_NODE_VERSION,
    nodeId: evmNodeId,
    index: 1,
    prevHash: hash0,
    startedAt: fastStarted,
    beneficiary: 'aman.st',
  });
  const fastWork = computeWorkProof(fastSeed, TIME_DEFAULT_ITERATIONS);
  const fastUnsigned = {
    version: TIME_NODE_VERSION,
    nodeId: evmNodeId,
    publicKey: account.address,
    sigType: 'eip191' as const,
    beneficiary: 'aman.st',
    index: 1,
    prevHash: hash0,
    startedAt: fastStarted,
    mintedAt: fastMinted,
    iterations: TIME_DEFAULT_ITERATIONS,
    seedHash: fastSeed,
    workProof: fastWork,
    reward: TIME_REWARD_PER_EPOCH,
  };
  const fastHash = computeEpochHash(fastUnsigned);
  const fastSig = await account.signMessage({ message: formatEpochSignPayload(fastHash) });
  const fastRes = await submitTimeEpoch({ ...fastUnsigned, epochHash: fastHash, signature: fastSig });
  assert.strictEqual(fastRes.success, false, 'Fast epoch must be rejected');
  console.log('Test 3 ✅ Rejected fast-minted epoch');

  // 4. Reject forged signature / tampered workProof
  const tamperedRes = await submitTimeEpoch({
    ...epoch0,
    workProof: '0'.repeat(64),
  });
  assert.strictEqual(tamperedRes.success, false);
  console.log('Test 4 ✅ Rejected tampered workProof / stale index');

  // 5. Ed25519 CLI-style chained minting (epoch 0 -> epoch 1)
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const rawPub = publicKey.export({ type: 'spki', format: 'der' }).subarray(ED25519_SPKI_PREFIX_LEN).toString('hex');
  const cliNodeId = deriveNodeId(rawPub);

  const buildCliEpoch = (index: number, prevHash: string, startedAt: number, mintedAt: number): TimeEpochPayload => {
    const seedHash = computeSeedHash({
      version: TIME_NODE_VERSION,
      nodeId: cliNodeId,
      index,
      prevHash,
      startedAt,
      beneficiary: null,
    });
    const workProof = computeWorkProof(seedHash, TIME_DEFAULT_ITERATIONS);
    const unsigned = {
      version: TIME_NODE_VERSION,
      nodeId: cliNodeId,
      publicKey: rawPub,
      sigType: 'ed25519' as const,
      beneficiary: null,
      index,
      prevHash,
      startedAt,
      mintedAt,
      iterations: TIME_DEFAULT_ITERATIONS,
      seedHash,
      workProof,
      reward: TIME_REWARD_PER_EPOCH,
    };
    const epochHash = computeEpochHash(unsigned);
    const signature = crypto
      .sign(null, Buffer.from(formatEpochSignPayload(epochHash), 'utf8'), privateKey)
      .toString('hex');
    return { ...unsigned, epochHash, signature };
  };

  const now = Date.now();
  const cli0 = buildCliEpoch(0, TIME_GENESIS_PREV_HASH, now - 130_000, now - 65_000);
  const cli1 = buildCliEpoch(1, cli0.epochHash, now - 64_000, now);

  const rCli0 = await submitTimeEpoch(cli0);
  assert.strictEqual(rCli0.success, true, `Expected Ed25519 epoch0 success: ${!rCli0.success && rCli0.error}`);
  const rCli1 = await submitTimeEpoch(cli1);
  assert.strictEqual(rCli1.success, true, `Expected Ed25519 epoch1 success: ${!rCli1.success && rCli1.error}`);
  assert.strictEqual(rCli1.node.height, 2);
  assert.strictEqual(rCli1.node.mintedTime, 2);
  console.log('Test 5 ✅ Ed25519 CLI node chained 2 epochs (+2 $TIME)');

  // 6. Network stats check
  const stats = await getTimeNetworkStats();
  assert.strictEqual(stats.totalMintedTime, 3);
  assert.strictEqual(stats.totalEpochs, 3);
  assert.strictEqual(stats.totalNodes, 2);
  console.log('Test 6 ✅ Network ledger stats aggregated:', stats.totalMintedTime, '$TIME across', stats.totalNodes, 'nodes');

  // 7. Standalone CLI smoke test (--status & --verify in temp dir)
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-time-node-'));
  try {
    const statusOut = execFileSync(
      process.execPath,
      ['node/time-node.mjs', '--data-dir', tmpDir, '--beneficiary', 'tester.st', '--status'],
      { encoding: 'utf8' }
    );
    const parsed = JSON.parse(statusOut);
    assert(parsed.nodeId.startsWith('st_node_'));
    assert.strictEqual(parsed.beneficiary, 'tester.st');
    assert.strictEqual(parsed.height, 0);

    const verifyOut = execFileSync(
      process.execPath,
      ['node/time-node.mjs', '--data-dir', tmpDir, '--verify'],
      { encoding: 'utf8' }
    );
    assert(verifyOut.includes('[verify] OK'));
    console.log('Test 7 ✅ Standalone CLI --status and --verify passed');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('\n🎉 ALL 7 $TIME NODE TESTS PASSED!\n');
}

runTests().catch((err) => {
  console.error('\n❌ $TIME Node test failed:', err);
  process.exit(1);
});
