// Communities and Explore (#10550 phase 3): what the old trees let a user do with a community as a
// whole: making and editing one, finding it in Explore, joining and leaving, its channels, members,
// invites and user groups, and how it sits in the community list. Roles, permissions and access
// gates have a ledger of their own, and so does searching in Explore (search-explore). Every row
// needs a community, and only a Diamond member can make one; the e2e pool's users aren't. Legacy
// refs are under frontend/app/src.

const FIND = "a community a Diamond member makes can be found in Explore and joined";
const LEAVE = "someone who leaves a community is gone from its members";
const CREATE =
    "a community made in the app's dialog opens once, and pressing Create again makes no second one";
const CREATE_CHANNEL =
    "a channel made in the app's dialog opens once, and pressing Create again makes no second one";
const CREATE_PHONE =
    "a community made on a phone has the channels named and the rules set, and reaches the person invited";

const both = (entry) => ({ desktop: entry, mobile: entry });

const DIAMOND = { untested: "not yet (needs a Diamond user)" };
const NOT_YET = { untested: "not yet" };

export const rows = [
    {
        id: "community-create",
        capability:
            "Create a community (Diamond) with a name, description, avatar, banner and language, inviting people",
        legacy: [
            "components/home/communities/explore/Explore.svelte:144",
            "components/home/communities/edit/Details.svelte:50",
            "components/home/communities/edit/Edit.svelte:198",
            "components_mobile/home/communities_sheet/CommunitiesSheet.svelte:95",
            "components_mobile/home/communities/createOrUpdate/CommunityInfo.svelte:178",
            "components_mobile/home/communities/createOrUpdate/CommunityInfo.svelte:232",
        ],
        desktop: CREATE,
        mobile: CREATE_PHONE,
    },
    {
        id: "community-create-upgrade",
        capability: "Someone without Diamond who asks to create a community is offered Diamond",
        legacy: [
            "components/home/communities/explore/Explore.svelte:51",
            "components_mobile/home/communities/explore/Explore.svelte:86",
        ],
        desktop: NOT_YET,
        mobile: {
            untested: "who gets the upsell is newCommunity.adapter.spec's (#10375 invariant 6)",
        },
    },
    {
        id: "community-public",
        capability: "Make a community public or private, at creation or later (owner), asked first",
        legacy: [
            "components/home/communities/edit/Edit.svelte:161",
            "components_mobile/home/communities/createOrUpdate/CommunityInfo.svelte:222",
        ],
        desktop: DIAMOND,
        mobile: NOT_YET,
    },
    {
        id: "community-default-channels",
        capability: "Choose a new community's public channels, which everyone joining is added to",
        legacy: [
            "components/home/communities/edit/Edit.svelte:193",
            "components_mobile/home/communities/createOrUpdate/Channels.svelte:61",
        ],
        desktop: DIAMOND,
        mobile: CREATE_PHONE,
    },
    {
        id: "community-rules",
        capability: "Set a community's rules, at creation or later",
        legacy: [
            "components/home/communities/edit/Edit.svelte:172",
            "components_mobile/home/communities/createOrUpdate/CommunityInfo.svelte:307",
        ],
        ...both(NOT_YET),
    },
    {
        id: "community-edit",
        capability: "Edit a community's name, description, avatar, banner and language",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:161",
            "components/home/communities/edit/Details.svelte:78",
            "components_mobile/home/communities/details/CommunitySummary.svelte:138",
        ],
        desktop: {
            untested: "not yet (the language can't be changed, #10819)",
        },
        mobile: NOT_YET,
    },
    {
        id: "community-details",
        capability: "See a community's details: description, rules, gates and permissions",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:132",
            "components/home/communities/details/CommunityDetails.svelte:93",
            "components_mobile/home/communities/details/CommunitySummary.svelte:215",
        ],
        ...both(NOT_YET),
    },
    {
        id: "community-stats",
        capability: "See a community's stats",
        legacy: [
            "components/home/communities/details/CommunityDetails.svelte:127",
            "components_mobile/home/communities/details/CommunitySummary.svelte:243",
        ],
        desktop: { missing: "no Stats page: waits on data the backend doesn't keep (GAPS.md)" },
        mobile: { missing: "Manage's Stats is a placeholder (GAPS.md)" },
    },
    {
        id: "explore-browse",
        capability: "Browse Explore's public communities a page at a time, filtered by language",
        legacy: [
            "components/home/communities/explore/Explore.svelte:220",
            "components/home/communities/explore/Filters.svelte:37",
            "components_mobile/home/communities/explore/Explore.svelte:389",
            "components_mobile/home/communities/explore/Filters.svelte:18",
        ],
        ...both(NOT_YET),
    },
    {
        id: "explore-flags",
        capability: "Explore labels adult, offensive and under-review communities",
        legacy: [
            "components/home/communities/explore/CommunityCard.svelte:51",
            "components_mobile/home/communities/explore/CommunityCard.svelte:60",
        ],
        desktop: {
            untested:
                "built: web/features/explore/explore.adapter.ts (communityFlagLabels, as badges)",
        },
        mobile: {
            untested: "built: native/features/explore/ExploreRowView.svelte (communityFlagLabels)",
        },
    },
    {
        id: "explore-preview",
        capability: "Preview a public community from Explore, reading its public channels",
        legacy: [
            "components/home/communities/explore/Explore.svelte:203",
            "components_mobile/home/communities/explore/Explore.svelte:235",
        ],
        ...both(FIND),
    },
    {
        id: "community-join",
        capability: "Join a public community",
        legacy: [
            "components/home/ChatList.svelte:346",
            "components/home/NoChatSelected.svelte:63",
            "components_mobile/home/LeftPanel.svelte:130",
        ],
        ...both(FIND),
    },
    {
        id: "community-join-invited",
        capability: "Join a private community you've been invited to, or through its invite link",
        legacy: [
            "../../openchat-client/src/openchat.ts:9770",
            "components/home/ChatList.svelte:346",
            "components_mobile/home/LeftPanel.svelte:130",
        ],
        ...both(NOT_YET),
    },
    {
        id: "community-accept-rules",
        capability: "Accept a community's rules (and its channel's) before sending in a channel",
        legacy: [
            "components/home/AcceptRulesModal.svelte:20",
            "components_mobile/home/AcceptRulesModal.svelte:20",
        ],
        ...both({ untested: "not yet (the new trees ask on joining)" }),
    },
    {
        id: "community-leave",
        capability: "Leave a community",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:255",
            "components_mobile/home/communities/CommunityMenu.svelte:127",
            "components_mobile/home/communities/details/CommunitySummary.svelte:333",
        ],
        ...both(LEAVE),
    },
    {
        id: "community-delete",
        capability: "Delete a community (its owner), typing its name to confirm",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:243",
            "components_mobile/home/communities/CommunityMenu.svelte:122",
            "components_mobile/home/communities/details/CommunitySummary.svelte:310",
        ],
        desktop: NOT_YET,
        mobile: { untested: "not yet (asks without the name being typed)" },
    },
    {
        id: "community-channel-create",
        capability: "Create a public or private channel, adding community members to it",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:173",
            "components_mobile/home/communities/CommunityMenu.svelte:92",
            "components_mobile/home/communities/details/CommunitySummary.svelte:260",
        ],
        desktop: CREATE_CHANNEL,
        mobile: {
            untested:
                "built: native/features/communitySettings/ChannelsPage.svelte's Add channel → groupSettings/NewGroupScreen.svelte (people added after, from Invite people)",
        },
    },
    {
        id: "community-channel-embed",
        capability: "Add an embedded channel showing an external page",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:185",
            "components_mobile/home/communities/CommunityMenu.svelte:97",
            "components_mobile/home/communities/details/CommunitySummary.svelte:283",
        ],
        desktop: NOT_YET,
        mobile: {
            missing:
                "New channel makes only a channel with messages: an embedded channel's URL can be changed (GeneralPage), not set on a new one",
        },
    },
    {
        id: "community-channel-external-view",
        capability: "Open an embedded channel: its external page shows in place of messages",
        legacy: [
            "components/home/CurrentChat.svelte:464",
            "components_mobile/home/CurrentChat.svelte:382",
        ],
        ...both("a channel with external content shows that page in place of its messages"),
    },
    {
        id: "community-channel-browse",
        capability: "Find a community's channels you're not in",
        legacy: [
            "components/home/communities/details/BrowseChannels.svelte:50",
            "components_mobile/home/communities/CommunityMenu.svelte:116",
            "components_mobile/home/communities/OtherChannels.svelte:58",
        ],
        desktop: {
            untested:
                "built: web/features/chats/ChatsScreen.svelte's Other channels (logic/communities/otherChannels.ts)",
        },
        mobile: NOT_YET,
    },
    {
        id: "community-channel-join",
        capability: "Join a channel of a community you're in",
        legacy: [
            "components/home/PreviewFooter.svelte:86",
            "components_mobile/home/PreviewFooter.svelte:72",
        ],
        ...both(NOT_YET),
    },
    {
        id: "community-channel-leave",
        capability: "Leave a channel, staying in its community",
        legacy: [
            "components/home/CurrentChatMenu.svelte:636",
            "components_mobile/home/groupdetails/GroupDetails.svelte:426",
        ],
        ...both(NOT_YET),
    },
    {
        id: "community-channel-delete",
        capability: "Delete a channel (its owner)",
        legacy: [
            "components/home/groupdetails/AdvancedSection.svelte:28",
            "components_mobile/home/groupdetails/GroupDetails.svelte:403",
        ],
        ...both(NOT_YET),
    },
    {
        id: "community-members",
        capability: "List and search a community's members",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:140",
            "components_mobile/home/membership/MembersSummary.svelte:57",
        ],
        ...both(NOT_YET),
    },
    {
        id: "community-invite",
        capability: "Invite people to a community by searching for them",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:149",
            "components_mobile/home/membership/MembersSummary.svelte:65",
        ],
        ...both(NOT_YET),
    },
    {
        id: "community-link",
        capability: "Copy or share a community's link; turn a private one's invite link on or off",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:195",
            "components/home/communities/details/CommunityDetails.svelte:116",
            "components_mobile/home/communities/details/CommunitySummary.svelte:192",
            "components_mobile/home/membership/Share.svelte:59",
        ],
        ...both({ untested: "not yet (needs clipboard permission)" }),
    },
    {
        id: "community-user-groups",
        capability: "Create, edit and delete a community's user groups (@-mentionable)",
        legacy: [
            "components/home/communities/details/UserGroups.svelte:81",
            "components/home/communities/details/UserGroup.svelte:62",
            "components_mobile/home/communities/details/UserGroups.svelte:83",
            "components_mobile/home/communities/details/EditUserGroup.svelte:144",
        ],
        desktop: NOT_YET,
        mobile: {
            untested:
                "built: native/features/communitySettings/UserGroupsPage.svelte, UserGroupScreen.svelte",
        },
    },
    {
        id: "community-display-name",
        capability: "Go by another name in a community",
        legacy: [
            "components/home/profile/CommunityProfile.svelte:39",
            "components_mobile/home/user_profile/CommunitySettings.svelte:62",
        ],
        ...both(NOT_YET),
    },
    {
        id: "community-mute-all",
        capability: "Mute every channel of a community",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:214",
            "components_mobile/home/communities/CommunityMenu.svelte:106",
            "components_mobile/home/communities/details/CommunitySummary.svelte:176",
        ],
        ...both(NOT_YET),
    },
    {
        id: "community-mute-everyone",
        capability: "Mute @everyone in every channel of a community",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:226",
            "components_mobile/home/communities/CommunityMenu.svelte:111",
            "components_mobile/home/communities/details/CommunitySummary.svelte:184",
        ],
        desktop: NOT_YET,
        mobile: {
            untested:
                "built: native/features/communities/CommunityHome.svelte's menu (Mute @everyone)",
        },
    },
    {
        id: "community-mark-read",
        capability: "Mark all of a community's channels as read",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:204",
            "components_mobile/home/communities/CommunityMenu.svelte:101",
        ],
        ...both(NOT_YET),
    },
    {
        id: "community-unread",
        capability: "A community's unread messages show on it in the community list",
        legacy: [
            "components/home/nav/LeftNav.svelte:234",
            "components_mobile/home/communities_sheet/CommunitiesScroller.svelte:54",
        ],
        desktop: { untested: "not yet (a dot on the rail, not a count)" },
        mobile: NOT_YET,
    },
    {
        id: "community-reorder",
        capability: "Reorder the community list by dragging",
        legacy: [
            "components/home/nav/LeftNav.svelte:91",
            "components_mobile/home/communities_sheet/CommunitiesList.svelte:60",
        ],
        desktop: {
            untested:
                "built: web/features/app/AppScreen.svelte (drag or Move up / down; rail/rail.adapter.ts communitiesInOrder)",
        },
        mobile: NOT_YET,
    },
    {
        id: "community-freeze",
        capability: "Freeze or unfreeze a community (platform moderators)",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:280",
            "components_mobile/home/communities/CommunityMenu.svelte:138",
        ],
        desktop: { untested: "not yet (needs a platform moderator)" },
        mobile: { missing: "no moderator freeze in the native tree" },
    },
];
