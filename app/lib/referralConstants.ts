/**
 * Referral Program Constants
 *
 * All referral reward numbers and trigger rules live in this single file
 * so they are easy to update later without hunting through the codebase.
 */

export type ReferralRewardTrigger = 'SIGNUP' | 'FIRST_BOOKING';

export const REFERRAL_CONSTANTS = {
  /** Tokens given to the person who invited a friend (referrer). */
  REFERRER_REWARD_TOKENS: 198,

  /** Tokens given to the new user who joined with a referral link (referee). */
  REFEREE_REWARD_TOKENS: 99,

  /** Conversion rate: 99 tokens equals 1 minute of call time. */
  TOKENS_PER_CALL_MINUTE: 99,

  /**
   * When the reward is credited:
   * - 'SIGNUP': given right after the new user signs up (current version).
   * - 'FIRST_BOOKING': given after the new user completes their first paid booking.
   */
  REWARD_TRIGGER: 'SIGNUP' as ReferralRewardTrigger,

  /** Name of the URL query parameter (?ref=CODE) and browser storage keys. */
  QUERY_PARAM: 'ref',
  COOKIE_NAME: 'supertime_ref',
  STORAGE_KEY: 'supertime_ref',

  /** How long the referral code is remembered in the cookie (30 days in seconds). */
  COOKIE_MAX_AGE_SECONDS: 60 * 60 * 24 * 30,
} as const;
