/**
 * Referral Program Automated Test Suite (Step 5)
 *
 * Tests all edge cases without needing live Redis (uses the in-memory store):
 * 1. Every user gets ONE unique referral code (idempotent)
 * 2. Different users get different codes
 * 3. Valid referral code saves who referred whom and updates invitedCount
 * 4. Self-referral is blocked
 * 5. A user can be referred only ONCE (second code is rejected)
 * 6. Same referral is never saved twice
 * 7. Invalid or unknown codes are ignored safely with no crash
 */

import assert from 'assert';
import {
  getOrCreateReferralCode,
  getReferralStats,
  applyReferralCode,
  normalizeReferralCode,
} from '../app/lib/referral';

async function runTests() {
  // Ensure tests run against the in-memory store rather than modifying live KV
  delete process.env.KV_URL;

  console.log('🧪 Starting Referral Program Test Suite...\n');

  // 1. One unique code per user
  console.log('Test 1: One unique referral code per user');
  const aliceCode1 = await getOrCreateReferralCode('Alice@Example.com');
  const aliceCode2 = await getOrCreateReferralCode('alice@example.com');
  assert(aliceCode1.length >= 5, 'Code should be at least 5 characters');
  assert.strictEqual(aliceCode1, aliceCode2, 'Same user must always get the exact same code');
  console.log('  ✅ Passed:', aliceCode1);

  // 2. Different users get different codes
  console.log('\nTest 2: Different users get different codes');
  const bobCode = await getOrCreateReferralCode('bob@example.com');
  assert.notStrictEqual(aliceCode1, bobCode, 'Different users must get different codes');
  console.log('  ✅ Passed:', bobCode);

  // 3. Valid referral saves who referred whom
  console.log('\nTest 3: Valid referral code records friend signup');
  const validResult = await applyReferralCode('charlie@example.com', aliceCode1.toLowerCase());
  assert.strictEqual(validResult.applied, true, 'Valid referral should succeed');
  if (validResult.applied) {
    assert.strictEqual(validResult.record.referrerEmail, 'alice@example.com');
    assert.strictEqual(validResult.record.code, aliceCode1);
  }
  const aliceStatsAfter1 = await getReferralStats('alice@example.com');
  assert.strictEqual(aliceStatsAfter1.invitedCount, 1, 'Alice invitedCount should be 1');
  console.log('  ✅ Passed: invitedCount =', aliceStatsAfter1.invitedCount);

  // 4. Self-referral is blocked
  console.log('\nTest 4: Self-referral is blocked');
  const selfResult = await applyReferralCode('alice@example.com', aliceCode1);
  assert.deepStrictEqual(selfResult, { applied: false, reason: 'self_referral' });
  console.log('  ✅ Passed: self-referral rejected');

  // 5. User can only be referred once
  console.log('\nTest 5: User can only be referred once');
  const secondResult = await applyReferralCode('charlie@example.com', bobCode);
  assert.deepStrictEqual(secondResult, { applied: false, reason: 'already_referred' });
  const bobStats = await getReferralStats('bob@example.com');
  assert.strictEqual(bobStats.invitedCount, 0, 'Bob invitedCount must remain 0');
  console.log('  ✅ Passed: second referral blocked');

  // 6. Same referral is never saved twice
  console.log('\nTest 6: Same referral is never saved twice');
  const duplicateResult = await applyReferralCode('charlie@example.com', aliceCode1);
  assert.deepStrictEqual(duplicateResult, { applied: false, reason: 'already_referred' });
  const aliceStatsAfterDup = await getReferralStats('alice@example.com');
  assert.strictEqual(aliceStatsAfterDup.invitedCount, 1, 'Alice invitedCount must still be 1');
  console.log('  ✅ Passed: duplicate prevented');

  // 7. Invalid or unknown codes are ignored safely
  console.log('\nTest 7: Invalid or unknown codes are ignored safely');
  assert.strictEqual(normalizeReferralCode('  madhu-123! '), 'MADHU123');
  const emptyResult = await applyReferralCode('dave@example.com', '');
  assert.deepStrictEqual(emptyResult, { applied: false, reason: 'invalid_code' });
  const garbageResult = await applyReferralCode('dave@example.com', '!!!@@@');
  assert.deepStrictEqual(garbageResult, { applied: false, reason: 'invalid_code' });
  const unknownResult = await applyReferralCode('dave@example.com', 'UNKNOWN999');
  assert.deepStrictEqual(unknownResult, { applied: false, reason: 'invalid_code' });
  console.log('  ✅ Passed: invalid/unknown codes ignored safely');

  console.log('\n🎉 All 7 referral tests passed!');
}

runTests().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
