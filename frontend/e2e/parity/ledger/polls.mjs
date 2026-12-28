// Polls (#10550 phase 3): making a poll in a group or channel, voting on it and reading its results,
// in the old trees and the new. Who may post a poll is a permission, so it's tested with the roles
// and permissions area. Legacy refs are under frontend/app/src.

const BUILDER = "a poll made in the builder reaches the group with its question, answers and rules";
const VOTE = "a vote reaches the poll's author, and so does changing it";
const RULES = "the builder holds a poll back until it has a question and two different answers";
const FINAL =
    "a poll says a vote is final and its results wait for its end, before and after a vote";
const THREAD =
    "a poll in a thread has the order, length and settings it was made with, and is voted on there";
const ENDED = "a poll that's ended takes no more votes and shows the results it kept hidden";
const IN_THREADS =
    "polls kept for admins in threads are offered to a member in the chat, not in its threads";
const OFFERED =
    "reacting, polls and thread replies kept for admins aren't offered to a member, and are once they're one";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    {
        id: "poll-create",
        capability: "Create a poll from the composer and post it to a group or channel",
        legacy: [
            "components/home/MessageActions.svelte:256",
            "components/home/PollBuilder.svelte:140",
            "components_mobile/home/CustomMessageTrigger.svelte:205",
            "components_mobile/home/PollBuilder.svelte:178",
        ],
        ...both(BUILDER),
    },
    {
        id: "poll-question",
        capability: "Give the poll a question of up to 250 characters",
        legacy: [
            "components/home/PollBuilder.svelte:180",
            "components_mobile/home/PollBuilder.svelte:72",
            "components_mobile/home/PollBuilder.svelte:233",
        ],
        ...both(BUILDER),
    },
    {
        id: "poll-answers",
        capability:
            "Give it 2 to 10 answers, none too long and no two the same ignoring case, blank ones dropped",
        legacy: [
            "components/home/PollBuilder.svelte:76",
            "components/home/PollBuilder.svelte:147",
            "components/home/PollBuilder.svelte:203",
            "components_mobile/home/PollBuilder.svelte:73",
            "components_mobile/home/PollBuilder.svelte:131",
        ],
        ...both(RULES),
    },
    {
        id: "poll-reorder",
        capability: "Reorder the answers by dragging them",
        legacy: ["components_mobile/home/PollBuilder.svelte:255"],
        desktop: THREAD,
        mobile: THREAD,
    },
    {
        id: "poll-settings",
        capability:
            "Set anonymous or public votes, whether a vote can change, and whether results show before the end",
        legacy: [
            "components/home/PollBuilder.svelte:235",
            "components_mobile/home/PollBuilder.svelte:342",
        ],
        desktop: THREAD,
        mobile: THREAD,
    },
    {
        id: "poll-multiple",
        capability: "Let people pick more than one answer",
        legacy: [
            "components/home/PollBuilder.svelte:235",
            "components_mobile/home/PollBuilder.svelte:342",
        ],
        desktop: BUILDER,
        mobile: BUILDER,
    },
    {
        id: "poll-multiple-change",
        capability: "Where more than one answer can be picked, votes can always change",
        legacy: [
            "components/home/PollBuilder.svelte:235",
            "components_mobile/home/PollBuilder.svelte:342",
        ],
        desktop: { covered: "openchat-client/src/utils/polls.spec.ts" },
        mobile: { covered: "openchat-client/src/utils/polls.spec.ts" },
    },
    {
        id: "poll-duration",
        capability: "Pick how long the poll runs",
        legacy: [
            "components/home/PollBuilder.svelte:275",
            "components_mobile/home/PollBuilder.svelte:219",
        ],
        desktop: THREAD,
        mobile: THREAD,
    },
    {
        id: "poll-no-end",
        capability: "Post a poll that never ends",
        legacy: ["components/home/PollBuilder.svelte:258"],
        ...both({ missing: "#11013" }),
    },
    {
        id: "poll-vote",
        capability: "Vote on someone's poll; the vote shows at once and reaches the others",
        legacy: [
            "components/home/PollContent.svelte:31",
            "components/home/ChatMessage.svelte:353",
            "components_mobile/home/PollContent.svelte:57",
            "components_mobile/home/ChatMessage.svelte:321",
        ],
        ...both(VOTE),
    },
    {
        id: "poll-change-vote",
        capability:
            "Change or take back a vote where the poll allows it (multiple choice always does); otherwise it's locked",
        legacy: [
            "components/home/PollContent.svelte:35",
            "components_mobile/home/PollContent.svelte:61",
        ],
        ...both(VOTE),
    },
    {
        id: "poll-results",
        capability:
            "See the results once you've voted (or sent it), or only once it ends when it hides them",
        legacy: [
            "components/home/PollContent.svelte:54",
            "components_mobile/home/PollContent.svelte:84",
        ],
        ...both(VOTE),
    },
    {
        id: "poll-voters",
        capability: "See who voted for each answer in a public poll",
        legacy: [
            "components/home/PollAnswer.svelte:83",
            "components_mobile/home/PollContent.svelte:192",
        ],
        desktop: "a public poll's View votes lists who voted for each answer",
        mobile: "a public poll's View votes lists who voted for each answer",
    },
    {
        id: "poll-ending",
        capability:
            "See when the poll ends; once it has, it's closed to votes and shows its results",
        legacy: [
            "components/home/PollContent.svelte:97",
            "components_mobile/home/PollContent.svelte:199",
        ],
        ...both(ENDED),
    },
    {
        id: "poll-thread",
        capability: "Post a poll in a thread and vote on it there",
        legacy: [
            "components/home/thread/Thread.svelte:256",
            "components_mobile/home/thread/Thread.svelte:396",
        ],
        desktop: THREAD,
        mobile: THREAD,
    },
    {
        id: "poll-permission",
        capability:
            "Polls are offered only where the reader may post them (a role permission), never in a DM",
        legacy: [
            "components/home/MessageActions.svelte:148",
            "components/home/CurrentChat.svelte:188",
            "components_mobile/home/CustomMessageTrigger.svelte:205",
        ],
        ...both(OFFERED),
    },
    {
        id: "poll-permission-thread",
        capability: "Threads have a poll permission of their own",
        legacy: [
            "components/home/MessageActions.svelte:148",
            "components/home/CurrentChat.svelte:188",
            "components_mobile/home/CustomMessageTrigger.svelte:205",
        ],
        desktop: IN_THREADS,
        mobile: IN_THREADS,
    },
    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "poll-duration-range",
        capability: "Run a poll for anything from a minute to a year",
        legacy: [
            "components_mobile/home/PollBuilder.svelte:219",
            "components_mobile/home/DurationSelector.svelte:30",
        ],
        ...both({
            difference: "a poll runs for one of six lengths, from 1 hour to 1 month",
            decided: "Julian 2026-12-22",
        }),
    },
    {
        id: "poll-vote-final-note",
        capability: "A poll whose votes can't be changed says so before you vote",
        legacy: ["components_mobile/home/PollContent.svelte:98"],
        desktop: {
            difference: "the old desktop UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
        mobile: FINAL,
    },
    {
        id: "poll-results-hidden-note",
        capability:
            "A poll that hides its results until it ends says so, and shows how many have voted all along",
        legacy: [
            "components/home/PollContent.svelte:86",
            "components_mobile/home/PollContent.svelte:98",
            "components_mobile/home/PollContent.svelte:185",
        ],
        ...both(FINAL),
    },
];
