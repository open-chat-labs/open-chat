// Groups (#10550 phase 3): what the old trees let a user do with a group as a whole: making one,
// its details, its members, inviting and joining, leaving and deleting, and how it sits in the
// chat list. Roles, permissions and access gates have ledgers of their own. Legacy refs are under
// frontend/app/src.

const JOIN_INVITED =
    "someone invited to a private group joins it, and the members see what they send";

const CREATE = "a group made in the app reaches the person invited to it";
const RENAME = "a group's new name reaches its members";
const LEAVE = "someone who leaves a group is gone from it, and from its members";
const DELETE = "a group its owner deletes is gone from its members' chats";
const PUBLIC = "a public group a Diamond member makes can be found and joined by anyone";

const FREEZE = "a group a moderator freezes is frozen for its members @desktop-only";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    {
        id: "group-create",
        capability: "Create a group with a name, description and photo, inviting people",
        legacy: [
            "components/home/communities/GroupChatsMenu.svelte:57",
            "components/home/createOrUpdateGroup/CreateOrUpdateGroup.svelte:295",
            "components_mobile/home/NewMessage.svelte:180",
            "components_mobile/home/createOrUpdateGroup/GroupInfo.svelte:392",
        ],
        ...both(CREATE),
    },
    {
        id: "group-public",
        capability: "Make a group public (Diamond) or private, at creation or later, asked first",
        legacy: [
            "components/home/VisibilityControl.svelte:118",
            "components/home/createOrUpdateGroup/CreateOrUpdateGroup.svelte:148",
            "components_mobile/home/createOrUpdateGroup/GroupInfo.svelte:235",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "group-history",
        capability: "Hide the chat history from new members, at creation",
        legacy: [
            "components/home/VisibilityControl.svelte:138",
            "components_mobile/home/createOrUpdateGroup/GroupInfo.svelte:251",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "group-preview-non-members",
        capability: "Let non-members see a public group's messages",
        legacy: ["components/home/VisibilityControl.svelte:184"],
        desktop: { missing: "only an embedded channel offers it; v2 had none either" },
        mobile: { missing: "not offered; v2 had none either" },
    },
    {
        id: "group-disappearing",
        capability: "Disappearing messages for a group, at creation or later (owners)",
        legacy: [
            "components/home/VisibilityControl.svelte:161",
            "components_mobile/home/createOrUpdateGroup/GroupInfo.svelte:258",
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
        ...both({ untested: "not yet" }),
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
        desktop: {
            missing: "no Stats page: waits on data the backend doesn't keep (GAPS.md)",
        },
        mobile: { missing: "Manage's Stats is a placeholder, an open question (GAPS.md)" },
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
        ...both({ untested: "not yet" }),
    },
    {
        id: "group-remove-member",
        capability: "Remove a member from a group",
        legacy: [
            "components/home/groupdetails/Member.svelte:227",
            "components_mobile/home/membership/Member.svelte:141",
        ],
        ...both({ untested: "not yet" }),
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
        desktop: {
            missing:
                "the invited are listed under Invite & share's Pending, but an invite can't be cancelled (web/features/group/ManageInvite.svelte)",
        },
        mobile: { untested: "not yet" },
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
        desktop: { untested: "not yet (reset doesn't ask first, #10821)" },
        mobile: { untested: "not yet" },
    },
    {
        id: "group-link",
        capability: "Copy or share a group's link",
        legacy: [
            "components/home/CurrentChatMenu.svelte:434",
            "components/home/InviteUsersWithLink.svelte:133",
            "components_mobile/home/CurrentChatMenu.svelte:163",
            "components_mobile/home/groupdetails/GroupDetails.svelte:284",
        ],
        desktop: { untested: "not yet (needs clipboard permission)" },
        mobile: { untested: "not yet (Invite people's link tab; needs clipboard permission)" },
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
            "components/home/CurrentChatMenu.svelte:636",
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
            "components/home/CurrentChatMenu.svelte:652",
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
            "components/home/CurrentChatMenu.svelte:662",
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
            "components/home/CurrentChatMenu.svelte:415",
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
            "components/home/CurrentChatMenu.svelte:559",
            "components_mobile/home/CurrentChatMenu.svelte:218",
            "components_mobile/home/groupdetails/GroupDetails.svelte:252",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "group-mute-everyone",
        capability: "Mute @everyone mentions in a group",
        legacy: [
            "components/home/CurrentChatMenu.svelte:578",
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
            "components/home/CurrentChatMenu.svelte:614",
            "components_mobile/home/CurrentChatMenu.svelte:194",
        ],
        desktop: FREEZE,
        mobile: { missing: "no moderator freeze in the native tree" },
    },
];
