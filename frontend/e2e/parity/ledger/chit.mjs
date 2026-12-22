// CHIT and streaks (#10550 phase 3): what the old trees let a user do with CHIT: the daily claim
// and its streak, streak insurance, achievements, the leaderboard and CHIT's settings. Spending
// CHIT on a profile background is in the profile ledger; CHIT access gates and prize limits are
// in theirs. Legacy refs are under frontend/app/src.

const CLAIM = "claiming today's CHIT starts a streak";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    {
        id: "chit-claim",
        capability: "Claim today's CHIT, once a day, from a button that shows when it's ready",
        legacy: [
            "components/home/nav/LeftNav.svelte:182",
            "components/home/DailyChitModal.svelte:249",
            "components_mobile/home/user_profile/ChitSummary.svelte:165",
        ],
        ...both(CLAIM),
    },
    {
        id: "chit-streak",
        capability: "See your streak, the milestones ahead, and when the next claim opens",
        legacy: [
            "components/home/DailyChitModal.svelte:125",
            "components_mobile/home/user_profile/ChitSummary.svelte:83",
        ],
        ...both(CLAIM),
    },
    {
        id: "chit-balance",
        capability: "See your CHIT balance and the total you've earned",
        legacy: [
            "components/home/profile/ChitBalance.svelte:31",
            "components_mobile/home/user_profile/ChitSummary.svelte:152",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "chit-insurance",
        capability: "Buy streak insurance in CHAT, a day at a time, and see the days covered",
        legacy: [
            "components/home/DailyChitModal.svelte:210",
            "components/home/insurance/StreakInsuranceBuy.svelte:143",
            "components_mobile/home/user_profile/ChitRewards.svelte:113",
            "components_mobile/home/insurance/StreakInsuranceBuy.svelte:199",
        ],
        ...both(
            "with a PIN set, streak insurance asks for it: closed buys nothing, given buys the day",
        ),
    },
    {
        id: "chit-achievements",
        capability: "See the achievements still to do, those done, and the partners' ones",
        legacy: [
            "components/home/DailyChitModal.svelte:179",
            "components/home/profile/LearnToEarn.svelte:84",
            "components_mobile/home/user_profile/ChitSummary.svelte:189",
            "components_mobile/home/profile/LearnToEarn.svelte:92",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "chit-earned-popup",
        capability: "An achievement just earned pops up with the CHIT it paid, unless turned off",
        legacy: [
            "components/home/ChitEarned.svelte:110",
            "components/home/profile/ChitEvents.svelte:131",
            "components_mobile/home/ChitEarned.svelte:111",
            "components_mobile/home/user_profile/ChitRewards.svelte:130",
        ],
        desktop: { untested: "not yet" },
        mobile: {
            untested:
                "built: native/features/chit/AchievementToastHost.svelte (logic/chit/achievementToasts.svelte.ts)",
        },
    },
    {
        id: "chit-history",
        capability: "See the days you claimed on a calendar, in local time or UTC",
        legacy: [
            "components/home/profile/ChitEvents.svelte:101",
            "components_mobile/home/user_profile/ChitRewards.svelte:139",
            "components_mobile/home/user_profile/ChitRewards.svelte:158",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "chit-events",
        capability: "See every CHIT event on a day: achievements, referrals, puzzles, purchases",
        legacy: [
            "components/home/profile/ChitEvents.svelte:109",
            "components_mobile/home/user_profile/ChitRewards.svelte:148",
        ],
        ...both("CHIT earned other than by the daily claim is on its day in the claim calendar"),
    },
    {
        id: "chit-leaderboard",
        capability: "See the CHIT leaderboard: this month, last month, all time; play Invaders",
        legacy: [
            "components/home/DailyChitModal.svelte:146",
            "components/home/ChitHallOfFame.svelte:125",
            "components/home/ChitHallOfFame.svelte:182",
        ],
        desktop: { untested: "not yet" },
        mobile: { missing: "#10999" },
    },
    {
        id: "chit-puzzle",
        capability: "Open today's daily puzzle from CHIT",
        legacy: [
            "components/home/DailyChitModal.svelte:235",
            "components_mobile/home/user_profile/ChitSummary.svelte:200",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "chit-off",
        capability: "Turn CHIT off, hiding it everywhere, and back on with the balance kept",
        legacy: [
            "components/home/profile/ChitEvents.svelte:146",
            "components_mobile/home/user_profile/ChitRewards.svelte:123",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "chit-hide-button",
        capability: "Hide the CHIT button once today's CHIT is claimed",
        legacy: [
            "components/home/nav/LeftNav.svelte:182",
            "components/home/profile/ChitEvents.svelte:136",
        ],
        ...both({ untested: "not yet" }),
    },
    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "chit-achievement-partner-link",
        capability:
            "Open a partner achievement's page to earn it, your user id and username passed on",
        legacy: [
            "components/home/profile/LearnToEarn.svelte:190",
            "components_mobile/home/profile/LearnToEarn.svelte:195",
        ],
        ...both("a partner achievement opens the partner's page, told who the user is"),
    },
    {
        id: "chit-insurance-receive",
        capability: "Short of CHAT for streak insurance, a shortcut opens Receive for it",
        legacy: ["components_mobile/home/insurance/StreakInsuranceBuy.svelte:123"],
        desktop: {
            difference: "the old desktop UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
        mobile: {
            difference:
                "the short balance shows as a warning and Buy is off; the Wallet has Receive",
            decided: "Julian 2026-12-22",
        },
    },
];
