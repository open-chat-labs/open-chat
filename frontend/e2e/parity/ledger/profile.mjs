// Profile and settings (#10550 phase 3): what the old trees let a user do with their own profile
// and settings, and with someone else's profile card. Diamond, the wallet and CHIT have ledgers of
// their own, as have blocking a group's members, opening a profile from the members list
// (groups) and a name of your own in a community (communities). Legacy refs are under
// frontend/app/src.

const NAME = "a new display name reaches the people you chat with";

const OWN_CARD = "your own profile card leads to your settings, where the language picked is kept";

const HIDE_BLOCKED =
    "someone you've blocked can't reach you, and the setting hides them in groups too";
const SUSPEND =
    "someone a moderator suspends can't send, is told why, and can ask for a human review";

const CARD =
    "a new username, bio and photo are on the card others open from messages, mentions and a DM";
const UNLINK =
    "unlinking a sign-in method warns and asks you to sign in again, and closing that leaves it linked";
const LINKED_PASSKEY = "a passkey linked in Account can be unlinked again, signing in again first";
const THEME =
    "the theme and restricted content picked are kept, and Explore shows the content picked";
const BACKGROUND =
    "a profile background is paid for once in CHIT, and is what others see on your card or DM";
const LOW_BANDWIDTH =
    "low bandwidth loads a photo only when it's opened, and hiding blocked users hides them in channels";
const STORAGE =
    "storage says what's used of a Diamond member's allowance, and Bots copies the connection details";
const MODERATOR =
    "a moderator suspends someone from their profile and lifts it again, and meanwhile they can still link a passkey @mobile-only";
const INVITE =
    "inviting friends copies, shares and draws your own link, and says what CHIT each referral earns";
const ABOUT =
    "the profile's About has the version, OpenChat's pages and its metrics, and leads to Privacy";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    {
        id: "profile-display-name",
        capability: "Change your display name, seen by the people you chat with",
        legacy: [
            "components/home/profile/UserProfile.svelte:320",
            "components_mobile/home/user_profile/UserInformation.svelte:75",
        ],
        ...both(NAME),
    },
    {
        id: "profile-username",
        capability: "Change your username, checked as you type for whether it's taken",
        legacy: [
            "components/home/profile/UserProfile.svelte:312",
            "components_mobile/home/user_profile/UserInformation.svelte:71",
        ],
        desktop: { untested: "waiting on a decision: checked on Save, not as you type" },
        mobile: CARD,
    },
    {
        id: "profile-bio",
        capability: "Write a bio, in markdown, shown on your profile card",
        legacy: [
            "components/home/profile/UserProfile.svelte:333",
            "components_mobile/home/user_profile/UserInformation.svelte:87",
        ],
        ...both(CARD),
    },
    {
        id: "profile-avatar",
        capability: "Change your profile photo",
        legacy: [
            "components/home/profile/UserProfileCard.svelte:195",
            "components_mobile/home/user_profile/UserProfileImageEditor.svelte:100",
        ],
        ...both(CARD),
    },
    {
        id: "profile-cover",
        capability: "Set a profile background, a premium item paid for once in CHIT",
        legacy: [
            "components/home/profile/UserProfileCard.svelte:175",
            "components_mobile/home/user_profile/UserProfileImageEditor.svelte:82",
        ],
        ...both(BACKGROUND),
    },
    {
        id: "profile-view",
        capability: "See someone's profile card: photo, bio, when they joined, CHIT",
        legacy: [
            "components/home/profile/ViewUserProfileModal.svelte:139",
            "components_mobile/home/profile/ViewUserProfileModal.svelte:105",
        ],
        ...both(CARD),
    },
    {
        id: "profile-view-cover",
        capability: "See someone's profile background on their card",
        legacy: [
            "components/home/profile/ViewUserProfileModal.svelte:139",
            "components_mobile/home/profile/ViewUserProfileModal.svelte:105",
        ],
        desktop: BACKGROUND,
        mobile: {
            difference:
                "the profile sheet shows everything but the cover image, which a direct chat's details show",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "profile-open-from-message",
        capability: "Open someone's profile from a message: their avatar, name or an @mention",
        legacy: [
            "components/home/ChatMessage.svelte:578",
            "components/home/Home.svelte:277",
            "components_mobile/home/ChatMessage.svelte:646",
            "components_mobile/home/Home.svelte:176",
        ],
        ...both(CARD),
    },
    {
        id: "profile-open-from-dm",
        capability: "Open the other person's profile from a direct chat's header",
        legacy: [
            "components/home/CurrentChatHeader.svelte:168",
            "components_mobile/home/CurrentChatHeader.svelte:173",
        ],
        ...both(CARD),
    },
    {
        id: "profile-badges",
        capability: "See someone's Diamond badge, and when they were last online",
        legacy: [
            "components/home/profile/UserProfileCard.svelte:151",
            "components/home/profile/UserProfileCard.svelte:78",
            "components_mobile/home/user_profile/UserProfileSummaryCard.svelte:195",
            "components_mobile/home/user_profile/UserProfileSummaryCard.svelte:70",
        ],
        ...both("others see a Diamond member's badge by their name in messages, members and chats"),
    },
    {
        id: "profile-chit-badges",
        capability: "See someone's streak and CHIT badges",
        legacy: [
            "components/home/profile/UserProfileCard.svelte:151",
            "components_mobile/home/user_profile/UserProfileSummaryCard.svelte:195",
        ],
        ...both({ covered: "app/src/logic/profile/userBadges.spec.ts" }),
    },
    {
        id: "profile-message",
        capability: "Message someone from their profile, opening your direct chat",
        legacy: [
            "components/home/profile/ViewUserProfileModal.svelte:146",
            "components_mobile/home/profile/ViewUserProfileModal.svelte:108",
        ],
        ...both(CARD),
    },
    {
        id: "profile-block",
        capability: "Block someone from their profile, and unblock them",
        legacy: [
            "components/home/profile/ViewUserProfileModal.svelte:154",
            "components_mobile/home/profile/ViewUserProfileModal.svelte:124",
        ],
        ...both("a group's owner blocks someone from their card, and unblocks them again"),
    },
    {
        id: "profile-block-dm",
        capability: "Block someone from your direct chat's menu, so that they can't reach you",
        legacy: [
            "components/home/CurrentChatMenu.svelte:712",
            "components_mobile/home/CurrentChatMenu.svelte:219",
        ],
        ...both(HIDE_BLOCKED),
    },
    {
        id: "profile-suspend",
        capability: "Suspend or unsuspend someone from their profile, as a platform moderator",
        legacy: [
            "components/home/profile/ViewUserProfileModal.svelte:165",
            "components_mobile/home/profile/ViewUserProfileModal.svelte:136",
        ],
        desktop: SUSPEND,
        mobile: MODERATOR,
    },
    {
        id: "profile-own-card",
        capability: "Go to your own profile and settings from your own profile card",
        legacy: [
            "components/home/profile/ViewUserProfileModal.svelte:150",
            "components_mobile/home/profile/ViewUserProfileModal.svelte:116",
        ],
        ...both(OWN_CARD),
    },
    {
        id: "profile-stats",
        capability: "See your own stats: messages sent, time online, messages reported",
        legacy: [
            "components/home/profile/UserProfile.svelte:563",
            "components_mobile/home/user_profile/UserProfileSummary.svelte:90",
        ],
        desktop: STORAGE,
        mobile: "your stats, the app's version and its About pages are on the You tab",
    },
    {
        id: "profile-copy-user-id",
        capability: "Copy your user ID, warned first that it isn't a wallet address",
        legacy: [
            "components/home/profile/UserProfile.svelte:588",
            "components_mobile/home/user_profile/UserProfileSummaryCard.svelte:274",
        ],
        ...both("a user id is copied only after the warning that it isn't a wallet address"),
    },
    {
        id: "profile-voting-hotkey",
        capability: "Copy your voting hotkey, to add to a neuron",
        legacy: ["components/home/profile/UserProfile.svelte:595"],
        desktop: { missing: "#11013" },
        mobile: { missing: "#11013" },
    },
    {
        id: "profile-referral",
        capability: "Copy or share your referral link, with its QR code",
        legacy: [
            "components/home/profile/ReferUsers.svelte:36",
            "components_mobile/home/user_profile/UserProfileSummary.svelte:55",
            "components_mobile/home/user_profile/Share.svelte:75",
        ],
        desktop: INVITE,
        mobile: "your invite link's QR code on the You tab says the link Share sends",
    },
    {
        id: "profile-referred",
        capability: "See the people who joined with your referral link",
        legacy: ["components/home/profile/UserProfile.svelte:446"],
        desktop: { missing: "#10987" },
        mobile: { missing: "#10987" },
    },
    {
        id: "profile-theme",
        capability: "Pick light, dark or the system's theme",
        legacy: [
            "components/home/profile/ThemeSelector.svelte:56",
            "components_mobile/home/user_profile/Appearance.svelte:56",
        ],
        ...both(THEME),
    },
    {
        id: "profile-named-theme",
        capability: "Pick which named theme light and dark each use",
        legacy: ["components/home/profile/ThemeSelector.svelte:68"],
        desktop: { missing: "#10987" },
        mobile: { missing: "#10987" },
    },
    {
        id: "profile-font-size",
        capability: "Change the app's font size",
        legacy: [
            "components/home/profile/UserProfile.svelte:433",
            "components_mobile/home/user_profile/Appearance.svelte:106",
        ],
        ...both("a larger font size makes a poll's question larger"),
    },
    {
        id: "profile-language",
        capability: "Change the app's language once signed in",
        legacy: [
            "components/home/profile/UserProfile.svelte:411",
            "components_mobile/home/user_profile/Appearance.svelte:82",
        ],
        ...both(OWN_CARD),
    },
    {
        id: "profile-keys",
        capability: "Choose whether Enter sends, and whether double-click replies or edits",
        legacy: [
            "components/home/profile/UserProfile.svelte:452",
            "components/home/profile/UserProfile.svelte:458",
        ],
        desktop:
            "Enter sends or starts a line, and a double-click replies or doesn't, as the settings say",
        mobile: { missing: "#11013" },
    },
    {
        id: "profile-notifications",
        capability: "Turn this device's notifications on or off",
        legacy: [
            "components/home/profile/UserProfile.svelte:465",
            "components_mobile/home/NotificationsBar.svelte:16",
        ],
        ...both("this device's notifications are turned off and on again, and stay as they're set"),
    },
    {
        id: "profile-low-bandwidth",
        capability: "Turn low bandwidth mode on, so media loads only when opened",
        legacy: [
            "components/home/profile/UserProfile.svelte:475",
            "components_mobile/home/user_profile/ChatsAndVideo.svelte:66",
        ],
        ...both(LOW_BANDWIDTH),
    },
    {
        id: "profile-hide-blocked",
        capability: "Hide messages from blocked users in groups too",
        legacy: [
            "components/home/profile/UserProfile.svelte:481",
            "components_mobile/home/user_profile/ChatsAndVideo.svelte:73",
        ],
        ...both(HIDE_BLOCKED),
    },
    {
        id: "profile-hide-blocked-channels",
        capability: "Hide messages from blocked users in communities' channels too",
        legacy: [
            "components/home/profile/UserProfile.svelte:481",
            "components_mobile/home/user_profile/ChatsAndVideo.svelte:73",
        ],
        ...both(LOW_BANDWIDTH),
    },
    {
        id: "profile-call-settings",
        capability: "Choose how calls start (camera, microphone) and the ringtone",
        legacy: [
            "components/home/profile/VideoCallSettings.svelte:33",
            "components_mobile/home/user_profile/ChatsAndVideo.svelte:82",
        ],
        ...both(
            "how calls start and ring is kept, with speaker view offered only where calls have it",
        ),
    },
    {
        id: "profile-restricted",
        capability: "Show offensive, adult or under-review communities and groups",
        legacy: [
            "components/home/profile/UserProfile.svelte:505",
            "components_mobile/home/user_profile/ChatsAndVideo.svelte:124",
        ],
        ...both(THEME),
    },
    {
        id: "profile-signin-methods",
        capability: "See the ways you can sign in to your account",
        legacy: ["components/home/profile/UserProfile.svelte:391"],
        desktop: UNLINK,
        mobile: LINKED_PASSKEY,
    },
    {
        id: "profile-signin-link",
        capability: "Link another way to sign in, or unlink one",
        legacy: ["components/home/profile/LinkedAuthAccounts.svelte:42"],
        desktop: UNLINK,
        mobile: LINKED_PASSKEY,
    },
    {
        id: "profile-link-device",
        capability: "Get a code to sign in to this account on another device",
        legacy: ["components/home/profile/UserProfile.svelte:648"],
        desktop:
            "a code from a signed-in account links a phone to it, whose own passkey then signs in",
        mobile: { missing: "#11013" },
    },
    {
        id: "profile-bridged",
        capability: "Link or unlink a Discord or Telegram account",
        legacy: [
            "components/home/profile/BridgedAccounts.svelte:104",
            "components_mobile/home/user_profile/LinkedAccounts.svelte:119",
        ],
        desktop: { missing: "#10987" },
        mobile: {
            byHand: "needs the Discord and Telegram bridges, whose link URLs a local build doesn't have",
        },
    },
    {
        id: "profile-storage",
        capability: "See the storage your files use against your allowance",
        legacy: ["components/home/profile/UserProfile.svelte:531"],
        ...both(STORAGE),
    },
    {
        id: "profile-clear-cache",
        capability: "Clear the cached data and restart the app",
        legacy: [
            "components/home/profile/UserProfile.svelte:626",
            "components_mobile/home/user_profile/ClearCache.svelte:47",
        ],
        ...both(
            "clearing the cache empties it and starts the app again, with the chats loaded afresh",
        ),
    },
    {
        id: "profile-bot-config",
        capability: "Copy the connection details a bot developer needs",
        legacy: [
            "components/home/profile/UserProfile.svelte:635",
            "components_mobile/home/user_profile/BotConfig.svelte:25",
        ],
        ...both(STORAGE),
    },
    {
        id: "profile-about",
        capability: "See the app's version and open its About pages",
        legacy: [
            "components/home/profile/UserProfile.svelte:610",
            "components_mobile/home/user_profile/About.svelte:106",
        ],
        desktop: ABOUT,
        mobile: "your stats, the app's version and its About pages are on the You tab",
    },
    {
        id: "profile-delete-account",
        capability: "Delete your account, signing in again to confirm",
        legacy: [
            "components/home/profile/UserProfile.svelte:660",
            "components_mobile/home/user_profile/DeleteAccount.svelte:68",
        ],
        ...both(
            "words alone recover the account on a device with no passkey, and are kept nowhere",
        ),
    },
    {
        id: "profile-sign-out",
        capability: "Sign out",
        legacy: [
            "components/home/nav/MainMenu.svelte:159",
            "components_mobile/home/user_profile/UserProfileSummary.svelte:76",
        ],
        ...both("signing out leaves nobody signed in on this device"),
    },

    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "profile-verify-humanity",
        capability:
            "Verify humanity from your profile (the DecideAI unique person check), and be shown as verified",
        legacy: [
            "components/home/profile/UserProfile.svelte:374",
            "components/home/Home.svelte:871",
            "components_mobile/home/user_profile/Verify.svelte:12",
        ],
        ...both({
            difference: "Verify humanity (the DecideAI unique person check) is not carried over",
            decided: "Julian, 2026-12-21",
        }),
    },

    // ── sign-in methods and the account ──
    {
        id: "profile-signin-wallets",
        capability:
            "See, link or unlink an Ethereum or Solana wallet, or NFID, among your sign-in methods",
        legacy: [
            "components/home/profile/LinkedAuthAccounts.svelte:71",
            "components/home/profile/LinkAccounts.svelte:291",
            "components_mobile/home/profile/LinkAccounts.svelte:301",
        ],
        desktop: { missing: "#11005" },
        mobile: {
            difference: "the sign-in methods are passkey, Internet Identity and email only",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "profile-unlink-confirm",
        capability:
            "Unlinking a sign-in method warns what that means and asks you to confirm before anything is removed",
        legacy: [
            "components/home/profile/UnlinkAccounts.svelte:59",
            "components/home/profile/LinkedAuthAccounts.svelte:62",
        ],
        desktop: UNLINK,
        mobile: LINKED_PASSKEY,
    },
    {
        id: "profile-reauth-wallet",
        capability:
            "Sign in again with an Ethereum or Solana wallet where the account asks for it: deleting it, linking or unlinking a method",
        legacy: [
            "components/home/profile/ReAuthenticate.svelte:75",
            "components_mobile/home/profile/ReAuthenticate.svelte:76",
        ],
        desktop:
            "someone new signs up with an Ethereum wallet, signs back in with it on another device, and deletes the account with it @desktop-only",
        mobile: {
            difference: "wallet sign-in is not offered for signing in again",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "profile-recovery-email-no-passkey",
        capability:
            "Add or confirm a recovery email when signed in some other way than a passkey, by signing in again that way",
        legacy: [
            "components/home/profile/AddRecoveryEmail.svelte:28",
            "components/home/Home.svelte:922",
            "components_mobile/home/profile/AddRecoveryEmail.svelte:88",
        ],
        desktop: { covered: "app/src/logic/auth/recoveryEmail.svelte.spec.ts" },
        mobile: {
            difference: "a recovery email is offered only to sessions signed in with a passkey",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "profile-one-signin-warning",
        capability:
            "Your profile warns you while you have only one way to sign in, and offers a recovery email",
        legacy: [
            "components/home/profile/LinkedAuthAccounts.svelte:117",
            "components_mobile/home/user_profile/UserProfileSummary.svelte:114",
        ],
        desktop: UNLINK,
        mobile: LINKED_PASSKEY,
    },
    {
        id: "profile-suspended-account",
        capability:
            "A suspended user can still delete their account, and link another sign-in method or an email",
        legacy: [
            "components/home/profile/UserProfile.svelte:641",
            "components/home/profile/UserProfile.svelte:382",
        ],
        desktop:
            "a suspended user can still link a passkey and delete their account from the profile",
        mobile: MODERATOR,
    },
    {
        id: "profile-guest-settings",
        capability:
            "A guest has settings: font size, Clear cache, the app's version and the bot connection details",
        legacy: [
            "components/home/nav/LeftNav.svelte:154",
            "components/home/profile/UserProfile.svelte:301",
        ],
        desktop: {
            difference: "a guest sees Sign in where the profile was",
            decided: "Julian 2026-12-22",
        },
        mobile: { missing: "#11015" },
    },

    // ── settings and About ──
    {
        id: "profile-font-size-smallest",
        capability: "Pick the smallest of the five text sizes",
        legacy: [
            "components/home/profile/FontSize.svelte:8",
            "components_mobile/home/user_profile/FontSize.svelte:12",
        ],
        desktop: {
            difference: "there are four sizes, and a saved smallest size is kept",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "there are four sizes, and a saved smallest size is kept",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "profile-help-link",
        capability: "Get help: settings link to OpenChat's help channel",
        legacy: ["components_mobile/home/user_profile/AppSettings.svelte:28"],
        desktop: {
            difference: "the old desktop UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
        mobile: { difference: "the settings have no help link", decided: "Julian 2026-12-22" },
    },
    {
        id: "profile-crash-log",
        capability: "Tap the version five times to see the crash log, and copy or clear it",
        legacy: [
            "components/home/profile/UserProfile.svelte:166",
            "components_mobile/home/user_profile/About.svelte:49",
        ],
        desktop: { missing: "#10987" },
        mobile: { difference: "the app has no crash log screen", decided: "Julian 2026-12-22" },
    },
    {
        id: "profile-about-privacy",
        capability:
            "Open the Privacy policy from inside the app, and the website's Home page (desktop) or the Terms (mobile)",
        legacy: [
            "components/home/nav/MainMenu.svelte:66",
            "components/home/nav/MainMenu.svelte:130",
            "components_mobile/home/user_profile/About.svelte:130",
        ],
        desktop: ABOUT,
        mobile: {
            difference: "About lists the website's pages, whose footers link the Terms and Privacy",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "profile-about-metrics",
        capability: "Open OpenChat's metrics page from the app's About links",
        legacy: [
            "components/home/nav/MainMenu.svelte:138",
            "components_mobile/home/user_profile/About.svelte:126",
        ],
        desktop: ABOUT,
        mobile: { difference: "About has no metrics page", decided: "Julian 2026-12-22" },
    },

    // ── referrals, CHIT and Diamond, as the profile shows them ──
    {
        id: "profile-referral-card",
        capability:
            "The OpenChat bot's referral card shows your link's QR code, and copies the link when tapped",
        legacy: [
            "components/home/UserReferralCardContent.svelte:20",
            "components_mobile/home/UserReferralCardContent.svelte:22",
        ],
        ...both("a referral card copies and draws its reader's own link"),
    },
    {
        id: "profile-referral-rewards",
        capability:
            "The referral screen says what each referral earns: 5,000, 10,000 or 15,000 CHIT by tier",
        legacy: [
            "components/home/profile/ReferUsers.svelte:38",
            "components_mobile/home/user_profile/Share.svelte:40",
        ],
        desktop: INVITE,
        mobile: {
            difference: "the screen says friends who go Diamond earn you CHIT, with no amounts",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "profile-chit-balance",
        capability:
            "See someone's CHIT balance on their profile, and the streak milestones they've reached",
        legacy: [
            "components/home/profile/UserProfileCard.svelte:204",
            "components/home/profile/ChitBalance.svelte:31",
            "components_mobile/home/user_profile/UserProfileSummaryCard.svelte:226",
            "components_mobile/home/user_profile/ChitSummary.svelte:118",
        ],
        desktop: { difference: "a profile shows CHIT earned only", decided: "Julian 2026-12-22" },
        mobile: {
            difference: "a profile shows CHIT earned and the streak badge",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "profile-puzzle-solved-board",
        capability: "Once the daily puzzle is solved, look at your solved board",
        legacy: [
            "components/home/dailypuzzle/DailyPuzzle.svelte:91",
            "components_mobile/home/dailypuzzle/DailyPuzzle.svelte:97",
        ],
        // the design's solved view takes the board's place
        desktop: { missing: "#10654" },
        mobile: {
            difference: "a solved puzzle shows the trophy, time, hints and streak, not the board",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "profile-diamond-limits-explained",
        capability:
            "The Diamond comparison explains its limits: media sizes, storage, that free files expire after 90 days",
        legacy: [
            "components/home/upgrade/Feature.svelte:39",
            "components/home/upgrade/Features.svelte:125",
            "components_mobile/home/upgrade/Feature.svelte:52",
        ],
        desktop: {
            difference:
                "the comparison gives the limits, and doesn't explain them or say that free files expire",
            decided: "Julian 2026-12-23",
        },
        mobile: {
            difference: "the perks list doesn't explain the limits or say that free files expire",
            decided: "Julian 2026-12-23",
        },
    },
    {
        id: "profile-diamond-perks",
        capability:
            "What Diamond gives lists more private groups, translation and swap offers (swap offers not in an app store build)",
        legacy: [
            "components/home/upgrade/Features.svelte:103",
            "components_mobile/home/upgrade/Features.svelte:122",
        ],
        ...both("someone without Diamond who picks a swap offer is offered Diamond instead"),
    },
    {
        id: "profile-edit-diamond-upsell",
        capability: "Edit profile shows someone without Diamond the Diamond upgrade box",
        legacy: ["components_mobile/home/user_profile/UserInformation.svelte:55"],
        desktop: {
            difference: "the old desktop UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
        mobile: {
            difference: "Edit profile has no Diamond box, and the You tab has the Diamond row",
            decided: "Julian 2026-12-22",
        },
    },
];
