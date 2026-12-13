// Profile and settings (#10550 phase 3): what the old trees let a user do with their own profile
// and settings, and with someone else's profile card. Diamond, the wallet and CHIT have ledgers of
// their own, as have blocking a group's members, opening a profile from the members list
// (groups) and a name of your own in a community (communities). Legacy refs are under
// frontend/app/src.

const NAME = "a new display name reaches the people you chat with";

const SUSPEND =
    "someone a moderator suspends can't send, is told why, and can ask for a human review @desktop-only";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    {
        id: "profile-display-name",
        capability: "Change your display name, seen by the people you chat with",
        legacy: [
            "components/home/profile/UserProfile.svelte:319",
            "components_mobile/home/user_profile/UserInformation.svelte:74",
        ],
        ...both(NAME),
    },
    {
        id: "profile-username",
        capability: "Change your username, checked as you type for whether it's taken",
        legacy: [
            "components/home/profile/UserProfile.svelte:311",
            "components_mobile/home/user_profile/UserInformation.svelte:70",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-bio",
        capability: "Write a bio, in markdown, shown on your profile card",
        legacy: [
            "components/home/profile/UserProfile.svelte:332",
            "components_mobile/home/user_profile/UserInformation.svelte:86",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-avatar",
        capability: "Change your profile photo",
        legacy: [
            "components/home/profile/UserProfileCard.svelte:195",
            "components_mobile/home/user_profile/UserProfileImageEditor.svelte:100",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-cover",
        capability: "Set a profile background, a premium item paid for once in CHIT",
        legacy: [
            "components/home/profile/UserProfileCard.svelte:175",
            "components_mobile/home/user_profile/UserProfileImageEditor.svelte:82",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-view",
        capability: "See someone's profile card: photo, background, bio, when they joined, CHIT",
        legacy: [
            "components/home/profile/ViewUserProfileModal.svelte:139",
            "components_mobile/home/profile/ViewUserProfileModal.svelte:105",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-open-from-message",
        capability: "Open someone's profile from a message: their avatar, name or an @mention",
        legacy: [
            "components/home/ChatMessage.svelte:580",
            "components/home/Home.svelte:276",
            "components_mobile/home/ChatMessage.svelte:648",
            "components_mobile/home/Home.svelte:175",
        ],
        desktop: { untested: "not yet" },
        mobile: {
            untested:
                "built: native/features/conversation/ConversationScreen.svelte (profile-clicked opens details/ProfileSheet)",
        },
    },
    {
        id: "profile-open-from-dm",
        capability: "Open the other person's profile from a direct chat's header",
        legacy: [
            "components/home/CurrentChatHeader.svelte:168",
            "components_mobile/home/CurrentChatHeader.svelte:173",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-badges",
        capability: "See someone's Diamond, streak and CHIT badges, and when they were last online",
        legacy: [
            "components/home/profile/UserProfileCard.svelte:151",
            "components/home/profile/UserProfileCard.svelte:78",
            "components_mobile/home/user_profile/UserProfileSummaryCard.svelte:195",
            "components_mobile/home/user_profile/UserProfileSummaryCard.svelte:70",
        ],
        desktop: { untested: "built: web/features/user/UserDialogScreen.svelte (userBadges)" },
        mobile: {
            missing:
                "the profile sheet shows CHIT earned, but no Diamond or streak badge; last online only in a DM's header",
        },
    },
    {
        id: "profile-message",
        capability: "Message someone from their profile, opening your direct chat",
        legacy: [
            "components/home/profile/ViewUserProfileModal.svelte:146",
            "components_mobile/home/profile/ViewUserProfileModal.svelte:108",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-block",
        capability: "Block someone from their profile, and unblock them",
        legacy: [
            "components/home/profile/ViewUserProfileModal.svelte:154",
            "components_mobile/home/profile/ViewUserProfileModal.svelte:124",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-suspend",
        capability: "Suspend or unsuspend someone from their profile, as a platform moderator",
        legacy: [
            "components/home/profile/ViewUserProfileModal.svelte:165",
            "components_mobile/home/profile/ViewUserProfileModal.svelte:136",
        ],
        desktop: SUSPEND,
        mobile: {
            untested:
                "built: native/features/details/Members.svelte (ProfileSheet's Suspend user); not from a message's profile sheet",
        },
    },
    {
        id: "profile-own-card",
        capability: "Go to your own profile and settings from your own profile card",
        legacy: [
            "components/home/profile/ViewUserProfileModal.svelte:150",
            "components_mobile/home/profile/ViewUserProfileModal.svelte:116",
        ],
        desktop: { untested: "built: web/features/user/UserDialogScreen.svelte" },
        mobile: { missing: "your own profile sheet has no way to the You tab" },
    },
    {
        id: "profile-stats",
        capability: "See your own stats: messages sent, time online, messages reported",
        legacy: [
            "components/home/profile/UserProfile.svelte:562",
            "components_mobile/home/user_profile/UserProfileSummary.svelte:90",
        ],
        desktop: { untested: "not yet" },
        mobile: { missing: "no stats on the You tab (#10834)" },
    },
    {
        id: "profile-copy-user-id",
        capability: "Copy your user ID, warned first that it isn't a wallet address",
        legacy: [
            "components/home/profile/UserProfile.svelte:587",
            "components_mobile/home/user_profile/UserProfileSummaryCard.svelte:274",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-voting-hotkey",
        capability: "Copy your voting hotkey, to add to a neuron",
        legacy: ["components/home/profile/UserProfile.svelte:594"],
        desktop: {
            missing: "not on the profile: only in ProposalVoteDialog, when a vote finds no neuron",
        },
        mobile: {
            missing: "not on You: only in ProposalVoteSheet, when a vote finds no neuron",
        },
    },
    {
        id: "profile-referral",
        capability: "Copy or share your referral link, with its QR code",
        legacy: [
            "components/home/profile/ReferUsers.svelte:36",
            "components_mobile/home/user_profile/UserProfileSummary.svelte:55",
            "components_mobile/home/user_profile/Share.svelte:75",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-referred",
        capability: "See the people who joined with your referral link",
        legacy: ["components/home/profile/UserProfile.svelte:445"],
        desktop: { missing: "no referred users (GAPS.md)" },
        mobile: { missing: "not built; v2 had none either" },
    },
    {
        id: "profile-theme",
        capability: "Pick light, dark or the system's theme",
        legacy: [
            "components/home/profile/ThemeSelector.svelte:56",
            "components_mobile/home/user_profile/Appearance.svelte:56",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-named-theme",
        capability: "Pick which named theme light and dark each use",
        legacy: ["components/home/profile/ThemeSelector.svelte:68"],
        desktop: { missing: "no named light and dark themes (GAPS.md)" },
        mobile: { missing: "no named themes; v2 had none either" },
    },
    {
        id: "profile-font-size",
        capability: "Change the app's font size",
        legacy: [
            "components/home/profile/UserProfile.svelte:432",
            "components_mobile/home/user_profile/Appearance.svelte:106",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-language",
        capability: "Change the app's language once signed in",
        legacy: [
            "components/home/profile/UserProfile.svelte:410",
            "components_mobile/home/user_profile/Appearance.svelte:82",
        ],
        desktop: {
            untested: "built: web/features/profile/ProfileDialogScreen.svelte (onLanguage)",
        },
        mobile: { missing: "only Welcome's language sheet, before signing in" },
    },
    {
        id: "profile-keys",
        capability: "Choose whether Enter sends, and whether double-click replies or edits",
        legacy: [
            "components/home/profile/UserProfile.svelte:451",
            "components/home/profile/UserProfile.svelte:457",
        ],
        desktop: { untested: "not yet" },
        mobile: {
            missing: "doesn't apply to touch; v2 had none either (difference to decide)",
        },
    },
    {
        id: "profile-notifications",
        capability: "Turn this device's notifications on or off",
        legacy: [
            "components/home/profile/UserProfile.svelte:464",
            "components_mobile/home/NotificationsBar.svelte:15",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-low-bandwidth",
        capability: "Turn low bandwidth mode on, so media loads only when opened",
        legacy: [
            "components/home/profile/UserProfile.svelte:474",
            "components_mobile/home/user_profile/ChatsAndVideo.svelte:66",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-hide-blocked",
        capability: "Hide messages from blocked users in groups and communities too",
        legacy: [
            "components/home/profile/UserProfile.svelte:480",
            "components_mobile/home/user_profile/ChatsAndVideo.svelte:73",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-call-settings",
        capability: "Choose how calls start (camera, microphone, speaker view) and the ringtone",
        legacy: [
            "components/home/profile/VideoCallSettings.svelte:33",
            "components_mobile/home/user_profile/ChatsAndVideo.svelte:82",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-restricted",
        capability: "Show offensive, adult or under-review communities and groups",
        legacy: [
            "components/home/profile/UserProfile.svelte:504",
            "components_mobile/home/user_profile/ChatsAndVideo.svelte:124",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-signin-methods",
        capability: "See the ways you can sign in to your account",
        legacy: ["components/home/profile/UserProfile.svelte:390"],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-signin-link",
        capability: "Link another way to sign in, or unlink one",
        legacy: ["components/home/profile/LinkedAuthAccounts.svelte:42"],
        desktop: { untested: "not yet; passkey and Internet Identity only (GAPS.md)" },
        mobile: { missing: "read only; linking is on the website for now (#10834)" },
    },
    {
        id: "profile-link-device",
        capability: "Get a code to sign in to this account on another device",
        legacy: ["components/home/profile/UserProfile.svelte:647"],
        desktop: { untested: "not yet" },
        mobile: { missing: "not built; v2 had none either (difference to decide)" },
    },
    {
        id: "profile-bridged",
        capability: "Link or unlink a Discord or Telegram account",
        legacy: [
            "components/home/profile/BridgedAccounts.svelte:104",
            "components_mobile/home/user_profile/LinkedAccounts.svelte:119",
        ],
        desktop: { missing: "no Discord / Telegram rows (GAPS.md)" },
        mobile: { missing: "not built (GAPS.md)" },
    },
    {
        id: "profile-storage",
        capability: "See the storage your files use against your allowance",
        legacy: ["components/home/profile/UserProfile.svelte:530"],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-clear-cache",
        capability: "Clear the cached data and restart the app",
        legacy: [
            "components/home/profile/UserProfile.svelte:625",
            "components_mobile/home/user_profile/ClearCache.svelte:47",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-bot-config",
        capability: "Copy the connection details a bot developer needs",
        legacy: [
            "components/home/profile/UserProfile.svelte:634",
            "components_mobile/home/user_profile/BotConfig.svelte:25",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-about",
        capability: "See the app's version and open its About pages",
        legacy: [
            "components/home/profile/UserProfile.svelte:609",
            "components_mobile/home/user_profile/About.svelte:106",
        ],
        desktop: { untested: "not yet" },
        mobile: { missing: "no version or About pages on the You tab (#10834)" },
    },
    {
        id: "profile-delete-account",
        capability: "Delete your account, signing in again to confirm",
        legacy: [
            "components/home/profile/UserProfile.svelte:659",
            "components_mobile/home/user_profile/DeleteAccount.svelte:68",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "profile-sign-out",
        capability: "Sign out",
        legacy: [
            "components/home/nav/MainMenu.svelte:159",
            "components_mobile/home/user_profile/UserProfileSummary.svelte:76",
        ],
        ...both({ untested: "not yet" }),
    },
];
