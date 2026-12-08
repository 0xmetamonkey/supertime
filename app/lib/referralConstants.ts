/**
 * Referral Program Constants
 *
 * Central configuration for referral link tracking.
 */

export const REFERRAL_CONSTANTS = {
  /** Name of the URL query parameter (?ref=CODE) and browser storage keys. */
  QUERY_PARAM: 'ref',
  COOKIE_NAME: 'supertime_ref',
  STORAGE_KEY: 'supertime_ref',

  /** How long the referral code is remembered in the cookie (30 days in seconds). */
  COOKIE_MAX_AGE_SECONDS: 60 * 60 * 24 * 30,
} as const;
