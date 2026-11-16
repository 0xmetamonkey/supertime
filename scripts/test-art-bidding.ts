import {
  getArtPiecesForArtist,
  placeArtBid,
  contributeToCollectiveSyndicate,
  acceptArtBid,
} from '../app/lib/art';

async function runTests() {
  console.log('🧪 Starting Art Bidding & Collective Syndicate Tests...\n');

  const testArtist = 'testartist_' + Date.now();
  const artistEmail = `${testArtist}@supertime.test`;

  // 1. Fetch default pieces
  console.log('1. Testing getArtPiecesForArtist (Default seeding)...');
  const pieces = await getArtPiecesForArtist(testArtist);
  console.log(`   Found ${pieces.length} pieces for @${testArtist}`);
  if (pieces.length !== 3) {
    throw new Error(`Expected 3 initial demo pieces, got ${pieces.length}`);
  }
  console.log('   ✅ Default pieces loaded successfully.\n');

  const biddablePiece = pieces.find((p) => p.isBiddable && p.status !== 'sold');
  if (!biddablePiece) throw new Error('No biddable piece found');

  console.log(`2. Testing Solo Bidding on "${biddablePiece.title}"...`);
  console.log(`   Current highest bid: ₹${biddablePiece.currentHighestBid}`);

  // 2a. Attempt invalid low bid
  const lowBidResult = await placeArtBid(biddablePiece.id, testArtist, {
    amount: biddablePiece.currentHighestBid - 100,
    bidderName: 'Low Baller',
    bidderEmail: 'low@test.com',
  });
  if (lowBidResult.success) {
    throw new Error('Bid below minimum should have failed!');
  }
  console.log(`   ✅ Correctly rejected invalid low bid: "${lowBidResult.error}"`);

  // 2b. Place valid bid
  const validAmount = biddablePiece.currentHighestBid + biddablePiece.minBidIncrement + 500;
  const bidResult = await placeArtBid(biddablePiece.id, testArtist, {
    amount: validAmount,
    bidderName: 'Satoshi Patron',
    bidderEmail: 'satoshi@test.com',
    bidderUsername: 'satoshi',
    note: 'Genesis bid for this masterwork',
  });

  if (!bidResult.success) {
    throw new Error(`Valid bid failed: ${bidResult.error}`);
  }
  if (bidResult.piece.currentHighestBid !== validAmount) {
    throw new Error(`Expected currentHighestBid to be ${validAmount}, got ${bidResult.piece.currentHighestBid}`);
  }
  if (bidResult.piece.highestBidder?.name !== 'Satoshi Patron') {
    throw new Error('Highest bidder not updated properly');
  }
  console.log(`   ✅ Placed top bid of ₹${validAmount} by ${bidResult.piece.highestBidder?.name}\n`);

  // 3. Testing Collective Syndicate Pooling
  const collectivePiece = pieces.find((p) => p.allowCollectiveBuy && p.collectiveStatus === 'funding');
  if (!collectivePiece) throw new Error('No collective piece found');

  console.log(`3. Testing Collective Syndicate on "${collectivePiece.title}"...`);
  console.log(`   Target: ₹${collectivePiece.collectiveTargetPrice}, Raised so far: ₹${collectivePiece.collectiveTotalRaised}`);

  const remaining = collectivePiece.collectiveTargetPrice - collectivePiece.collectiveTotalRaised;
  const partialContribution = Math.min(1000, remaining - 500);

  const contrib1 = await contributeToCollectiveSyndicate(collectivePiece.id, testArtist, {
    amount: partialContribution,
    backerName: 'Alice Co-Owner',
    backerEmail: 'alice@test.com',
    message: 'Pooling in with the art community!',
  });

  if (!contrib1.success) {
    throw new Error(`Contribution failed: ${contrib1.error}`);
  }
  console.log(`   ✅ Added partial contribution of ₹${partialContribution}. Total now: ₹${contrib1.piece.collectiveTotalRaised}`);
  const aliceBacker = contrib1.piece.collectiveBackers.find((b) => b.email === 'alice@test.com');
  console.log(`   ✅ Alice secured ${aliceBacker?.sharePercentage}% fractional co-ownership.`);

  // 4. Complete the collective pool to 100%
  console.log('\n4. Testing Full Collective Goal Completion...');
  const finalNeeded = contrib1.piece.collectiveTargetPrice - contrib1.piece.collectiveTotalRaised;
  const contrib2 = await contributeToCollectiveSyndicate(collectivePiece.id, testArtist, {
    amount: finalNeeded,
    backerName: 'Bob Co-Owner',
    backerEmail: 'bob@test.com',
    message: 'Closing out the pool to win the piece!',
  });

  if (!contrib2.success) {
    throw new Error(`Final contribution failed: ${contrib2.error}`);
  }
  if (!contrib2.isFundedNow) {
    throw new Error('Expected piece to be funded now!');
  }
  if (contrib2.piece.collectiveStatus !== 'funded' || contrib2.piece.status !== 'funded') {
    throw new Error(`Expected collectiveStatus to be 'funded', got ${contrib2.piece.collectiveStatus}`);
  }
  console.log(`   ✅ Pool reached 100%! Status is now "${contrib2.piece.collectiveStatus}". Co-owners count: ${contrib2.piece.collectiveBackersCount}`);

  // 5. Artist Accepts Top Bid on solo auction
  console.log('\n5. Testing Artist Accepting Winning Bid...');
  const updatedBiddable = await placeArtBid(biddablePiece.id, testArtist, {
    amount: validAmount + 1000,
    bidderName: 'Collector King',
    bidderEmail: 'king@test.com',
  });

  const acceptResult = await acceptArtBid(biddablePiece.id, testArtist, biddablePiece.artistEmail);
  if (!acceptResult.success) {
    throw new Error(`Accept bid failed: ${acceptResult.error}`);
  }
  if (acceptResult.piece.bidStatus !== 'accepted' || acceptResult.piece.status !== 'sold') {
    throw new Error(`Expected piece status to be 'sold', got ${acceptResult.piece.status}`);
  }
  console.log(`   ✅ Artist accepted winning bid of ₹${acceptResult.piece.winningBid?.amount}. Status: ${acceptResult.piece.status}`);

  console.log('\n🎉 ALL TESTS PASSED SUCCESSFULLY! 🚀');
}

runTests().catch((err) => {
  console.error('\n❌ Test failed:', err);
  process.exit(1);
});
