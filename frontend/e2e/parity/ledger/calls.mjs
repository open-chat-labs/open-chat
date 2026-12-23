// Calls: what the old trees let a user do in and around an audio call, a video call or a broadcast
// (who is in it, the chat beside it, its message in the timeline, the minimised call). Starting a
// call with the start-calls permission is perm-video-call (permissions.mjs), and how calls start
// and the ringtone chosen are profile-call-settings (profile.mjs). The rows here are the gaps the
// triage of 2026-12-21 found, not yet every call capability. Legacy refs are under
// frontend/app/src.

// the apps always mount src/native (utils/layout.ts selectLayout: the desktop tree needs
// !nativeApp), so a rule about the iOS app never reaches src/web
const IOS_APP = {
    difference: "the iOS app never mounts the desktop tree (utils/layout.ts selectLayout)",
    decided: "epic #10363: the apps are src/native",
};

export const rows = [
    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "call-broadcast-ios",
        capability: "The iOS app offers no Start broadcast, which it can watch but not host",
        legacy: ["components_mobile/home/video/CallButton.svelte:45"],
        desktop: IOS_APP,
        mobile: { untested: "built: native/features/call/call.adapter.ts (canStartBroadcast)" },
    },
    {
        id: "call-broadcast-demote",
        capability: "A broadcast's host sends a speaker back to the audience",
        legacy: [
            "components/home/video/ActiveCallParticipant.svelte:19",
            "components_mobile/home/video/ActiveCallParticipant.svelte:17",
        ],
        desktop: {
            untested:
                "built: web/features/call/CallView.svelte (Demote on a speaker's tile, logic/video/callPeople.ts canDemote)",
        },
        mobile: {
            untested:
                "built: native/features/call/CallScreen.svelte (Demote on a speaker's tile, logic/video/callPeople.ts canDemote)",
        },
    },
    {
        id: "call-participants",
        capability:
            "See who is in a call: a broadcast's presenters and its viewers, each with a count",
        legacy: [
            "components/home/video/ActiveCallParticipants.svelte:71",
            "components/home/RightPanel.svelte:208",
            "components_mobile/home/video/ActiveCallParticipants.svelte:72",
        ],
        desktop: {
            difference: "a call shows a tile for each person and a count, with no list",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference:
                "a call shows a head count and a tile for each person, with no list of viewers",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "call-thread",
        capability: "Chat in a call's thread while the call stays up",
        legacy: [
            "components/home/video/ActiveCallActions.svelte:41",
            "components_mobile/home/video/ActiveCallActions.svelte:41",
        ],
        desktop: {
            difference: "the call replaces the messages, and minimising it brings them back",
            decided: "Julian 2026-12-22",
        },
        mobile: { difference: "a call's message opens no thread", decided: "Julian 2026-12-22" },
    },
    {
        id: "call-message-menu",
        capability:
            "A call's message has the message menu: reply, react, open its thread, pin, and delete it once the call has ended",
        legacy: [
            "components/home/ChatMessage.svelte:804",
            "components_mobile/home/ChatMessage.svelte:567",
        ],
        desktop: {
            difference: "a call shows as a pill with no menu",
            decided: "Julian 2026-12-22",
        },
        mobile: { difference: "a call shows as a pill with no menu", decided: "Julian 2026-12-22" },
    },
    {
        id: "call-message-people",
        capability:
            "A call's message shows who is in it, or was once it has ended, and says when it is a broadcast",
        legacy: [
            "components/home/VideoCallContent.svelte:69",
            "components/home/VideoCallContent.svelte:83",
            "components_mobile/home/VideoCallContent.svelte:71",
            "components_mobile/home/VideoCallContent.svelte:172",
        ],
        desktop: {
            difference:
                "an ended call shows its type, length and time, and a broadcast reads as a video call",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference:
                "a call's pill shows its time and head count, and a broadcast reads as a video call",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "call-speaker-view",
        capability: "With Speaker view switched on, a call shows whoever is speaking large",
        legacy: [
            "components/home/video/ActiveCall.svelte:57",
            "components_mobile/home/video/ActiveCall.svelte:52",
        ],
        desktop: {
            difference: "calls show a grid, and the setting isn't offered (#11386 would build it)",
            decided: "Julian 2026-12-23",
        },
        mobile: {
            difference: "calls show a grid, and the setting isn't offered (#11386 would build it)",
            decided: "Julian 2026-12-23",
        },
    },
    {
        id: "call-ringtone-preview",
        capability: "Play a ringtone without choosing it",
        legacy: [
            "components/home/profile/VideoCallRingtone.svelte:71",
            "components_mobile/home/profile/VideoCallRingtone.svelte:76",
        ],
        desktop: {
            untested:
                "built: openchat-ui ProfileDialog's play button (web/features/profile/ProfileDialogScreen.svelte previewRingtone)",
        },
        mobile: { difference: "a ringtone plays as you choose it", decided: "Julian 2026-12-22" },
    },
    {
        id: "call-minimised",
        capability:
            "A call you are in shows as a strip while you read a chat or the chat list, to go back to it, mute or leave",
        legacy: [
            "components/home/ChatList.svelte:326",
            "components_mobile/home/CurrentChat.svelte:355",
            "components_mobile/home/LeftPanel.svelte:102",
        ],
        desktop: { untested: "built: web/features/call/MiniCallHost.svelte (MiniCall)" },
        mobile: {
            difference: "a floating call and a green call button in the header, with no strip",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "call-minimised-screen-share",
        capability: "Start or stop sharing your screen from the minimised call",
        legacy: [
            "components/home/video/ActiveCallSummary.svelte:139",
            "components_mobile/home/video/ActiveCallSummary.svelte:165",
        ],
        desktop: {
            difference:
                "the minimised call has mute, camera and leave, and the full call has sharing",
            decided: "Julian 2026-12-22",
        },
        mobile: { difference: "a phone call has no screen share", decided: "Julian 2026-12-22" },
    },
    {
        id: "call-frame-extras",
        capability:
            "What Daily's own frame offers inside a call: a people list, the layout, device settings, noise cancellation, picture-in-picture",
        legacy: [
            "components/home/video/ActiveCall.svelte:164",
            "components_mobile/home/video/ActiveCall.svelte:137",
        ],
        desktop: {
            difference: "v3 draws its own call panel, without the frame's extras",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "v3 draws its own call screen, without the frame's extras",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "call-nav-marker",
        capability:
            "The nav rail marks Chats, Favourites and each community where a call is going on, greyed when every such chat is muted",
        legacy: [
            "components/home/nav/LeftNavItem.svelte:47",
            "components/home/nav/LeftNav.svelte:163",
        ],
        desktop: {
            difference: "only the chat's own row marks a call",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },
];
