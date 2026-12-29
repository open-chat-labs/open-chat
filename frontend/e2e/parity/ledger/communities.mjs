// Communities and Explore (#10550 phase 3): what the old trees let a user do with a community as a
// whole: making and editing one, finding it in Explore, joining and leaving, its channels, members,
// invites and user groups, and how it sits in the community list. Roles, permissions and access
// gates have a ledger of their own, and so does searching in Explore (search-explore). Every row
// needs a community, and only a Diamond member can make one; the e2e pool's users aren't. Legacy
// refs are under frontend/app/src.

const FIND = "a community a Diamond member makes can be found in Explore and joined";
const LEAVE = "someone who leaves a community is gone from its members";
const CREATE_PHONE =
    "a community made on a phone has the channels named and the rules set, and reaches the person invited";
const MUTE_ALL =
    "a community's owner mutes and unmutes all its channels, and @everyone in them, from its menu";

const both = (entry) => ({ desktop: entry, mobile: entry });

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
        desktop:
            "a community made in the app has the settings it's given, which its members see, and they can be changed",
        mobile: "a community made in the app has the settings it's given, which its members see, and they can be changed",
    },
    {
        id: "community-create-upgrade",
        capability: "Someone without Diamond who asks to create a community is offered Diamond",
        legacy: [
            "components/home/communities/explore/Explore.svelte:51",
            "components_mobile/home/communities/explore/Explore.svelte:86",
        ],
        desktop: "someone without Diamond who asks to create a community is offered it",
        mobile: {
            covered: "app/src/native/features/communitySettings/newCommunity.adapter.spec.ts",
        },
    },
    {
        id: "community-public",
        capability:
            "Make a community private at creation, or public or private later (owner), asked before it goes private",
        legacy: [
            "components/home/communities/edit/Edit.svelte:161",
            "components_mobile/home/communities/createOrUpdate/CommunityInfo.svelte:222",
        ],
        desktop:
            "a community made in the app has the settings it's given, which its members see, and they can be changed",
        mobile: "a community made in the app has the settings it's given, which its members see, and they can be changed",
    },
    {
        id: "community-public-at-creation",
        capability: "Make a community public at creation",
        legacy: [
            "components/home/communities/edit/Edit.svelte:161",
            "components_mobile/home/communities/createOrUpdate/CommunityInfo.svelte:222",
        ],
        desktop: "someone in no community can create one from Explore, open to anyone",
        mobile: "someone in no community can create one from Explore, open to anyone",
    },
    {
        id: "community-default-channels",
        capability: "Choose a new community's public channels, which everyone joining is added to",
        legacy: [
            "components/home/communities/edit/Edit.svelte:193",
            "components_mobile/home/communities/createOrUpdate/Channels.svelte:61",
        ],
        desktop:
            "a community made in the app has the settings it's given, which its members see, and they can be changed",
        mobile: CREATE_PHONE,
    },
    {
        id: "community-rules",
        capability: "Set a community's rules, at creation or later",
        legacy: [
            "components/home/communities/edit/Edit.svelte:172",
            "components_mobile/home/communities/createOrUpdate/CommunityInfo.svelte:307",
        ],
        ...both(
            "a community made in the app has the settings it's given, which its members see, and they can be changed",
        ),
    },
    {
        id: "community-edit",
        capability: "Edit a community's name, description, avatar, banner and language",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:161",
            "components/home/communities/edit/Details.svelte:78",
            "components_mobile/home/communities/details/CommunitySummary.svelte:138",
        ],
        desktop:
            "a community made in the app has the settings it's given, which its members see, and they can be changed",
        mobile: "a community made in the app has the settings it's given, which its members see, and they can be changed",
    },
    {
        id: "community-details",
        capability:
            "See a community's details: description, visibility and rules (its gates and permissions have rows of their own)",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:132",
            "components/home/communities/details/CommunityDetails.svelte:93",
            "components_mobile/home/communities/details/CommunitySummary.svelte:215",
        ],
        ...both(
            "a community made in the app has the settings it's given, which its members see, and they can be changed",
        ),
    },
    {
        id: "community-stats",
        capability: "See a community's stats",
        legacy: [
            "components/home/communities/details/CommunityDetails.svelte:127",
            "components_mobile/home/communities/details/CommunitySummary.svelte:243",
        ],
        desktop: { missing: "#11011" },
        mobile: { missing: "#11011" },
    },
    {
        id: "explore-browse",
        capability: "Filter Explore's communities by language",
        legacy: [
            "components/home/communities/explore/Explore.svelte:220",
            "components/home/communities/explore/Filters.svelte:37",
            "components_mobile/home/communities/explore/Explore.svelte:389",
            "components_mobile/home/communities/explore/Filters.svelte:18",
        ],
        ...both(
            "Explore can be filtered by language, and marks a community that's verified, as its page does",
        ),
    },
    {
        id: "explore-pages",
        capability: "Browse Explore's public communities a page at a time",
        legacy: [
            "components/home/communities/explore/Explore.svelte:220",
            "components/home/communities/explore/Filters.svelte:37",
            "components_mobile/home/communities/explore/Explore.svelte:389",
            "components_mobile/home/communities/explore/Filters.svelte:18",
        ],
        desktop: { covered: "app/src/web/features/explore/exploreQuery.spec.ts" },
        mobile: { covered: "app/src/native/features/explore/exploreFeed.spec.ts" },
    },
    {
        id: "explore-flags",
        capability: "Explore labels adult, offensive and under-review communities",
        legacy: [
            "components/home/communities/explore/CommunityCard.svelte:51",
            "components_mobile/home/communities/explore/CommunityCard.svelte:60",
        ],
        desktop: { covered: "app/src/web/features/explore/explore.adapter.spec.ts" },
        mobile: { covered: "app/src/native/features/explore/explore.adapter.spec.ts" },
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
            "components/home/ChatList.svelte:336",
            "components_mobile/home/LeftPanel.svelte:130",
        ],
        ...both(FIND),
    },
    {
        id: "community-join-invited",
        capability: "Join a private community you've been invited to, or through its invite link",
        legacy: [
            "../../openchat-client/src/openchat.ts:9770",
            "components/home/ChatList.svelte:336",
            "components_mobile/home/LeftPanel.svelte:130",
        ],
        ...both(
            "people are let into a private community by an invite or by its link while that's on, and are listed in it",
        ),
    },
    {
        id: "community-accept-rules",
        capability: "Accept a community's rules before sending in its channels",
        legacy: [
            "components/home/AcceptRulesModal.svelte:20",
            "components_mobile/home/AcceptRulesModal.svelte:20",
        ],
        ...both(
            "a channel's own rules are accepted before the first message there, as its community's were on joining",
        ),
    },
    {
        id: "community-accept-channel-rules",
        capability: "Accept a channel's rules before sending in it",
        legacy: [
            "components/home/AcceptRulesModal.svelte:20",
            "components_mobile/home/AcceptRulesModal.svelte:20",
        ],
        ...both(
            "a channel's own rules are accepted before the first message there, as its community's were on joining",
        ),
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
        desktop: "a community its owner deletes, typing its name, is gone from its members",
        mobile: "a community its owner deletes, typing its name, is gone from its members",
    },
    {
        id: "community-channel-create",
        capability: "Create a public channel",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:173",
            "components_mobile/home/communities/CommunityMenu.svelte:92",
            "components_mobile/home/communities/details/CommunitySummary.svelte:260",
        ],
        desktop:
            "a channel its maker adds, with who may do what in it, can be found by the community's members, joined, left and deleted",
        mobile: "a channel its maker adds, with who may do what in it, can be found by the community's members, joined, left and deleted",
    },
    {
        id: "community-channel-create-private",
        capability: "Create a private channel",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:173",
            "components_mobile/home/communities/CommunityMenu.svelte:92",
            "components_mobile/home/communities/details/CommunitySummary.svelte:260",
        ],
        desktop: "a private channel in a private community has the members its maker gives it",
        mobile: "a private channel in a private community has the members its maker gives it",
    },
    {
        id: "community-channel-add-members",
        capability: "Add community members to a private channel",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:173",
            "components_mobile/home/communities/CommunityMenu.svelte:92",
            "components_mobile/home/communities/details/CommunitySummary.svelte:260",
        ],
        desktop: "a private channel in a private community has the members its maker gives it",
        mobile: "a private channel in a private community has the members its maker gives it",
    },
    {
        id: "community-channel-embed",
        capability: "Add an embedded channel showing an external page",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:185",
            "components_mobile/home/communities/CommunityMenu.svelte:97",
            "components_mobile/home/communities/details/CommunitySummary.svelte:283",
        ],
        ...both("an embedded channel can be made once it has an https page, and shows that page"),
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
        desktop:
            "a channel its maker adds, with who may do what in it, can be found by the community's members, joined, left and deleted",
        mobile: "a channel its maker adds, with who may do what in it, can be found by the community's members, joined, left and deleted",
    },
    {
        id: "community-channel-join",
        capability: "Join a channel of a community you're in",
        legacy: [
            "components/home/PreviewFooter.svelte:86",
            "components_mobile/home/PreviewFooter.svelte:72",
        ],
        ...both(
            "a channel its maker adds, with who may do what in it, can be found by the community's members, joined, left and deleted",
        ),
    },
    {
        id: "community-channel-leave",
        capability: "Leave a channel, staying in its community",
        legacy: [
            "components/home/CurrentChatMenu.svelte:629",
            "components_mobile/home/groupdetails/GroupDetails.svelte:426",
        ],
        ...both(
            "a channel its maker adds, with who may do what in it, can be found by the community's members, joined, left and deleted",
        ),
    },
    {
        id: "community-channel-delete",
        capability: "Delete a channel (its owner)",
        legacy: [
            "components/home/groupdetails/AdvancedSection.svelte:28",
            "components_mobile/home/groupdetails/GroupDetails.svelte:403",
        ],
        ...both(
            "a channel its maker adds, with who may do what in it, can be found by the community's members, joined, left and deleted",
        ),
    },
    {
        id: "community-members",
        capability: "List and search a community's members",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:140",
            "components_mobile/home/membership/MembersSummary.svelte:57",
        ],
        ...both(
            "people are let into a private community by an invite or by its link while that's on, and are listed in it",
        ),
    },
    {
        id: "community-invite",
        capability: "Invite people to a community by searching for them",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:149",
            "components_mobile/home/membership/MembersSummary.svelte:65",
        ],
        ...both(
            "people are let into a private community by an invite or by its link while that's on, and are listed in it",
        ),
    },
    {
        id: "community-link",
        capability: "Copy a community's link; turn a private one's invite link on or off",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:195",
            "components/home/communities/details/CommunityDetails.svelte:116",
            "components_mobile/home/communities/details/CommunitySummary.svelte:192",
            "components_mobile/home/membership/Share.svelte:59",
        ],
        ...both(
            "people are let into a private community by an invite or by its link while that's on, and are listed in it",
        ),
    },
    {
        id: "community-link-share",
        capability: "Share a community's link",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:195",
            "components/home/communities/details/CommunityDetails.svelte:116",
            "components_mobile/home/communities/details/CommunitySummary.svelte:192",
            "components_mobile/home/membership/Share.svelte:59",
        ],
        desktop:
            "people are let into a private community by an invite or by its link while that's on, and are listed in it",
        mobile: { covered: "app/src/utils/share.spec.ts" },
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
        desktop:
            "a community's user group can be made, mentioned in its channels, renamed and deleted",
        mobile: "a community's user group can be made, mentioned in its channels, renamed and deleted",
    },
    {
        id: "community-display-name",
        capability: "Go by another name in a community",
        legacy: [
            "components/home/profile/CommunityProfile.svelte:39",
            "components_mobile/home/user_profile/CommunitySettings.svelte:62",
        ],
        ...both(
            "the name someone goes by in a community, set in their settings, is on their messages there",
        ),
    },
    {
        id: "community-mute-all",
        capability: "Mute every channel of a community",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:214",
            "components_mobile/home/communities/CommunityMenu.svelte:106",
            "components_mobile/home/communities/details/CommunitySummary.svelte:176",
        ],
        ...both(MUTE_ALL),
    },
    {
        id: "community-mute-everyone",
        capability: "Mute @everyone in every channel of a community",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:226",
            "components_mobile/home/communities/CommunityMenu.svelte:111",
            "components_mobile/home/communities/details/CommunitySummary.svelte:184",
        ],
        ...both(MUTE_ALL),
    },
    {
        id: "community-mark-read",
        capability: "Mark all of a community's channels as read",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:204",
            "components_mobile/home/communities/CommunityMenu.svelte:101",
        ],
        ...both(
            "a community with something unread is marked in the list of communities, until all of it is marked read",
        ),
    },
    {
        id: "community-unread",
        capability: "A community's unread messages show on it in the community list",
        legacy: [
            "components/home/nav/LeftNav.svelte:234",
            "components_mobile/home/communities_sheet/CommunitiesScroller.svelte:54",
        ],
        desktop: { covered: "app/src/web/features/rail/rail.adapter.spec.ts" },
        mobile: "a community with something unread is marked in the list of communities, until all of it is marked read",
    },
    {
        id: "community-reorder",
        capability: "Reorder the community list by dragging",
        legacy: [
            "components/home/nav/LeftNav.svelte:91",
            "components_mobile/home/communities_sheet/CommunitiesList.svelte:60",
        ],
        desktop: "the order someone drags their communities into is kept",
        mobile: "the order someone drags their communities into is kept",
    },
    {
        id: "community-freeze",
        capability: "Freeze or unfreeze a community (platform moderators)",
        legacy: [
            "components/home/communities/CommunityMenu.svelte:280",
            "components_mobile/home/communities/CommunityMenu.svelte:138",
        ],
        desktop:
            "a community a moderator freezes has its embedded channel's page taken away and its channels closed to messages, until it's unfrozen",
        mobile: "a community a moderator freezes has its embedded channel's page taken away and its channels closed to messages, until it's unfrozen",
    },

    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "community-join-no-channel",
        capability:
            "Join a community you're previewing, or invited to, with none of its channels open",
        legacy: ["components/home/NoChatSelected.svelte:63"],
        desktop: "someone invited to a private community with no channel to open can join it",
        mobile: "someone invited to a private community with no channel to open can join it",
    },
    {
        id: "community-verified",
        capability:
            "A verified community shows its badge by its name over its channels, and on the old desktop's rail",
        legacy: [
            "components/home/communities/SelectedCommunityHeader.svelte:47",
            "components/home/nav/LeftNavItem.svelte:50",
            "components_mobile/home/communities/SelectedCommunityHeader.svelte:55",
        ],
        desktop:
            "Explore can be filtered by language, and marks a community that's verified, as its page does",
        mobile: "Explore can be filtered by language, and marks a community that's verified, as its page does",
    },
    {
        id: "explore-verified",
        capability: "Explore marks a verified community",
        legacy: [
            "components/home/communities/explore/CommunityCard.svelte:80",
            "components_mobile/home/communities/explore/CommunityMatch.svelte:34",
        ],
        desktop: { covered: "app/src/web/features/explore/explore.adapter.spec.ts" },
        mobile: "Explore can be filtered by language, and marks a community that's verified, as its page does",
    },
    {
        id: "community-channel-private-owner",
        capability:
            "A community's owner sees its private channels they're not in, and can open or delete them",
        legacy: [
            "components/home/communities/details/ChannelCard.svelte:36",
            "components_mobile/home/communities/ChannelCard.svelte:35",
        ],
        desktop:
            "a community's owner sees a private channel they aren't in and can delete it, and a member doesn't see it",
        mobile: "a community's owner sees a private channel they aren't in and can delete it, and a member doesn't see it",
    },
    {
        id: "community-create-first",
        capability: "Someone in no community can create one",
        legacy: ["components_mobile/home/WelcomePage.svelte:228"],
        desktop: "someone in no community can create one from Explore, open to anyone",
        mobile: "someone in no community can create one from Explore, open to anyone",
    },
    {
        id: "community-channel-browse-details",
        capability:
            "A channel you're not in shows its member count and description in the community's list",
        legacy: [
            "components/home/communities/details/ChannelCard.svelte:71",
            "components_mobile/home/communities/ChannelCard.svelte:50",
        ],
        desktop: {
            difference: "the row shows the name, member count, lock and picture",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the row says it is not joined and can be tapped to read",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "community-channel-browse-more",
        capability:
            "A community's channels you're not in load past the first 100, and their search asks the server",
        legacy: [
            "components/home/communities/details/BrowseChannels.svelte:36",
            "components_mobile/home/communities/OtherChannels.svelte:37",
        ],
        desktop: {
            difference: "the list stops at the first 100, and search looks only among those",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the list stops at the first 100, and search asks the server for the rest",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "community-user-groups-view",
        capability: "Any member can see a community's user groups and who is in each",
        legacy: [
            "components/home/groupdetails/Members.svelte:181",
            "components/home/communities/details/UserGroups.svelte:148",
            "components_mobile/home/communities/details/UserGroupRow.svelte:75",
            "components_mobile/home/communities/details/UserGroup.svelte:78",
        ],
        desktop: {
            difference: "only those who manage the user groups see them",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "only owners and admins see the user groups",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "community-user-groups-search",
        capability: "Search a community's user groups by name",
        legacy: ["components_mobile/home/communities/details/UserGroups.svelte:24"],
        desktop:
            "a community's user group can be made, mentioned in its channels, renamed and deleted",
        mobile: {
            difference: "the user groups are a plain list with no search",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "community-tab-unread",
        capability: "The Communities tab shows a dot while any community has something unread",
        legacy: ["components_mobile/home/bottom_bar/BottomBar.svelte:63"],
        desktop: { covered: "app/src/web/features/rail/rail.adapter.spec.ts" },
        mobile: "a community with something unread is marked in the list of communities, until all of it is marked read",
    },
    {
        id: "community-unread-kinds",
        capability:
            "A community's unread mark is a count, an @ for a mention, muted in style when only muted channels are unread, thread replies counted",
        legacy: [
            "components/home/nav/LeftNavItem.svelte:46",
            "components/home/UnreadCount.svelte:16",
            "components/home/nav/LeftNav.svelte:162",
            "components_mobile/home/communities_sheet/CommunitiesList.svelte:73",
            "components_mobile/home/communities_sheet/CommunitiesSheet.svelte:41",
        ],
        desktop: {
            difference: "the rail shows a dot for unmuted unread messages, leaving out threads",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference:
                "the switcher shows a dot, no number or @, for an unmuted unread channel or a mention",
            decided: "Julian 2026-12-26",
        },
    },
    {
        id: "community-threads-unread-muted",
        capability: "A community's Threads row counts unread replies in a muted channel",
        legacy: ["components_mobile/home/ThreadIndicator.svelte:15"],
        desktop: "a community's Threads row counts replies in a muted channel",
        mobile: {
            difference: "no count while every unread reply is in a muted channel",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "community-threads-unread-greyed",
        capability: "That count is greyed while every unread reply is in a muted channel",
        legacy: ["components_mobile/home/ThreadIndicator.svelte:15"],
        desktop: { covered: "openchat-client/src/utils/unread.spec.ts" },
        mobile: {
            difference: "no count while every unread reply is in a muted channel",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "community-list-arrows",
        capability:
            "The community strip points to an unread community that's off screen, and scrolls the current one into view",
        legacy: [
            "components_mobile/home/communities_sheet/CommunitiesSheet.svelte:64",
            "components_mobile/home/communities_sheet/CommunitiesScroller.svelte:28",
        ],
        desktop: {
            difference: "the old desktop UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
        mobile: { covered: "app/src/native/features/communities/switcher.spec.ts" },
    },
    {
        id: "community-details-owner",
        capability: "A community's details name its owner",
        legacy: ["components_mobile/home/communities/details/CommunitySummary.svelte:62"],
        desktop: {
            difference: "the old desktop UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
        mobile: {
            difference: "the details name no owner, and Members lists owners first",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "explore-scroll-top",
        capability: "Explore has a button back to the top of its list",
        legacy: ["components_mobile/home/communities/explore/Explore.svelte:186"],
        desktop: {
            untested: "built: openchat-ui's ExploreCommunities, its back to top (#10829)",
        },
        mobile: {
            difference: "Explore has no button back to the top",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "community-channel-create-members",
        capability: "Pick community members for a new private channel while making it",
        legacy: ["components_mobile/home/createOrUpdateGroup/GroupInfo.svelte:263"],
        desktop: "a private channel in a private community has the members its maker gives it",
        mobile: {
            difference: "people are invited once the channel is made",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "community-create-upgrade-store",
        capability:
            "In a store build, the Diamond offer on Create community keeps a button, Explore Diamond",
        legacy: ["components_mobile/home/DiamondUpgradeBox.svelte:21"],
        desktop: {
            difference:
                "a store build never mounts the desktop tree (utils/layout.ts selectLayout)",
            decided: "epic #10363: store builds are the apps",
        },
        mobile: {
            difference: "the store build's notice is text with no button",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "community-display-name-shown",
        capability: "The name you go by in a community shows on your messages there",
        legacy: [
            "components/home/ChatMessage.svelte:419",
            "components_mobile/home/message/MessageBubble.svelte:118",
        ],
        desktop:
            "the name someone goes by in a community, set in their settings, is on their messages there",
        mobile: "the name someone goes by in a community, set in their settings, is on their messages there",
    },
    {
        id: "community-referred-members",
        capability: "A community's details list the people you referred into it",
        legacy: [
            "components/home/communities/details/CommunityDetails.svelte:119",
            "components/home/profile/ReferredUsersList.svelte:35",
        ],
        desktop: {
            difference: "the details have no list of people you referred",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },
    {
        id: "explore-card-link",
        capability:
            "An Explore community card is a link: it opens in a new tab, and its address can be copied",
        legacy: ["components/home/communities/explore/CommunityCardLink.svelte:10"],
        desktop: {
            difference: "a card can be clicked but is not a link",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },
    {
        id: "explore-description-formatted",
        capability: "Explore shows a community's description formatted, its links working",
        legacy: [
            "components/home/communities/explore/CommunityCard.svelte:89",
            "components_mobile/home/communities/explore/CommunityCard.svelte:117",
        ],
        desktop: {
            difference: "Explore shows descriptions as plain text",
            decided: "Julian 2026-12-23",
        },
        mobile: {
            difference: "Explore shows descriptions as plain text",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "community-create-channel-names",
        capability:
            "A new community's channel names are checked as they're typed: 3 to 40 characters, no two the same whatever their case",
        legacy: ["components/home/communities/edit/ChooseChannels.svelte:20"],
        desktop: "a new community's channel names are checked as they're added, and it needs one",
        mobile: { covered: "app/src/logic/communities/channelNames.spec.ts" },
    },
    {
        id: "community-channel-external-host",
        capability: "An embedded channel names the site its page comes from, above the frame",
        legacy: [
            "components/home/ExternalContent.svelte:121",
            "components_mobile/home/ExternalContent.svelte:121",
        ],
        desktop: "a channel with external content shows that page in place of its messages",
        mobile: "a channel with external content shows that page in place of its messages",
    },
    {
        id: "community-channel-members-toggle",
        capability:
            "A channel's members panel switches between the channel's members and the community's",
        legacy: ["components/home/ChannelOrCommunityMembers.svelte:1"],
        desktop: {
            difference: "a link goes from the channel's members to the community's",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "a card goes from the channel's members to the community's",
            decided: "Julian 2026-12-22",
        },
    },
];
