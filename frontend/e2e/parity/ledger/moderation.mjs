// Reporting and moderation (#10550 phase 3): reporting a message, what platform moderators review
// and do about it, and what a suspended user or a frozen chat's members see. Freezing from a
// group's or community's menu, suspending from a profile, blocking, hiding blocked users'
// messages and content filters have rows in the groups, communities and profile ledgers; a
// group's own moderators deleting messages is in permissions. Legacy refs are under
// frontend/app/src.

const REPORT = "a reported message reaches the platform moderators";
const SUSPEND =
    "someone a moderator suspends can't send, is told why, and can ask for a human review";
const FREEZE = "a group a moderator freezes is frozen for its members, until it's unfrozen";

const CSAM =
    "a message reported as child sexual content is gone for everyone at once, and the form says so first";
const DELETE_TOO =
    "reporting a message can delete it too, for those who may delete others' messages";
const MODERATORS_ONLY =
    "only a platform moderator is offered Suspend and Freeze, or can read the reports";
const READ_ONLY = "a suspended user can't send in a group, or change their profile";
const NO_MESSAGES =
    "nobody can message someone who's suspended, who can send again once a moderator lifts it";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    {
        id: "mod-report",
        capability: "Report someone else's message to the platform moderators, picking a reason",
        legacy: [
            "components/home/ChatMessageMenu.svelte:569",
            "components/home/ReportMessage.svelte:88",
            "components_mobile/home/ChatMessageOptions.svelte:715",
            "components_mobile/home/ReportMessage.svelte:105",
        ],
        ...both(REPORT),
    },
    {
        id: "mod-report-delete",
        capability: "Delete the reported message too, where you may delete others' messages",
        legacy: [
            "components/home/ReportMessage.svelte:104",
            "components_mobile/home/ReportMessage.svelte:123",
        ],
        ...both(DELETE_TOO),
    },
    {
        id: "mod-report-csam",
        capability: "Reporting child sexual content warns that the message is removed at once",
        legacy: [
            "components/home/ReportMessage.svelte:97",
            "components_mobile/home/ReportMessage.svelte:120",
        ],
        ...both(CSAM),
    },
    {
        id: "mod-report-sent",
        capability: "Told the report reached the platform moderators, or that it didn't",
        legacy: [
            "components/home/ReportMessage.svelte:64",
            "components_mobile/home/ReportMessage.svelte:68",
        ],
        ...both(REPORT),
    },
    {
        id: "mod-report-card",
        capability:
            "See a report in the moderation channel: sender, reporters, categories, excerpt and a link",
        legacy: [
            "components/home/ChatMessageContent.svelte:175",
            "components/home/ModerationReportContent.svelte:88",
            "components_mobile/home/ModerationReportContent.svelte:77",
        ],
        desktop:
            "moderators judge a report from its card, once they've seen its media, and an operator records its filing with the NCA",
        mobile: "moderators judge a report from its card, once they've seen its media, and an operator records its filing with the NCA",
    },
    {
        id: "mod-report-hash-matches",
        capability: "See the hash lists a report's media matched, on its card",
        legacy: [
            "components/home/ModerationReportContent.svelte:88",
            "components_mobile/home/ModerationReportContent.svelte:77",
        ],
        ...both({ covered: "app/src/logic/moderation/moderationReport.spec.ts" }),
    },
    {
        id: "mod-report-verdict",
        capability:
            "Uphold a report, uphold it as CSAM with its imminent threat noted, or dismiss it",
        legacy: [
            "components/home/ModerationReportContent.svelte:311",
            "components_mobile/home/ModerationReportContent.svelte:338",
        ],
        desktop:
            "moderators judge a report from its card, once they've seen its media, and an operator records its filing with the NCA",
        mobile: "moderators judge a report from its card, once they've seen its media, and an operator records its filing with the NCA",
    },
    {
        id: "mod-report-media",
        capability: "Review a report's media before the verdict, and see who has viewed it",
        legacy: [
            "components/home/ModerationReportContent.svelte:198",
            "components/home/ModerationReportContent.svelte:206",
            "components_mobile/home/ModerationReportContent.svelte:295",
        ],
        desktop:
            "moderators judge a report from its card, once they've seen its media, and an operator records its filing with the NCA",
        mobile: "moderators judge a report from its card, once they've seen its media, and an operator records its filing with the NCA",
    },
    {
        id: "mod-report-nca",
        capability: "Record a report filed with the NCA by hand, from its card",
        legacy: [
            "components/home/ModerationReportContent.svelte:394",
            "components_mobile/home/ModerationReportContent.svelte:171",
        ],
        desktop:
            "moderators judge a report from its card, once they've seen its media, and an operator records its filing with the NCA",
        mobile: "moderators judge a report from its card, once they've seen its media, and an operator records its filing with the NCA",
    },
    {
        id: "mod-report-nca-auto",
        capability: "File a report with the NCA from its card, through the reporter service",
        legacy: [
            "components/home/ModerationReportContent.svelte:384",
            "components_mobile/home/ModerationReportContent.svelte:171",
        ],
        ...both({ covered: "app/src/logic/moderation/ncaFilingForm.svelte.spec.ts" }),
    },
    {
        id: "mod-reported-message",
        capability: "See who made a report on an older reported-message card, when and why",
        legacy: [
            "components/home/ReportedMessageContent.svelte:42",
            "components_mobile/home/ChatMessageContent.svelte:214",
        ],
        ...both({ covered: "app/src/logic/moderation/reportedMessage.spec.ts" }),
    },
    {
        id: "mod-reported-message-steps",
        capability: "Step through an older reported-message card's reports, one at a time",
        legacy: [
            "components/home/ReportedMessageContent.svelte:42",
            "components_mobile/home/ChatMessageContent.svelte:214",
        ],
        ...both({
            byHand: "the backend no longer makes these cards, so only a chat with old ones has any",
        }),
    },
    {
        id: "mod-csea-checklist",
        capability:
            "Work through the NCA report checklist at /csea-reporting; anyone else is told where to report",
        legacy: [
            "components/Router.svelte:96",
            "components/landingpages/CseaReportingPage.svelte:42",
        ],
        desktop:
            "moderators judge a report from its card, once they've seen its media, and an operator records its filing with the NCA",
        mobile: "moderators judge a report from its card, once they've seen its media, and an operator records its filing with the NCA",
    },
    {
        id: "mod-suspend-dm",
        capability: "Suspend the other person from a direct chat's menu, with a reason",
        legacy: [
            "components/home/CurrentChatMenu.svelte:716",
            "components/home/SuspendModal.svelte:47",
            "components_mobile/home/CurrentChatMenu.svelte:223",
            "components_mobile/home/SuspendModal.svelte:43",
        ],
        desktop: SUSPEND,
        mobile: SUSPEND,
    },
    {
        id: "mod-unsuspend-dm",
        capability: "Lift the other person's suspension from a direct chat's menu",
        legacy: [
            "components/home/CurrentChatMenu.svelte:716",
            "components_mobile/home/CurrentChatMenu.svelte:223",
        ],
        ...both(NO_MESSAGES),
    },
    {
        id: "mod-moderators-only",
        capability:
            "A direct chat's menu offers Suspend, and a group's Freeze, to platform moderators only, and only they can read the reports",
        legacy: [
            "components/home/CurrentChatMenu.svelte:716",
            "components_mobile/home/CurrentChatMenu.svelte:223",
        ],
        ...both(MODERATORS_ONLY),
    },
    {
        id: "mod-suspended-notice",
        capability: "A suspended user is told why, until when, and how to appeal",
        legacy: [
            "components/home/Home.svelte:280",
            "components/SuspendedModal.svelte:44",
            "components_mobile/home/Home.svelte:179",
            "components_mobile/SuspendedModal.svelte:47",
        ],
        desktop: SUSPEND,
        mobile: SUSPEND,
    },
    {
        id: "mod-suspended-contest",
        capability: "A suspended user can ask for a human review of an automated sanction",
        legacy: [
            "components/SuspendedModal.svelte:62",
            "components_mobile/SuspendedModal.svelte:67",
        ],
        desktop: SUSPEND,
        mobile: SUSPEND,
    },
    {
        id: "mod-suspended-readonly",
        capability: "A suspended user can't send messages",
        legacy: [
            "components/home/CurrentChat.svelte:358",
            "components_mobile/home/CurrentChat.svelte:304",
        ],
        ...both(READ_ONLY),
    },
    {
        id: "mod-suspended-profile",
        capability: "A suspended user can't edit their profile",
        legacy: [
            "components/home/profile/UserProfile.svelte:136",
            "components_mobile/home/user_profile/UserInformation.svelte:29",
        ],
        ...both(READ_ONLY),
    },
    {
        id: "mod-suspended-label",
        capability: "Someone's suspended account says so in your direct chat's header",
        legacy: [
            "components/home/ChatSubtext.svelte:23",
            "components/home/profile/UserProfileCard.svelte:217",
            "components_mobile/home/ChatSubtext.svelte:22",
        ],
        ...both(
            "nobody can message someone who's suspended, who can send again once a moderator lifts it",
        ),
    },
    {
        id: "mod-recipient-suspended",
        capability: "A direct chat with a suspended user can't be sent to",
        legacy: [
            "components/home/MessageEntry.svelte:480",
            "components_mobile/home/MessageEntry.svelte:729",
        ],
        ...both(NO_MESSAGES),
    },
    {
        id: "mod-frozen-composer",
        capability: "Members of a frozen group can't send: it says it's frozen",
        legacy: [
            "components/home/MessageEntry.svelte:465",
            "components_mobile/home/MessageEntry.svelte:712",
        ],
        desktop: FREEZE,
        mobile: FREEZE,
    },
    {
        id: "mod-frozen-community-composer",
        capability:
            "Members of a frozen community can't send in its channels: they say they're frozen",
        legacy: [
            "components/home/MessageEntry.svelte:465",
            "components_mobile/home/MessageEntry.svelte:712",
        ],
        ...both(
            "a community a moderator freezes has its embedded channel's page taken away and its channels closed to messages, until it's unfrozen",
        ),
    },
    {
        id: "mod-frozen-timeline",
        capability: "A group's timeline shows who froze or unfroze it, and why",
        legacy: [
            "components/home/ChatEvent.svelte:203",
            "components_mobile/home/ChatEvent.svelte:201",
        ],
        ...both("a group a moderator freezes is frozen for its members, until it's unfrozen"),
    },
    {
        id: "mod-frozen-external",
        capability: "A frozen embedded channel's page is replaced by a notice",
        legacy: [
            "components/home/ExternalContent.svelte:105",
            "components_mobile/home/ExternalContent.svelte:105",
        ],
        desktop:
            "a community a moderator freezes has its embedded channel's page taken away and its channels closed to messages, until it's unfrozen",
        mobile: "a community a moderator freezes has its embedded channel's page taken away and its channels closed to messages, until it's unfrozen",
    },
    {
        id: "mod-freeze-preview",
        capability: "Freeze or unfreeze a group, or a channel's community, from its preview",
        legacy: ["components/home/PreviewFooter.svelte:66"],
        desktop: FREEZE,
        mobile: FREEZE,
    },
    {
        id: "mod-console-hooks",
        capability: "Moderators' console hook to delete a frozen group",
        legacy: ["components/App.svelte:127"],
        desktop: "a moderator can delete a frozen group from the browser's console",
        mobile: {
            difference: "the hooks are developer-console functions, and a phone has no console",
            decided: "Julian 2026-12-15",
        },
    },
    {
        id: "mod-console-hooks-other",
        capability: "Moderators' console hooks for any message, flags, filters and the reports",
        legacy: ["components/App.svelte:127"],
        desktop: { covered: "app/src/logic/moderation/consoleHooks.spec.ts" },
        mobile: {
            difference: "the hooks are developer-console functions, and a phone has no console",
            decided: "Julian 2026-12-15",
        },
    },
    {
        id: "mod-authority-register",
        capability: "See the register of NCA filings, due and filed (operators)",
        legacy: [
            "components/home/admin/Admin.svelte:95",
            "components/home/admin/AuthorityReports.svelte:51",
        ],
        desktop:
            "moderators judge a report from its card, once they've seen its media, and an operator records its filing with the NCA",
        mobile: {
            difference: "the operator console is desktop only (decided 2026-11-26)",
            decided: "Julian 2026-12-15",
        },
    },
    {
        id: "mod-authority-register-order",
        capability: "The register of NCA filings has overdue and due soon first",
        legacy: ["components/home/admin/AuthorityReports.svelte:51"],
        desktop: { covered: "app/src/logic/admin/authorityReports.svelte.spec.ts" },
        mobile: {
            difference: "the operator console is desktop only (decided 2026-11-26)",
            decided: "Julian 2026-12-15",
        },
    },
    {
        id: "mod-referral-config",
        capability:
            "Set when reports go for human review, and legal holds on vaulted evidence (operators)",
        legacy: [
            "components/home/admin/OperatorFunctions.svelte:282",
            "components/home/admin/OperatorFunctions.svelte:308",
        ],
        desktop:
            "moderators judge a report from its card, once they've seen its media, and an operator records its filing with the NCA",
        mobile: {
            difference: "the operator console is desktop only (decided 2026-11-26)",
            decided: "Julian 2026-12-15",
        },
    },
];
