import type { OCError } from "./error";
import type { Failure, Success } from "./response";
import type { ReferralStatus } from "./user";

export type ClaimDailyChitResponse =
    | { kind: "already_claimed"; nextDailyChitClaim: bigint }
    | {
          kind: "success";
          streak: number;
          maxStreak: number;
          chitBalance: number;
          chitEarned: number;
          nextDailyChitClaim: bigint;
      };

export type ChitLeaderboardResponse = {
    allTime: ChitUserBalance[];
    lastMonth: ChitUserBalance[];
    thisMonth: ChitUserBalance[];
};

export type ChitUserBalance = {
    userId: string;
    balance: number;
    username: string;
};

export type DailyClaim = {
    kind: "daily_claim";
};

export type DailyClaimReinstated = {
    kind: "daily_claim_reinstated";
};

export type StreakInsuranceClaim = {
    kind: "streak_insurance_claim";
};

export type MemeContestWinner = {
    kind: "meme_contest_winner";
};

export const achievements = [
    "joined_community",
    "joined_group",
    "sent_text",
    "reacted_to_message",
    "set_bio",
    "set_avatar",
    "sent_direct_message",
    "received_direct_message",
    "edited_message",
    "deleted_message",
    "forwarded_message",
    "tipped_message",
    "sent_image",
    "sent_file",
    "sent_poll",
    "sent_crypto",
    "sent_video",
    "sent_audio",
    "sent_giphy",
    "sent_prize",
    "sent_meme",
    "started_call",
    "joined_call",
    "quote_replied",
    "replied_in_thread",
    "changed_theme",
    "upgraded_to_diamond",
    "set_community_display_name",
    "set_display_name",
    "sent_swap_offer",
    "streak_3",
    "streak_7",
    "streak_14",
    "streak_30",
    "streak_100",
    "streak_365",
    "sent_reminder",
    "proved_unique_personhood",
    "favourited_chat",
    "received_reaction",
    "voted_on_poll",
    "pinned_chat",
    "set_pin",
    "had_message_tipped",
    "swapped_from_wallet",
    "accepted_swap_offer",
    "followed_thread",
    "received_crypto",
    "upgrade_to_gold_diamond",
    "referred_1st_user",
    "referred_3rd_user",
    "referred_10th_user",
    "referred_20th_user",
    "referred_50th_user",
    "deposited_btc",
] as const;
type AchievementType = typeof achievements;
export type Achievement = AchievementType[number];

export type AchievementUnlocked = {
    kind: "achievement_unlocked";
    type: Achievement;
};

export type ExternalAchievementUnlocked = {
    kind: "external_achievement_unlocked";
    name: string;
};

export type ReferralType = {
    kind: "referral";
    type: ReferralStatus;
};

export type ChitEventType =
    | DailyClaim
    | DailyClaimReinstated
    | StreakInsuranceClaim
    | MemeContestWinner
    | AchievementUnlocked
    | ReferralType
    | PurchasedPremiumItem
    | ExternalAchievementUnlocked
    | GameChitEvent;

export type GameChitEvent = {
    kind: "game";
    gameId: string;
    key: string;
};

export type PurchasedPremiumItem = {
    kind: "purchased_premium_item";
    item: PremiumItem;
};

export type ChitEvent = {
    amount: number;
    timestamp: bigint;
    reason: ChitEventType;
};

export type ChitEventsResponse = {
    events: ChitEvent[];
    total: number;
};

export type ChitEventsRequest = {
    kind: "getChitEvents";
    from: bigint;
    to: bigint;
    max: number;
    ascending: boolean;
    // how many of the matching events (in the order asked for) to pass over first
    skip?: number;
};

export type ExternalAchievementsResponse =
    | ExternalAchievementsSuccess
    | { kind: "success_no_updates" };

export type ExternalAchievementsSuccess = {
    kind: "success";
    addedOrUpdated: ExternalAchievement[];
    lastUpdated: bigint;
};

export type ExternalAchievement = {
    id: number;
    url: string;
    name: string;
    chitReward: number;
    expires: bigint;
    budgetExhausted: boolean;
};

export type PayForStreakInsuranceResponse = Success | OCError | Failure;

export const chitBands = new Map<number, string>([
    [10_000, "10k"],
    [25_000, "25k"],
    [50_000, "50k"],
    [100_000, "100k"],
    [250_000, "250k"],
    [500_000, "500k"],
    [1_000_000, "1m"],
]);

export function findClosestChitBand(earned: number): number {
    const keys = [...chitBands.keys()].sort((a, b) => b - a);
    return keys.find((k) => k <= earned) ?? 0;
}

export type StreakBand = 0 | 3 | 7 | 14 | 30 | 100 | 365;

const streakBands: StreakBand[] = [365, 100, 30, 14, 7, 3];

/** The streak milestone a run of `days` has reached, as a streak badge shows it: 0 below three days. */
export function streakBand(days: number): StreakBand {
    return streakBands.find((band) => band <= days) ?? 0;
}

export type PayForPremiumItemResponse = PayForPremiumItemSuccess | OCError;

export type PayForPremiumItemSuccess = Success & { totalChitEarned: number; chitBalance: number };

export enum PremiumItem {
    BotEmojis = 0,
    PopularEmojis = 1,
    CustomProfileBackground = 2,
}
export const premiumPrices: Record<PremiumItem, number> = {
    [PremiumItem.BotEmojis]: 10_000,
    [PremiumItem.PopularEmojis]: 50_000,
    [PremiumItem.CustomProfileBackground]: 50_000,
};
