/**
 * The CHIT a referral has earned once the friend reaches each tier: the backend's
 * `ReferralStatus::chit_reward` (backend/libraries/types/src/referrals.rs), which the API doesn't
 * give. A friend moving up a tier earns the difference. The backend pays for proving unique
 * personhood too (10,000), which the design leaves out.
 */
export const REFERRAL_REWARDS = { diamond: 5_000, lifetimeDiamond: 15_000 } as const;
