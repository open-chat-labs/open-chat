// Groups (#10550 phase 3): what the old trees let a user do with a group as a whole: making one,
// its details, its members, inviting and joining, leaving and deleting, and how it sits in the
// chat list. Roles, permissions and access gates have ledgers of their own. Legacy refs are under
// frontend/app/src.

const JOIN_INVITED =
    "someone invited to a private group joins it, and the members see what they send";

const CREATE = "a group made in the app reaches the person invited to it";
const INVITE_CANCEL = "an invite its sender cancels is gone";
const RENAME = "a group's new name reaches its members";
const REMOVE = "an admin can remove a member, but can't change or remove the owner";
const LEAVE = "someone who leaves a group is gone from it, and from its members";
const MEMBER_PROFILE = "a member clicked in a group's members list opens their profile";
const DELETE = "a group its owner deletes is gone from its members' chats";
const PUBLIC = "a public group a Diamond member makes can be found and joined by anyone";

const FREEZE = "a group a moderator freezes is frozen for its members, until it's unfrozen";

const ACCEPT_RULES =
    "rules changed after a member accepted them are asked for before their next message goes";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    {
        id: "group-create",
        capability: "Create a group with a name, description and photo, inviting people",
        legacy: [
            "components/home/communities/GroupChatsMenu.svelte:57",
            "components/home/createOrUpdateGroup/CreateOrUpdateGroup.svelte:295",
            "components_mobile/home/NewMessage.svelte:180",
            "components_mobile/home/createOrUpdateGroup/GroupInfo.svelte:393",
        ],
        ...both(CREATE),
    },
    {
        id: "group-public",
        capability: "Make a group public (Diamond) or private, at creation or later, asked first",
        legacy: [
            "components/home/VisibilityControl.svelte:119",
            "components/home/createOrUpdateGroup/CreateOrUpdateGroup.svelte:148",
            "components_mobile/home/createOrUpdateGroup/GroupInfo.svelte:236",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "group-history",
        capability: "Hide the chat history from new members, at creation",
        legacy: [
            "components/home/VisibilityControl.svelte:139",
            "components_mobile/home/createOrUpdateGroup/GroupInfo.svelte:252",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "group-preview-non-members",
        capability: "Let non-members see a public group's messages",
        legacy: ["components/home/VisibilityControl.svelte:185"],
        desktop: { missing: "#11013" },
        mobile: { missing: "#11013" },
    },
    {
        id: "group-disappearing",
        capability: "Disappearing messages for a group, at creation or later (owners)",
        legacy: [
            "components/home/VisibilityControl.svelte:162",
            "components_mobile/home/createOrUpdateGroup/GroupInfo.svelte:259",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "group-rules",
        capability: "Set a group's rules, and ask members to accept them again",
        legacy: [
            "components/home/RulesEditor.svelte:58",
            "components/home/RulesEditor.svelte:78",
            "components_mobile/home/Rules.svelte:93",
            "components_mobile/home/Rules.svelte:101",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "group-accept-rules",
        capability: "Accept a group's rules before sending in it",
        legacy: [
            "components/home/AcceptRulesModal.svelte:20",
            "components_mobile/home/AcceptRulesModal.svelte:20",
        ],
        ...both(ACCEPT_RULES),
    },
    {
        id: "group-edit",
        capability: "Edit a group's name, description and photo",
        legacy: [
            "components/home/groupdetails/GroupDetailsHeader.svelte:38",
            "components_mobile/home/groupdetails/GroupDetails.svelte:205",
        ],
        ...both(RENAME),
    },
    {
        id: "group-details",
        capability: "See a group's details: description, visibility, history, rules",
        legacy: [
            "components/home/groupdetails/GroupDetailsBody.svelte:67",
            "components_mobile/home/groupdetails/GroupDetails.svelte:218",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "group-stats",
        capability: "See a group's stats",
        legacy: [
            "components/home/groupdetails/GroupDetailsBody.svelte:193",
            "components_mobile/home/groupdetails/GroupDetails.svelte:334",
        ],
        desktop: { missing: "#11011" },
        mobile: { missing: "#11011" },
    },
    {
        id: "group-members",
        capability: "List and search a group's members",
        legacy: [
            "components/home/groupdetails/Members.svelte:197",
            "components_mobile/home/membership/MembersSummary.svelte:57",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "group-member-profile",
        capability: "Open a member's profile from the members",
        legacy: [
            "components/home/groupdetails/User.svelte:73",
            "components_mobile/home/User.svelte:106",
        ],
        desktop: MEMBER_PROFILE,
        mobile: MEMBER_PROFILE,
    },
    {
        id: "group-remove-member",
        capability: "Remove a member from a group",
        legacy: [
            "components/home/groupdetails/Member.svelte:227",
            "components_mobile/home/membership/Member.svelte:141",
        ],
        ...both(REMOVE),
    },
    {
        id: "group-block-member",
        capability: "Block a member of a public group, and unblock them",
        legacy: [
            "components/home/groupdetails/Member.svelte:215",
            "components/home/groupdetails/BlockedUser.svelte:42",
            "components_mobile/home/membership/Member.svelte:136",
            "components_mobile/home/membership/BlockedUser.svelte:21",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "group-invite",
        capability: "Invite people to a group by searching for them",
        legacy: [
            "components/home/groupdetails/InviteUsersBody.svelte:196",
            "components_mobile/home/membership/InviteAndShare.svelte:56",
        ],
        ...both(CREATE),
    },
    {
        id: "group-invite-cancel",
        capability: "See who's been invited, and cancel an invite",
        legacy: [
            "components/home/groupdetails/InvitedUser.svelte:46",
            "components_mobile/home/membership/InvitedUser.svelte:20",
        ],
        ...both(INVITE_CANCEL),
    },
    {
        id: "group-invite-link",
        capability: "Turn a private group's invite link on or off, or reset it",
        legacy: [
            "components/home/InviteUsersWithLink.svelte:114",
            "components/home/InviteUsersWithLink.svelte:149",
            "components_mobile/home/membership/Share.svelte:59",
            "components_mobile/home/membership/Share.svelte:83",
        ],
        desktop: { untested: "not yet" },
        mobile: { untested: "not yet" },
    },
    {
        id: "group-link",
        capability: "Copy or share a group's link",
        legacy: [
            "components/home/CurrentChatMenu.svelte:427",
            "components/home/InviteUsersWithLink.svelte:133",
            "components_mobile/home/CurrentChatMenu.svelte:153",
            "components_mobile/home/groupdetails/GroupDetails.svelte:284",
        ],
        desktop: { untested: "not yet (needs clipboard permission)" },
        mobile: {
            untested:
                "not yet (Invite people's link tab, for a public chat's members and those who may invite by link; the chat menu has no Copy link, as designed; needs clipboard permission)",
        },
    },
    {
        id: "group-join-link",
        capability: "Join a private group through its invite link",
        legacy: [
            "../../openchat-client/src/openchat.ts:5304",
            "components/home/PreviewFooter.svelte:86",
            "components_mobile/home/PreviewFooter.svelte:72",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "group-find",
        capability: "Find a public group by searching for it",
        legacy: [
            "components/home/ChatListSearch.svelte:120",
            "components_mobile/home/ChatListSearch.svelte:91",
        ],
        ...both(PUBLIC),
    },
    {
        id: "group-join-public",
        capability: "Preview a public group and join it",
        legacy: [
            "components/home/PreviewFooter.svelte:86",
            "components_mobile/home/PreviewFooter.svelte:72",
        ],
        ...both(PUBLIC),
    },
    {
        id: "group-join-invited",
        capability: "Join a private group you've been invited to",
        legacy: [
            "components/home/PreviewFooter.svelte:86",
            "components_mobile/home/PreviewFooter.svelte:72",
        ],
        ...both(JOIN_INVITED),
    },
    {
        id: "group-decline",
        capability: "Leave a preview, declining a private group's invite",
        legacy: [
            "components/home/PreviewFooter.svelte:78",
            "components_mobile/home/PreviewFooter.svelte:60",
        ],
        desktop: { untested: "not yet" },
        mobile: { untested: "built: native/features/join/JoinBar.svelte (Decline)" },
    },
    {
        id: "group-leave",
        capability: "Leave a group",
        legacy: [
            "components/home/CurrentChatMenu.svelte:629",
            "components/home/ChatSummary.svelte:572",
            "components_mobile/home/ChatSummary.svelte:367",
            "components_mobile/home/groupdetails/GroupDetails.svelte:426",
        ],
        ...both(LEAVE),
    },
    {
        id: "group-delete",
        capability: "Delete a group (its owner)",
        legacy: [
            "components/home/groupdetails/AdvancedSection.svelte:28",
            "components_mobile/home/groupdetails/GroupDetails.svelte:403",
        ],
        desktop: DELETE,
        mobile: DELETE,
    },
    {
        id: "group-convert",
        capability: "Convert a group to a community",
        legacy: [
            "components/home/CurrentChatMenu.svelte:645",
            "components_mobile/home/groupdetails/GroupDetails.svelte:353",
        ],
        desktop: { untested: "not yet" },
        mobile: {
            untested: "built: native/features/details/MoveGroup.svelte (Convert to community)",
        },
    },
    {
        id: "group-import",
        capability: "Import a group into a community you own",
        legacy: [
            "components/home/CurrentChatMenu.svelte:655",
            "components_mobile/home/groupdetails/GroupDetails.svelte:379",
        ],
        desktop: { untested: "not yet" },
        mobile: {
            untested: "built: native/features/details/MoveGroup.svelte (Import into community)",
        },
    },
    {
        id: "group-favourite",
        capability: "Add a group to favourites, and take it out",
        legacy: [
            "components/home/CurrentChatMenu.svelte:408",
            "components_mobile/home/ChatSummary.svelte:282",
            "components_mobile/home/groupdetails/GroupDetails.svelte:238",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "group-pin",
        capability: "Pin a group to the top of the chat list",
        legacy: [
            "components/home/ChatSummary.svelte:441",
            "components_mobile/home/ChatSummary.svelte:297",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "group-mute",
        capability: "Mute a group's notifications",
        legacy: [
            "components/home/CurrentChatMenu.svelte:552",
            "components_mobile/home/CurrentChatMenu.svelte:208",
            "components_mobile/home/groupdetails/GroupDetails.svelte:252",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "group-mute-everyone",
        capability: "Mute @everyone mentions in a group",
        legacy: [
            "components/home/CurrentChatMenu.svelte:571",
            "components_mobile/home/ChatSummary.svelte:335",
            "components_mobile/home/groupdetails/GroupDetails.svelte:269",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "group-archive",
        capability: "Archive a group, out of the list until searched for or opened",
        legacy: [
            "components/home/ChatSummary.svelte:559",
            "components_mobile/home/ChatSummary.svelte:359",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "group-freeze",
        capability: "Freeze or unfreeze a group (platform moderators)",
        legacy: [
            "components/home/CurrentChatMenu.svelte:607",
            "components_mobile/home/CurrentChatMenu.svelte:184",
        ],
        desktop: FREEZE,
        mobile: FREEZE,
    },

    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "group-verified-header",
        capability: "A verified group shows its badge in the chat's header",
        legacy: [
            "components/home/CurrentChatHeader.svelte:180",
            "components_mobile/home/CurrentChatHeader.svelte:179",
        ],
        desktop: {
            untested: "built: web/features/conversation/ConversationScreen.svelte (verified)",
        },
        mobile: {
            untested: "built: native/features/conversation/ConversationScreen.svelte (verified)",
        },
    },
    {
        id: "group-verified-list",
        capability: "A verified group shows its badge on its row in the chat list",
        legacy: [
            "components/home/ChatSummary.svelte:85",
            "components_mobile/home/ChatSummary.svelte:91",
        ],
        desktop: {
            difference: "the list marks verified people only, not groups",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the list marks verified people only, not groups",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "group-convert-upgrade",
        capability:
            "Someone without Diamond who asks to convert a group to a community is offered Diamond",
        legacy: [
            "components/home/CurrentChatMenu.svelte:250",
            "components_mobile/home/groupdetails/GroupDetails.svelte:114",
        ],
        ...both(
            "someone without Diamond who asks to convert a group to a community is offered Diamond",
        ),
    },
    {
        id: "group-public-upgrade",
        capability: "Someone without Diamond making a group is offered it beside the Public switch",
        legacy: [
            "components_mobile/home/createOrUpdateGroup/GroupInfo.svelte:227",
            "components_mobile/home/DiamondUpgradeBox.svelte:20",
        ],
        desktop: {
            untested:
                "built: openchat-ui's CreateGroupDialog, its upgrade banner (web/features/group/CreateGroupDialogScreen.svelte onUpgrade)",
        },
        mobile: { missing: "#11215" },
    },
    {
        id: "group-public-edit",
        capability:
            "Make a group or channel public while editing it without Diamond, which is asked for only when making a group",
        legacy: ["components/home/VisibilityControl.svelte:46"],
        ...both({
            untested:
                "built: logic/groupOrCommunity/visibility.ts (canMakePublic, unit tested), read by web/features/group/ManageSettings.svelte and native/features/groupSettings/GeneralPage.svelte",
        }),
    },
    {
        id: "group-details-owner",
        capability: "A group's details name its current owner",
        legacy: ["components_mobile/home/groupdetails/GroupDetails.svelte:224"],
        desktop: {
            untested: "built: web/features/group/GroupPanelView.svelte (the owner byline)",
        },
        mobile: {
            difference: "the details say who created the group, and Members lists owners first",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "group-details-formatted",
        capability:
            "A group's, channel's or community's description and rules show formatted in its details, their links working",
        legacy: [
            "components/home/groupdetails/GroupDetailsBody.svelte:92",
            "components/home/communities/details/CommunityDetails.svelte:108",
        ],
        desktop: "a member can follow links in the group's description and rules",
        mobile: { untested: "built: native/features/details/TextRow.svelte (core/Markdown)" },
    },
    {
        id: "group-members-lists",
        capability: "Any member can see who is invited, lapsed or blocked",
        legacy: [
            "components/home/groupdetails/Members.svelte:204",
            "components_mobile/home/membership/BlockedList.svelte:63",
            "components_mobile/home/membership/MemberManagement.svelte:169",
        ],
        desktop: {
            difference: "only those who manage members see the invited, lapsed and blocked lists",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "only those who manage members see the invited, lapsed and blocked lists",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "group-lapsed-block",
        capability: "Block a lapsed member from the Lapsed list",
        legacy: [
            "components/home/groupdetails/LapsedUser.svelte:37",
            "components_mobile/home/membership/LapsedList.svelte:34",
        ],
        desktop: { difference: "the Lapsed list offers only Remove", decided: "Julian 2026-12-22" },
        mobile: { difference: "the Lapsed list offers only Remove", decided: "Julian 2026-12-22" },
    },
    {
        id: "group-create-crop",
        capability: "Crop the picture chosen while making a group, channel or community",
        legacy: [
            "components/EditableImageWrapper.svelte:63",
            "components/home/createOrUpdateGroup/GroupDetails.svelte:2",
            "components/home/communities/edit/Details.svelte:2",
        ],
        desktop: {
            difference:
                "the picture is cropped to its centre, and a group's settings can crop it again",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            untested:
                "built: native/features/groupSettings/GeneralPage.svelte, communitySettings/CommunityGeneralPage.svelte (the crop sheet)",
        },
    },
    {
        id: "group-webhook-crop",
        capability: "Crop the picture chosen for a webhook",
        legacy: [
            "components/EditableImageWrapper.svelte:63",
            "components/bots/WebhookModal.svelte:22",
            "components_mobile/EditableImageWrapper.svelte:62",
            "components_mobile/bots/WebhookModal.svelte:196",
        ],
        desktop: {
            difference: "the picture is cropped to its centre",
            decided: "Julian 2026-12-22",
        },
        // no picture can be chosen at all there: bots.mjs webhook-picture
        mobile: {
            difference: "the app has no way to choose a webhook's picture, so nothing to crop",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "group-link-menu",
        capability:
            "Copy a group's or channel's link from its menu, as any member or while previewing it",
        legacy: [
            "components/home/CurrentChatMenu.svelte:427",
            "components_mobile/home/CurrentChatMenu.svelte:153",
            "components_mobile/home/groupdetails/GroupDetails.svelte:235",
        ],
        desktop: {
            untested:
                "built: web/features/conversation/conversation.adapter.ts (copyUrl, in a preview's menu too)",
        },
        mobile: {
            difference: "the chat menu has no Copy link, and sharing goes through Invite people",
            decided: "Julian 2026-12-22",
        },
    },
];
