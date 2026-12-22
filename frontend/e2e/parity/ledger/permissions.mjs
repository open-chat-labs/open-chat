// Roles and permissions (#10550 phase 3): who may change whose role, the permissions a group,
// channel or community sets and who may set them, and what a member is offered as their role and
// those permissions allow. The rows other ledgers leave to this area are marked with their ids.
// Most rules are shared (@client's utils/chat, utils/community, utils/members), the native members
// screen adding its own cap. Legacy refs are under frontend/app/src.

const ROLE = "a member the owner makes an admin can pin messages";
const READ_ONLY = "a member can't send in a group only admins may send in, until they're made one";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    {
        id: "perm-role-change",
        capability:
            "Change a member's role with the change-roles permission (a community's roles: owner, admin, member)",
        legacy: [
            "components/home/groupdetails/Member.svelte:129",
            "components_mobile/home/membership/Member.svelte:95",
        ],
        ...both(ROLE),
    },
    {
        id: "perm-make-owner",
        capability: "Make another member an owner (owners only)",
        legacy: [
            "components/home/groupdetails/Member.svelte:112",
            "components_mobile/home/membership/Member.svelte:87",
        ],
        desktop: { untested: "not yet (asks to confirm first; the old trees didn't)" },
        mobile: { untested: "not yet" },
    },
    {
        id: "perm-role-peer",
        capability:
            "Change the role of, or remove, a member with your own role (an owner demotes a co-owner)",
        legacy: [
            "components/home/groupdetails/Members.svelte:272",
            "components_mobile/home/membership/MemberList.svelte:29",
        ],
        desktop: { untested: "not yet" },
        mobile: {
            untested:
                "built: native/features/details/Members.svelte (memberMenu: a peer's row, and your own to step down)",
        },
    },
    {
        id: "perm-step-down",
        capability: "Step down from your own role (refused for the only owner)",
        legacy: [
            "components/home/groupdetails/Members.svelte:263",
            "components_mobile/home/membership/MemberList.svelte:29",
        ],
        desktop: { untested: "not yet (the only owner is told so instead)" },
        mobile: {
            untested:
                "built: native/features/details/Members.svelte (memberMenu: a peer's row, and your own to step down)",
        },
    },
    {
        id: "perm-remove-block",
        capability:
            "Remove and block offered only with the remove-members permission, block only in a public group or community",
        legacy: [
            "components/home/groupdetails/Members.svelte:100",
            "components_mobile/home/membership/LapsedList.svelte:34",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "perm-edit-details",
        capability: "Settings, rules and gates editable only with the edit-group-info permission",
        legacy: [
            "components/home/groupdetails/GroupDetails.svelte:18",
            "components_mobile/home/groupdetails/GroupDetails.svelte:97",
        ],
        desktop: { untested: "not yet" },
        mobile: { untested: "not yet" },
    },
    {
        id: "perm-view",
        capability: "Every member can see the group's, channel's or community's permissions",
        legacy: [
            "components/home/groupdetails/GroupDetailsBody.svelte:181",
            "components/home/communities/details/CommunityDetails.svelte:124",
            "components_mobile/home/groupdetails/GroupDetails.svelte:305",
            "components_mobile/home/communities/details/CommunitySummary.svelte:221",
        ],
        desktop: {
            untested:
                "built: Manage's Permissions page, read only for someone who can't edit (logic/groupOrCommunity/manage.svelte.ts manageNav)",
        },
        // a community's, which v3 mobile shows only to those who can edit it, is perm-view-community
        mobile: {
            untested:
                "built: native/features/details/GroupDetails.svelte (Permissions, read only), a group's and a channel's",
        },
    },
    {
        id: "perm-owner-only",
        capability: "Only the owner can change permissions; an admin sees them read only",
        legacy: [
            "components/home/createOrUpdateGroup/CreateOrUpdateGroup.svelte:132",
            "components/home/communities/edit/Edit.svelte:122",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "perm-set-general",
        capability:
            "Set who may change roles, edit, invite, remove or block, delete messages, pin, react, mention @everyone and start calls",
        legacy: [
            "components/home/GroupPermissionsEditor.svelte:53",
            "components_mobile/home/createOrUpdateGroup/Permissions.svelte:198",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "perm-set-tip-add",
        capability:
            "Set who may tip messages, and who may add members to a private community's channel",
        legacy: [
            "components/home/GroupPermissionsEditor.svelte:62",
            "components/home/GroupPermissionsEditor.svelte:92",
            "components_mobile/home/createOrUpdateGroup/Permissions.svelte:208",
            "components_mobile/home/createOrUpdateGroup/Permissions.svelte:246",
        ],
        desktop: {
            untested:
                "built: web/features/group/ManageSettings.svelte (settings.adapter.ts tipMessages; addMembers where showsAddMembers)",
        },
        mobile: {
            untested:
                "built: native/features/groupSettings/PermissionsPage.svelte (settings.adapter.ts generalRows)",
        },
    },
    {
        id: "perm-set-message-types",
        capability: "Set who may send messages, by default and per message type",
        legacy: [
            "components/home/GroupPermissionsEditor.svelte:100",
            "components_mobile/home/createOrUpdateGroup/Permissions.svelte:257",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "perm-set-threads",
        capability: "Give threads permissions of their own",
        legacy: [
            "components/home/GroupPermissionsEditor.svelte:160",
            "components_mobile/home/createOrUpdateGroup/Permissions.svelte:268",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "perm-at-creation",
        capability: "Set a group's permissions while creating it",
        legacy: [
            "components/home/createOrUpdateGroup/CreateOrUpdateGroup.svelte:216",
            "components_mobile/home/createOrUpdateGroup/GroupInfo.svelte:348",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "perm-community-set",
        capability:
            "Set a community's permissions: roles, edit, invite, remove, public and private channels, user groups",
        legacy: [
            "components/home/communities/edit/PermissionsEditor.svelte:18",
            "components_mobile/home/communities/createOrUpdate/Permissions.svelte:34",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "perm-community-at-creation",
        capability: "Set a community's or channel's permissions while creating it",
        legacy: [
            "components/home/communities/edit/Edit.svelte:122",
            "components/home/createOrUpdateGroup/CreateOrUpdateGroup.svelte:132",
            "components_mobile/home/communities/createOrUpdate/Permissions.svelte:34",
        ],
        desktop: { untested: "not yet" },
        mobile: { untested: "not yet" },
    },
    {
        id: "perm-community-create",
        capability:
            "New channel and user groups offered only where the community's permissions allow",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:46",
            "components/home/communities/details/UserGroups.svelte:131",
            "components_mobile/home/communities/CommunityMenu.svelte:28",
            "components_mobile/home/communities/details/UserGroupSummary.svelte:53",
        ],
        desktop: { untested: "not yet" },
        mobile: {
            difference: "only those who may edit the community reach New channel and user groups",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "perm-composer-read-only",
        capability: "The composer is read only for a member who may send nothing",
        legacy: [
            "components/home/MessageEntry.svelte:484",
            "components_mobile/home/MessageEntry.svelte:733",
        ],
        ...both(READ_ONLY),
    },
    {
        // polls.mjs poll-permission
        id: "perm-message-types-offered",
        capability:
            "Only the message types the reader may send are offered (attach, GIF, voice, poll, crypto, prize, swap)",
        legacy: [
            "components/home/MessageActions.svelte:139",
            "components/home/CurrentChat.svelte:188",
            "components_mobile/home/CustomMessageTrigger.svelte:191",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        // pins.mjs pin-permission
        id: "perm-pin",
        capability: "Pin and unpin offered only with the pin-messages permission",
        legacy: [
            "components/home/CurrentChat.svelte:365",
            "components_mobile/home/CurrentChat.svelte:311",
        ],
        ...both(ROLE),
    },
    {
        // messaging.mjs msg-delete-others
        id: "perm-delete-others",
        capability: "Delete someone else's message with the delete-messages permission",
        legacy: [
            "components/home/ChatMessageMenu.svelte:553",
            "components_mobile/home/ChatMessageOptions.svelte:708",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        // threads.mjs thread-permission
        id: "perm-thread-reply",
        capability: "Reply in a thread only as the chat's thread permissions allow",
        legacy: [
            "components/home/CurrentChat.svelte:368",
            "components_mobile/home/CurrentChat.svelte:314",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "perm-react",
        capability: "React offered only with the react permission",
        legacy: [
            "components/home/CurrentChat.svelte:369",
            "components_mobile/home/CurrentChat.svelte:315",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "perm-tip",
        capability: "Tip offered only with the tip-messages permission",
        legacy: [
            "components/home/CurrentChat.svelte:370",
            "components_mobile/home/CurrentChat.svelte:316",
        ],
        desktop: { untested: "not yet" },
        mobile: { untested: "not yet" },
    },
    {
        // messaging.mjs msg-mention-groups (@everyone)
        id: "perm-everyone",
        capability: "@everyone offered only with the mention-all-members permission",
        legacy: [
            "components/home/MessageEntry.svelte:513",
            "components_mobile/home/MessageEntry.svelte:834",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "perm-video-call",
        capability: "Starting a call offered only with the start-calls permission",
        legacy: [
            "components/home/CurrentChatMenu.svelte:121",
            "components_mobile/home/CurrentChatHeader.svelte:57",
        ],
        ...both({ untested: "not yet" }),
    },

    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "perm-view-community",
        capability: "Every member can see a community's permissions",
        legacy: [
            "components/home/communities/details/CommunityDetails.svelte:124",
            "components_mobile/home/communities/details/CommunitySummary.svelte:221",
        ],
        desktop: {
            untested:
                "built: Manage's Permissions page, read only for someone who can't edit (logic/groupOrCommunity/manage.svelte.ts manageNav)",
        },
        mobile: {
            difference: "a member's details show channels, rules and access gates, not permissions",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "perm-add-members-at-creation",
        capability: "Set who may add members while making a channel in a private community",
        legacy: [
            "components_mobile/home/createOrUpdateGroup/Permissions.svelte:208",
            "components/home/GroupPermissionsEditor.svelte:65",
        ],
        desktop: {
            difference: "who may add members is set once the channel exists",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "who may add members is set once the channel exists",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "perm-public-everyone",
        capability: "A new public group starts with @everyone kept to admins",
        legacy: ["components/home/GroupPermissionsEditor.svelte:37"],
        desktop: { missing: "#11235" },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },
    {
        id: "perm-public-calls",
        capability: "A new public group starts with starting calls kept to admins",
        legacy: ["components/home/createOrUpdateGroup/CreateOrUpdateGroup.svelte:141"],
        desktop: {
            difference: "any member can start a call by default",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },
];
