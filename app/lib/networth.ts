/**
 * Supertime Net Worth & Creative Wealth Engine
 *
 * Implements the Time-as-Asset thesis:
 * Wealth is not arbitrary fiat — it is accumulated human creative craft condensed into
 * artworks and magnified by collective faith (believers, patrons, and conviction capital).
 *
 * Net Worth = Sum(Artworks Present Market Value) + Faith Capitalization Reserve + Liquid Treasury
 * Where:
 *   Artworks Present Market Value = Base Price * Faith Multiplier * Rarity Factor
 *   Faith Multiplier = f(Believers Count, Subscribers, Staked Presence)
 */

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'JPY' | 'BTC' | 'ETH' | 'SOL' | 'TIME';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  name: string;
  isCrypto: boolean;
  rateAgainstInr: number; // 1 Unit of Currency = X INR
  decimals: number;
}

// 2026 Live/Benchmark Exchange Rates (Base: INR)
export const SUPPORTED_CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', isCrypto: false, rateAgainstInr: 1, decimals: 0 },
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', isCrypto: false, rateAgainstInr: 88.5, decimals: 2 },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', isCrypto: false, rateAgainstInr: 95.2, decimals: 2 },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', isCrypto: false, rateAgainstInr: 112.5, decimals: 2 },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', isCrypto: false, rateAgainstInr: 0.58, decimals: 0 },
  BTC: { code: 'BTC', symbol: '₿', name: 'Bitcoin', isCrypto: true, rateAgainstInr: 8407500, decimals: 6 }, // ~$95k
  ETH: { code: 'ETH', symbol: 'Ξ', name: 'Ethereum', isCrypto: true, rateAgainstInr: 292050, decimals: 4 },  // ~$3.3k
  SOL: { code: 'SOL', symbol: '◎', name: 'Solana', isCrypto: true, rateAgainstInr: 16815, decimals: 3 },     // ~$190
  TIME: { code: 'TIME', symbol: '⚡', name: 'Supertime Protocol', isCrypto: true, rateAgainstInr: 100, decimals: 1 }, // 100 INR = 1 TIME unit
};

export interface FaithTier {
  level: number;
  title: string;
  minBelievers: number;
  badge: string;
  multiplierRange: string;
  color: string;
  quote: string;
}

export const FAITH_TIERS: FaithTier[] = [
  {
    level: 1,
    title: 'Genesis Spark',
    minBelievers: 0,
    badge: '🌱 Spark',
    multiplierRange: '1.0x - 1.25x',
    color: 'emerald',
    quote: 'The first spark of conviction. Every movement begins with one believer.',
  },
  {
    level: 2,
    title: 'Conviction',
    minBelievers: 5,
    badge: '🔥 Conviction',
    multiplierRange: '1.25x - 1.75x',
    color: 'blue',
    quote: 'Belief takes physical shape. Believers validate the craft.',
  },
  {
    level: 3,
    title: 'Ascent',
    minBelievers: 20,
    badge: '⚡ Ascent',
    multiplierRange: '1.75x - 2.5x',
    color: 'amber',
    quote: 'Compounded creative time breaks traditional financial gravity.',
  },
  {
    level: 4,
    title: 'Sovereign Icon',
    minBelievers: 50,
    badge: '👑 Sovereign',
    multiplierRange: '2.5x - 3.8x',
    color: 'purple',
    quote: 'Unshakeable network conviction. Artworks become sovereign cultural assets.',
  },
  {
    level: 5,
    title: 'Transcendent',
    minBelievers: 150,
    badge: '🌌 Transcendent',
    multiplierRange: '3.8x - 5.5x+',
    color: 'rose',
    quote: 'Living proof of the Time Ledger. Human craft valued above state paper.',
  },
];

export interface ArtworkValuation {
  id: string;
  name: string;
  description?: string;
  type: string;
  thumbnail?: string;
  basePriceInr: number;
  marketMultiplier: number;
  presentMarketValueInr: number;
  appreciationPercent: number;
  rarity: 'Genesis' | 'Masterpiece' | 'Limited' | 'Standard';
  convertedValues: Record<CurrencyCode, number>;
}

export interface FaithMetrics {
  level: number;
  title: string;
  badge: string;
  color: string;
  quote: string;
  believersCount: number;
  subscribersCount: number;
  faithMultiplier: number;
  faithScore: number;
  nextTierMinBelievers: number | null;
  progressToNextTier: number; // 0 to 100
}

export interface NetWorthCalculation {
  username: string;
  totalNetWorthInr: number;
  convertedNetWorth: Record<CurrencyCode, number>;
  formattedNetWorth: Record<CurrencyCode, string>;
  artworks: ArtworkValuation[];
  totalArtworksPresentValueInr: number;
  totalArtworksBaseValueInr: number;
  averageArtworkAppreciation: number;
  faith: FaithMetrics;
  faithCapitalizationInr: number;
  liquidTreasuryInr: number;
  accumulatedPresenceInr: number;
  exchangeRates: Record<CurrencyCode, number>;
  calculatedAt: string;
}

/**
 * Compute the Faith Multiplier and Tier based on Believer count and Patrons
 */
export function computeFaithMetrics(believersCount: number, subscribersCount: number = 0): FaithMetrics {
  const safeBelievers = Math.max(0, Math.floor(believersCount));
  const safeSubscribers = Math.max(0, Math.floor(subscribersCount));

  // Determine Tier
  let currentTier = FAITH_TIERS[0];
  let nextTier: FaithTier | null = FAITH_TIERS[1];

  for (let i = FAITH_TIERS.length - 1; i >= 0; i--) {
    if (safeBelievers >= FAITH_TIERS[i].minBelievers) {
      currentTier = FAITH_TIERS[i];
      nextTier = FAITH_TIERS[i + 1] || null;
      break;
    }
  }

  // Smooth logarithmic multiplier
  // 0 believers -> 1.0x
  // 5 believers -> ~1.4x
  // 20 believers -> ~2.0x
  // 50 believers -> ~2.8x
  // 150 believers -> ~3.9x
  // 500 believers -> ~5.2x
  const logFactor = Math.log(1 + safeBelievers * 0.8) / Math.log(1.8);
  const subscriberBonus = safeSubscribers * 0.15;
  const rawMultiplier = 1.0 + logFactor * 0.28 + subscriberBonus;
  const faithMultiplier = Number(Math.max(1.0, Math.min(6.5, rawMultiplier)).toFixed(2));

  // Progress to next tier
  let progressToNextTier = 100;
  if (nextTier) {
    const range = nextTier.minBelievers - currentTier.minBelievers;
    const current = safeBelievers - currentTier.minBelievers;
    progressToNextTier = Math.min(100, Math.max(0, Math.round((current / range) * 100)));
  }

  // Composite faith score
  const faithScore = Math.round(safeBelievers * 100 + safeSubscribers * 250 + faithMultiplier * 50);

  return {
    level: currentTier.level,
    title: currentTier.title,
    badge: currentTier.badge,
    color: currentTier.color,
    quote: currentTier.quote,
    believersCount: safeBelievers,
    subscribersCount: safeSubscribers,
    faithMultiplier,
    faithScore,
    nextTierMinBelievers: nextTier ? nextTier.minBelievers : null,
    progressToNextTier,
  };
}

/**
 * Formats a currency value appropriately
 */
export function formatCurrencyValue(amount: number, code: CurrencyCode): string {
  const cfg = SUPPORTED_CURRENCIES[code] || SUPPORTED_CURRENCIES.INR;

  if (cfg.isCrypto) {
    if (code === 'BTC') {
      return `${cfg.symbol} ${amount < 0.01 ? amount.toFixed(6) : amount.toFixed(4)}`;
    }
    if (code === 'ETH') {
      return `${cfg.symbol} ${amount.toFixed(3)}`;
    }
    if (code === 'SOL') {
      return `${cfg.symbol} ${amount.toFixed(2)}`;
    }
    if (code === 'TIME') {
      return `${amount.toLocaleString(undefined, { maximumFractionDigits: 1 })} ${cfg.symbol}`;
    }
  }

  // Fiat Formatting
  if (code === 'INR') {
    if (amount >= 10000000) {
      return `₹${(amount / 10000000).toFixed(2)} Cr`;
    }
    if (amount >= 100000) {
      return `₹${(amount / 100000).toFixed(2)} Lakh`;
    }
    return `₹${Math.round(amount).toLocaleString('en-IN')}`;
  }

  if (code === 'USD') {
    if (amount >= 1000000) {
      return `$${(amount / 1000000).toFixed(2)}M`;
    }
    if (amount >= 1000) {
      return `$${(amount / 1000).toFixed(1)}K`;
    }
    return `$${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  if (code === 'EUR') {
    return `€${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  if (code === 'GBP') {
    return `£${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  if (code === 'JPY') {
    return `¥${Math.round(amount).toLocaleString()}`;
  }

  return `${cfg.symbol} ${amount.toLocaleString()}`;
}

/**
 * Convert an INR amount to the target currency and format cleanly for UI display,
 * preserving enough precision for small transaction amounts (e.g., call rates or balances in crypto).
 */
export function formatInrInCurrency(amountInr: number, code: CurrencyCode): string {
  const cfg = SUPPORTED_CURRENCIES[code] || SUPPORTED_CURRENCIES.INR;
  const converted = amountInr / cfg.rateAgainstInr;

  if (code === 'BTC') {
    if (converted === 0) return `${cfg.symbol}0`;
    return `${cfg.symbol}${converted < 0.0001 ? converted.toFixed(7) : converted < 0.01 ? converted.toFixed(6) : converted.toFixed(4)}`;
  }
  if (code === 'ETH') {
    if (converted === 0) return `${cfg.symbol}0`;
    return `${cfg.symbol}${converted < 0.01 ? converted.toFixed(5) : converted.toFixed(3)}`;
  }
  if (code === 'SOL') {
    if (converted === 0) return `${cfg.symbol}0`;
    return `${cfg.symbol}${converted < 0.1 ? converted.toFixed(4) : converted.toFixed(2)}`;
  }

  return formatCurrencyValue(converted, code);
}

/**
 * Format the value of 1 Credit (= 1 INR base) in the user's selected display currency
 * with enough decimal precision that small fiat values (e.g. $0.011, £0.0089) don't round to 0.00.
 */
export function formatCreditUnitValue(code: CurrencyCode): string {
  const cfg = SUPPORTED_CURRENCIES[code] || SUPPORTED_CURRENCIES.INR;
  const converted = 1 / cfg.rateAgainstInr;
  if (code === 'INR') return '₹1';
  if (converted >= 1) return `${cfg.symbol}${converted.toFixed(2).replace(/\.?0+$/, '')}`;
  if (converted >= 0.01) return `${cfg.symbol}${converted.toFixed(3).replace(/0+$/, '')}`;
  if (converted >= 0.001) return `${cfg.symbol}${converted.toFixed(4).replace(/0+$/, '')}`;
  return formatInrInCurrency(1, code);
}

/**
 * Convert INR amount into all supported currencies
 */
export function convertInrToAll(amountInr: number): Record<CurrencyCode, number> {
  const result = {} as Record<CurrencyCode, number>;
  for (const [code, cfg] of Object.entries(SUPPORTED_CURRENCIES)) {
    const val = amountInr / cfg.rateAgainstInr;
    result[code as CurrencyCode] = Number(val.toFixed(cfg.decimals > 0 ? cfg.decimals : 0));
  }
  return result;
}

export interface CalculateNetWorthParams {
  username: string;
  believersCount: number;
  subscribersCount?: number;
  rawProducts?: any[];
  rawArtifacts?: any[];
  hourlyVideoRate?: number;
  hourlyAudioRate?: number;
  liquidBalanceInr?: number;
  withdrawableInr?: number;
  simulatedFaithBelievers?: number; // Override for interactive simulation
}

/**
 * Calculates complete Creative Net Worth, linking Artwork Present Market Value to Faith Level
 */
export function calculateNetWorth(params: CalculateNetWorthParams): NetWorthCalculation {
  const {
    username,
    believersCount,
    subscribersCount = 0,
    rawProducts = [],
    rawArtifacts = [],
    hourlyVideoRate = 100,
    hourlyAudioRate = 50,
    liquidBalanceInr = 0,
    withdrawableInr = 0,
    simulatedFaithBelievers,
  } = params;

  // 1. Evaluate Faith Metrics
  const activeBelievers = simulatedFaithBelievers !== undefined ? simulatedFaithBelievers : believersCount;
  const faith = computeFaithMetrics(activeBelievers, subscribersCount);

  // 2. Process Artworks & Creative Assets
  const evaluatedArtworks: ArtworkValuation[] = [];

  // Filter actual products/artworks (exclude booking services if any, or include them with time valuation)
  const artProducts = (rawProducts || []).filter((p: any) => p && typeof p === 'object');

  if (artProducts.length > 0) {
    artProducts.forEach((item: any, idx: number) => {
      const basePrice = Math.max(100, Number(item.price) || 500);
      
      // Rarity multiplier based on position/type
      let rarity: 'Genesis' | 'Masterpiece' | 'Limited' | 'Standard' = 'Standard';
      let rarityFactor = 1.0;
      if (idx === 0) {
        rarity = 'Genesis';
        rarityFactor = 1.35;
      } else if (item.type === 'recording' || item.type === 'digital') {
        rarity = 'Masterpiece';
        rarityFactor = 1.2;
      } else if (item.type === 'link' || item.type === 'booking') {
        rarity = 'Limited';
        rarityFactor = 1.1;
      }

      // Present Market Value = Base Price * Faith Multiplier * Rarity
      const effectiveMultiplier = Number((faith.faithMultiplier * rarityFactor).toFixed(2));
      const presentMarketValue = Math.round(basePrice * effectiveMultiplier);
      const appreciation = Math.round(((presentMarketValue - basePrice) / basePrice) * 100);

      evaluatedArtworks.push({
        id: item.id || `art_${idx}`,
        name: item.name || `Artwork #${idx + 1}`,
        description: item.description || 'Verified creative asset on Supertime protocol.',
        type: item.type || 'artwork',
        thumbnail: item.thumbnail || '',
        basePriceInr: basePrice,
        marketMultiplier: effectiveMultiplier,
        presentMarketValueInr: presentMarketValue,
        appreciationPercent: appreciation,
        rarity,
        convertedValues: convertInrToAll(presentMarketValue),
      });
    });
  }

  // Include Artifacts (Recorded master sessions) as sovereign creations
  if (rawArtifacts && rawArtifacts.length > 0) {
    rawArtifacts.forEach((art: any, idx: number) => {
      const basePrice = Math.max(800, hourlyVideoRate * 10);
      const effectiveMultiplier = Number((faith.faithMultiplier * 1.25).toFixed(2));
      const presentMarketValue = Math.round(basePrice * effectiveMultiplier);
      const appreciation = Math.round(((presentMarketValue - basePrice) / basePrice) * 100);

      evaluatedArtworks.push({
        id: art.id || `artifact_${idx}`,
        name: `Studio Session Artifact #${idx + 1}`,
        description: 'Permanent audiovisual artifact recorded directly to the sovereign vault.',
        type: 'artifact',
        thumbnail: art.url || '',
        basePriceInr: basePrice,
        marketMultiplier: effectiveMultiplier,
        presentMarketValueInr: presentMarketValue,
        appreciationPercent: appreciation,
        rarity: 'Masterpiece',
        convertedValues: convertInrToAll(presentMarketValue),
      });
    });
  }

  // If the creator has zero listed works yet, provide Genesis Creative Reserve
  if (evaluatedArtworks.length === 0) {
    const genesisRate = Math.max(500, (hourlyVideoRate || 100) * 8);
    const genesisPieces = [
      {
        name: `${username}'s Genesis Masterpiece`,
        description: 'First editions of sovereign craft registered on the Time Ledger.',
        base: genesisRate * 2.5,
        rarity: 'Genesis' as const,
        rarityFactor: 1.4,
      },
      {
        name: 'Sonic & Visual Presence Archive',
        description: 'Curated creative archive and live broadcast presence assets.',
        base: genesisRate * 1.8,
        rarity: 'Masterpiece' as const,
        rarityFactor: 1.25,
      },
      {
        name: 'Direct Line Presence Token',
        description: 'Unbounded 1:1 consultation and creative mentorship right.',
        base: genesisRate,
        rarity: 'Limited' as const,
        rarityFactor: 1.1,
      },
    ];

    genesisPieces.forEach((g, idx) => {
      const effectiveMultiplier = Number((faith.faithMultiplier * g.rarityFactor).toFixed(2));
      const presentVal = Math.round(g.base * effectiveMultiplier);
      const app = Math.round(((presentVal - g.base) / g.base) * 100);

      evaluatedArtworks.push({
        id: `genesis_${idx}`,
        name: g.name,
        description: g.description,
        type: 'artwork',
        thumbnail: '',
        basePriceInr: Math.round(g.base),
        marketMultiplier: effectiveMultiplier,
        presentMarketValueInr: presentVal,
        appreciationPercent: app,
        rarity: g.rarity,
        convertedValues: convertInrToAll(presentVal),
      });
    });
  }

  // 3. Totals from Artworks
  const totalArtworksPresentValueInr = evaluatedArtworks.reduce((acc, a) => acc + a.presentMarketValueInr, 0);
  const totalArtworksBaseValueInr = evaluatedArtworks.reduce((acc, a) => acc + a.basePriceInr, 0);
  const averageArtworkAppreciation =
    totalArtworksBaseValueInr > 0
      ? Math.round(((totalArtworksPresentValueInr - totalArtworksBaseValueInr) / totalArtworksBaseValueInr) * 100)
      : 0;

  // 4. Faith Capitalization (Believers Conviction Capital)
  // Each believer represents ₹500 - ₹2,000 of conviction capitalization scaled by faith multiplier
  const baseBelieverUnit = 750;
  const faithCapitalizationInr = Math.round(activeBelievers * baseBelieverUnit * faith.faithMultiplier);

  // 5. Accumulated Presence & Time Ledger Hours
  // Estimated creator time equity on Supertime platform
  const basePresenceUnit = (hourlyVideoRate * 3 + hourlyAudioRate * 2) * 20;
  const accumulatedPresenceInr = Math.round(basePresenceUnit * (1 + (faith.faithMultiplier - 1) * 0.5));

  // 6. Liquid Treasury
  const liquidTreasuryInr = Math.max(0, Math.round(liquidBalanceInr + withdrawableInr));

  // 7. Overall Net Worth
  const totalNetWorthInr = totalArtworksPresentValueInr + faithCapitalizationInr + accumulatedPresenceInr + liquidTreasuryInr;

  // 8. Currency Conversions
  const convertedNetWorth = convertInrToAll(totalNetWorthInr);
  const formattedNetWorth = {} as Record<CurrencyCode, string>;
  for (const code of Object.keys(SUPPORTED_CURRENCIES) as CurrencyCode[]) {
    formattedNetWorth[code] = formatCurrencyValue(convertedNetWorth[code], code);
  }

  // Exchange rates dictionary
  const exchangeRates = {} as Record<CurrencyCode, number>;
  for (const [c, meta] of Object.entries(SUPPORTED_CURRENCIES)) {
    exchangeRates[c as CurrencyCode] = meta.rateAgainstInr;
  }

  return {
    username,
    totalNetWorthInr,
    convertedNetWorth,
    formattedNetWorth,
    artworks: evaluatedArtworks,
    totalArtworksPresentValueInr,
    totalArtworksBaseValueInr,
    averageArtworkAppreciation,
    faith,
    faithCapitalizationInr,
    liquidTreasuryInr,
    accumulatedPresenceInr,
    exchangeRates,
    calculatedAt: new Date().toISOString(),
  };
}
