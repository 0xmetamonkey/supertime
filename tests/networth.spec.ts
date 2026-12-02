import { test, expect } from '@playwright/test';
import { calculateNetWorth, computeFaithMetrics, formatCurrencyValue } from '../app/lib/networth';

test.describe('Creative Net Worth & Artwork Valuation Engine', () => {
  test('faith metrics scale smoothly with believer count', () => {
    const zeroBelievers = computeFaithMetrics(0);
    expect(zeroBelievers.level).toBe(1);
    expect(zeroBelievers.faithMultiplier).toBe(1.0);

    const conviction = computeFaithMetrics(10);
    expect(conviction.level).toBe(2);
    expect(conviction.faithMultiplier).toBeGreaterThan(1.2);

    const ascent = computeFaithMetrics(30);
    expect(ascent.level).toBe(3);
    expect(ascent.faithMultiplier).toBeGreaterThan(2.0);

    const transcendent = computeFaithMetrics(200);
    expect(transcendent.level).toBe(5);
    expect(transcendent.faithMultiplier).toBeGreaterThan(3.0);
  });

  test('artwork present market value scales directly with faith level', () => {
    const baseArtworks = [
      { id: 'art_1', name: 'Master Recording Genesis', price: 2000, type: 'recording' },
      { id: 'art_2', name: 'Digital Architecture', price: 1000, type: 'digital' },
    ];

    const lowFaithValuation = calculateNetWorth({
      username: 'testcreator',
      believersCount: 2,
      rawProducts: baseArtworks,
    });

    const highFaithValuation = calculateNetWorth({
      username: 'testcreator',
      believersCount: 100,
      rawProducts: baseArtworks,
    });

    // Artworks present market value must be significantly higher with more faith
    expect(highFaithValuation.totalArtworksPresentValueInr).toBeGreaterThan(
      lowFaithValuation.totalArtworksPresentValueInr * 1.5
    );

    // Total net worth must appreciate with faith
    expect(highFaithValuation.totalNetWorthInr).toBeGreaterThan(lowFaithValuation.totalNetWorthInr);
  });

  test('multi-currency conversions are correctly computed and formatted', () => {
    const result = calculateNetWorth({
      username: 'aman',
      believersCount: 50,
      rawProducts: [{ id: '1', name: 'Aman Master Track', price: 5000, type: 'recording' }],
      liquidBalanceInr: 25000,
      withdrawableInr: 10000,
    });

    // Validates that all 9 currencies have positive values and valid strings
    const expectedCurrencies = ['INR', 'USD', 'EUR', 'GBP', 'JPY', 'BTC', 'ETH', 'SOL', 'TIME'] as const;

    for (const code of expectedCurrencies) {
      expect(result.convertedNetWorth[code]).toBeGreaterThan(0);
      expect(typeof result.formattedNetWorth[code]).toBe('string');
      expect(result.formattedNetWorth[code].length).toBeGreaterThan(0);
    }

    // Verify USD and BTC formatting contains appropriate symbols
    expect(result.formattedNetWorth.USD).toContain('$');
    expect(result.formattedNetWorth.BTC).toContain('₿');
    expect(result.formattedNetWorth.TIME).toContain('⚡');
  });

  test('generates genesis creative assets if creator has zero listed products', () => {
    const result = calculateNetWorth({
      username: 'newartist',
      believersCount: 5,
      rawProducts: [],
    });

    expect(result.artworks.length).toBeGreaterThan(0);
    expect(result.totalArtworksPresentValueInr).toBeGreaterThan(0);
    expect(result.artworks[0].rarity).toBe('Genesis');
  });
});
