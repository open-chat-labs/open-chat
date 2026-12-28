// Access gates (#10550 phase 3): setting a group's, channel's or community's gates, and meeting
// them to join, in the old trees and the new. What a gate asks is decided by the backend
// (libraries/gated_groups); the client only pre-checks what it can from the user's own data
// (openchat-client's doesUserMeetAccessGate) and every tree walks the same GateEvaluation
// (logic/access) and join flow (logic/join). Streaks and account age are prize limits, not access
// gates (prizes.mjs). Legacy refs are under frontend/app/src.

const DIAMOND = "a Diamond-gated group lets a Diamond member in and holds others back";
const PAY = "a payment gate charges the joiner its price and pays the owner 98%";
const SET = "a payment set in the group's settings is the one a joiner is charged";
const ANY = "a gate set to take any one of two payments charges only the one picked";
const LOCKED = "a locked group lets in who its owner invites, and no one else";
const TWO = "a channel with a payment of its own in a community with one asks for both";
const TWO_ANY = "joining a community and its channel together charges the payment picked at each";
const LAPSE = "a member whose paid membership runs out is kept out, and pays again to come back";
const BALANCE =
    "a token balance gate refuses someone short of it, and admits them once they hold it";
const RECURS =
    "a payment that recurs says how often before it's paid, on a gate that takes any one requirement";
const SETTINGS =
    "the gates set in a group's settings are the ones the backend holds, and joiners are shown";
const MADE_LOCKED =
    "a group and a channel made locked, and a community locked later, can't be joined";
const NOT_DIAMOND =
    "someone without Diamond can't gate a group they're making, and is offered Diamond";
const CHIT =
    "a CHIT gate holds back someone who has earned too little, and lets them in once they have";
const REFERRAL = "someone who joins a community by a member's link is that member's referral";
const BUY = "Diamond bought from a gated join costs its price, and lets the buyer join";
const SHORT =
    "a payment the wallet can't cover, or that leaves a balance gate short, holds the join until topped up";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    // ── setting gates ──
    {
        id: "gate-editor",
        capability:
            "Set a group's, channel's or community's gates when making it, and change them later",
        legacy: [
            "components/home/VisibilityControl.svelte:198",
            "components/home/createOrUpdateGroup/CreateOrUpdateGroup.svelte:193",
            "components/home/communities/edit/Edit.svelte:163",
            "components_mobile/home/createOrUpdateGroup/GroupInfo.svelte:300",
            "components_mobile/home/communities/createOrUpdate/CommunityInfo.svelte:284",
            "components_mobile/home/SlidingModals.svelte:720",
        ],
        desktop: MADE_LOCKED,
        mobile: MADE_LOCKED,
    },
    {
        id: "gate-diamond-only",
        capability: "Only Diamond members can add gates to a group or community they're making",
        legacy: [
            "components/home/VisibilityControl.svelte:46",
            "components_mobile/home/access_gates/AccessGates.svelte:122",
        ],
        ...both(NOT_DIAMOND),
    },
    {
        id: "gate-diamond-only-later",
        capability: "Only Diamond members can add gates to a channel, or to anything made already",
        legacy: [
            "components/home/VisibilityControl.svelte:46",
            "components_mobile/home/access_gates/AccessGates.svelte:122",
        ],
        desktop: {
            difference:
                "asked only when making a group or community, never for a channel or an edit, as the old desktop",
            decided: "Julian 2026-12-03 (#10817)",
        },
        mobile: {
            difference:
                "asked only when making a group or community, never for a channel or an edit, as the old desktop",
            decided: "Julian 2026-12-03 (#10817)",
        },
    },
    {
        id: "gate-set-diamond",
        capability: "Gate on Diamond membership, or on lifetime Diamond",
        legacy: [
            "components/home/access/LeafGateBuilder.svelte:355",
            "components_mobile/home/access_gates/AccessGates.svelte:157",
        ],
        ...both(SETTINGS),
    },
    {
        id: "gate-set-payment",
        capability: "Gate on a one-off payment in a token, at a price",
        legacy: [
            "components/home/access/LeafGateBuilder.svelte:308",
            "components_mobile/home/access_gates/EditPaymentGate.svelte:50",
        ],
        ...both(SET),
    },
    {
        id: "gate-set-balance",
        capability: "Gate on holding a minimum balance of a token (any amount above 0: #10817)",
        legacy: [
            "components/home/access/LeafGateBuilder.svelte:328",
            "components_mobile/home/access_gates/EditBalanceGate.svelte:46",
        ],
        ...both(SETTINGS),
    },
    {
        id: "gate-set-neuron",
        capability: "Gate on holding an SNS neuron, with a minimum stake and dissolve delay",
        legacy: [
            "components/home/access/LeafGateBuilder.svelte:279",
            "components_mobile/home/access_gates/EditNeuronGate.svelte:43",
        ],
        ...both({ covered: "app/src/logic/access/gateValues.spec.ts" }),
    },
    {
        id: "gate-set-chit",
        capability: "Gate on having earned a minimum of CHIT",
        legacy: [
            "components/home/access/LeafGateBuilder.svelte:348",
            "components_mobile/home/access_gates/EditChitGate.svelte:35",
        ],
        ...both(SETTINGS),
    },
    {
        id: "gate-set-locked",
        capability: "Lock a group, channel or community so only those invited can join",
        legacy: [
            "utils/access.ts:165",
            "components_mobile/home/access_gates/AccessGates.svelte:34",
        ],
        desktop: MADE_LOCKED,
        mobile: MADE_LOCKED,
    },
    {
        id: "gate-set-credential",
        capability: "Gate on a verified credential (old desktop only)",
        legacy: ["components/home/access/LeafGateBuilder.svelte:388"],
        ...both({
            difference:
                "credential gates aren't offered: the backend verifies none; one already set shows, to take off",
            decided: "Julian 2026-12-13",
        }),
    },
    {
        id: "gate-composite",
        capability: "Combine several gates, all of them or any one of them",
        legacy: [
            "components/home/access/AccessGateBuilder.svelte:85",
            "components/home/access/AccessGateBuilder.svelte:248",
            "components_mobile/home/access_gates/AccessGates.svelte:203",
        ],
        // set to take any one: a gate that takes all of them isn't set through the editor there
        ...both(ANY),
    },
    {
        id: "gate-recheck",
        capability: "Have members re-checked against the gates every so many days",
        legacy: [
            "components/home/access/AccessGateBuilder.svelte:206",
            "components_mobile/home/access_gates/AccessGates.svelte:173",
        ],
        desktop: SETTINGS,
        mobile: SETTINGS,
    },
    {
        id: "gate-invited-note",
        capability: "Told, while setting gates, that people invited don't have to meet them",
        legacy: [
            "components/home/access/AccessGateControl.svelte:36",
            "components_mobile/home/access_gates/AccessGates.svelte:117",
        ],
        desktop: {
            difference:
                "the note shows when creating, and in editing only before a requirement is set",
            decided: "Julian 2026-12-22",
        },
        mobile: MADE_LOCKED,
    },

    // ── seeing gates ──
    {
        id: "gate-preview-shown",
        capability: "See, before joining, that a group or community is gated",
        legacy: [
            "components/home/PreviewFooter.svelte:59",
            "components/home/communities/explore/CommunityCard.svelte:73",
            "components_mobile/home/PreviewFooter.svelte:87",
            "components_mobile/home/communities/explore/CommunityCard.svelte:141",
        ],
        desktop: MADE_LOCKED,
        mobile: MADE_LOCKED,
    },
    {
        id: "gate-details",
        capability: "See a group's gates and its re-check interval in its details",
        legacy: [
            "components/home/groupdetails/GroupDetailsBody.svelte:154",
            "components_mobile/home/groupdetails/GroupDetails.svelte:312",
        ],
        desktop: {
            untested: "fault: a token shows as its ledger id to anyone who can't edit the group",
        },
        mobile: SETTINGS,
    },

    // ── meeting gates ──
    {
        id: "gate-requirements",
        capability: "Review a gate's requirements before joining, met or not, a level at a time",
        legacy: [
            "components/home/Home.svelte:891",
            "components/home/access/AccessGateEvaluator.svelte:129",
            "components_mobile/home/SlidingModals.svelte:924",
        ],
        ...both(DIAMOND),
    },
    {
        id: "gate-join-diamond",
        capability:
            "Join a Diamond or lifetime-Diamond gated chat as such a member; anyone else is offered Diamond",
        legacy: [
            "components/home/access/AccessGateEvaluator.svelte:101",
            "components_mobile/home/access/AccessGateEvaluator.svelte:124",
        ],
        ...both(DIAMOND),
    },
    {
        id: "gate-buy-diamond",
        capability: "Buy Diamond from the join, then join",
        legacy: [
            "components/home/access/DiamondGateEvaluator.svelte:83",
            "components_mobile/home/access/DiamondGateEvaluator.svelte:13",
        ],
        desktop: BUY,
        mobile: { missing: "#10994" },
    },
    {
        id: "gate-join-pay",
        capability:
            "Pay to join: approve the price, which is taken on joining, 98% to the owners and 2% to the treasury",
        legacy: [
            "components/home/access/PaymentGateEvaluator.svelte:55",
            "components_mobile/home/access/PaymentGateEvaluator.svelte:43",
        ],
        ...both(PAY),
    },
    {
        id: "gate-pay-short",
        capability:
            "A payment the wallet can't cover, or one that would leave a balance gate on that token short, holds the join",
        legacy: [
            "components/home/access/PaymentGateEvaluator.svelte:73",
            "components_mobile/home/access/PaymentGateEvaluator.svelte:68",
            "components_mobile/home/access/BalanceGateEvaluator.svelte:35",
        ],
        ...both(
            "a payment the wallet can't cover, or that leaves a balance gate short, holds the join until topped up",
        ),
    },
    {
        id: "gate-join-balance",
        capability: "Join when you hold the minimum balance; refused when you don't",
        legacy: [
            "../../openchat-client/src/openchat.ts:8556",
            "components_mobile/home/access/BalanceGateEvaluator.svelte:35",
        ],
        ...both(BALANCE),
    },
    {
        id: "gate-join-chit",
        capability: "Join when you've earned enough CHIT; refused when you haven't",
        legacy: [
            "../../openchat-client/src/openchat.ts:8554",
            "components/home/PreviewFooter.svelte:86",
            "components_mobile/home/PreviewFooter.svelte:72",
        ],
        ...both(CHIT),
    },
    {
        id: "gate-join-neuron",
        capability: "Join a neuron-gated chat, confirming you hold a qualifying neuron",
        legacy: ["components_mobile/home/access/NeuronGateEvaluator.svelte:145"],
        ...both({ covered: "app/src/logic/join/joinGate.spec.ts" }),
    },
    {
        id: "gate-join-credential",
        capability: "Join a credential-gated chat, verifying the credential with Internet Identity",
        legacy: ["components/home/access/CredentialGateEvaluator.svelte:43"],
        ...both({
            difference:
                "the requirement says it can't be met and offers no Verify: the backend verifies no credential",
            decided: "Julian 2026-12-13",
        }),
    },
    {
        id: "gate-join-any",
        capability: "Meet an any-of gate by one requirement, paying only for that one",
        legacy: [
            "components/home/access/AccessGateEvaluator.svelte:129",
            "components_mobile/home/access/AccessGateEvaluator.svelte:162",
        ],
        ...both(ANY),
    },
    {
        id: "gate-two-levels",
        capability:
            "Join a gated channel of a gated community not yet joined, meeting the community's gates, then the channel's",
        legacy: [
            "../../openchat-client/src/openchat.ts:8592",
            "components/home/Home.svelte:891",
            "components_mobile/home/SlidingModals.svelte:912",
        ],
        ...both(TWO),
    },
    {
        id: "gate-refused",
        capability: "Refused by the backend, and told which gates weren't met",
        legacy: [
            "components/home/Home.svelte:901",
            "components_mobile/home/PreviewFooter.svelte:95",
        ],
        ...both(BALANCE),
    },
    {
        id: "gate-locked-join",
        capability: "A locked chat can't be joined: its Join says Locked",
        legacy: [
            "components/home/PreviewFooter.svelte:84",
            "components_mobile/home/PreviewFooter.svelte:71",
        ],
        ...both(LOCKED),
    },
    {
        id: "gate-invited-bypass",
        capability: "Someone invited joins without meeting the gates",
        legacy: [
            "../../openchat-client/src/openchat.ts:8600",
            "components/home/access/AccessGateControl.svelte:39",
        ],
        ...both(LOCKED),
    },
    {
        id: "gate-referral",
        capability:
            "Join a community gated on referral through a member's referral link (the gate can't be set from any tree)",
        legacy: ["../../openchat-client/src/openchat.ts:14502"],
        desktop: {
            byHand: "no tree can set this gate, so a test can't make a community that has one",
        },
        mobile: {
            byHand: "no tree can set this gate, so a test can't make a community that has one",
        },
    },
    {
        id: "gate-referral-link",
        capability: "Join a community by a member's link, and be that member's referral",
        legacy: ["../../openchat-client/src/openchat.ts:14502"],
        desktop: REFERRAL,
        mobile: REFERRAL,
    },

    // ── re-checks and lapsing ──
    {
        id: "gate-lapse",
        capability:
            "A member who no longer meets the gates at a re-check lapses, and can't send until they rejoin",
        legacy: [
            "components/home/CurrentChat.svelte:364",
            "components/home/PreviewFooter.svelte:61",
            "components_mobile/home/CurrentChat.svelte:310",
        ],
        ...both(LAPSE),
    },
    {
        id: "gate-rejoin",
        capability:
            "Rejoin after lapsing, meeting the gates again (paying again for a payment gate)",
        legacy: [
            "components/home/PreviewFooter.svelte:90",
            "components_mobile/home/PreviewFooter.svelte:79",
        ],
        ...both(LAPSE),
    },
    {
        id: "gate-lapsed-list",
        capability: "See the lapsed members in a list of their own",
        legacy: [
            "components/home/groupdetails/Members.svelte:245",
            "components_mobile/home/membership/MemberManagement.svelte:171",
        ],
        ...both(LAPSE),
    },

    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "gate-unique-person",
        capability:
            "Gate on being a verified unique person, and verify your humanity to join through one",
        legacy: [
            "components/home/access/UniqueHumanGateEvaluator.svelte:1",
            "components_mobile/home/access/UniqueHumanGateEvaluator.svelte:1",
        ],
        ...both({
            difference: "Verify humanity (the DecideAI unique person check) is not carried over",
            decided: "Julian, 2026-12-21",
        }),
    },
    {
        id: "gate-join-recurring",
        capability:
            "Told, before paying to join, that the payment recurs and how often; any gate that expires shows its period",
        legacy: [
            "components/home/access/PaymentGateEvaluator.svelte:122",
            "components_mobile/home/access/PaymentGateEvaluator.svelte:169",
            "components_mobile/home/access/AccessGateEvaluator.svelte:185",
        ],
        desktop: RECURS,
        mobile: RECURS,
    },
    {
        id: "gate-join-neuron-details",
        capability:
            "A neuron requirement names its nervous system, its minimum stake and dissolve delay, and what confirming means",
        legacy: [
            "components_mobile/home/access_gates/AccessGateText.svelte:24",
            "components_mobile/home/access/AccessGateSummary.svelte:59",
            "components/home/access/AccessGateIcon.svelte:186",
            "components/home/access/AccessGateEvaluator.svelte:148",
        ],
        desktop: { covered: "app/src/logic/join/joinGate.spec.ts" },
        mobile: { covered: "app/src/logic/join/joinGate.spec.ts" },
    },
    {
        id: "gate-join-refresh-balance",
        capability: "Refresh your balance from a join's token requirement",
        legacy: ["components_mobile/home/access/AccessGateSummary.svelte:142"],
        desktop: SHORT,
        mobile: {
            difference: "a token requirement offers to receive the token, with no refresh button",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "gate-join-chit-own",
        capability: "A CHIT requirement shows how much CHIT you've earned",
        legacy: ["components_mobile/home/access/AccessGateSummary.svelte:217"],
        desktop: {
            difference: "the old desktop UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
        mobile: {
            difference: "a CHIT requirement shows only the CHIT needed",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "gate-join-pay-details",
        capability:
            "A payment you can afford shows your balance, and how it splits between the owners and the treasury, in tokens",
        legacy: [
            "components_mobile/home/access/AccessGateSummary.svelte:164",
            "components_mobile/home/access/PaymentGateEvaluator.svelte:85",
        ],
        desktop: PAY,
        mobile: {
            difference:
                "a payment says it is charged on joining, with the 98% and 2% split, and shows the balance only when it is short",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "gate-set-neuron-delay",
        capability: "Set a neuron gate's minimum dissolve delay to any number of days",
        legacy: ["components_mobile/home/access_gates/EditNeuronGate.svelte:41"],
        desktop: { covered: "app/src/web/features/access/gates.adapter.spec.ts" },
        mobile: {
            difference: "the minimum delay is one of four fixed choices",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "gate-recheck-days",
        capability: "Set the re-check interval to any number of days",
        legacy: [
            "components/home/DurationPicker.svelte:85",
            "components/home/access/AccessGateBuilder.svelte:228",
            "components_mobile/home/access_gates/AccessGates.svelte:38",
        ],
        desktop: {
            difference: "the interval is picked from a short list",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the choices are never, weekly, monthly and quarterly",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "gate-preview-which",
        capability:
            "See which gates a community or channel has, and their amounts, before pressing Join",
        legacy: [
            "components/home/access/AccessGateIcon.svelte:117",
            "components/home/communities/explore/CommunityCard.svelte:62",
            "components/home/communities/details/ChannelCard.svelte:83",
            "components_mobile/home/communities/explore/CommunityCard.svelte:127",
        ],
        desktop: {
            difference: "a Gated label or a count shows, with the details after pressing Join",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "a lock marks a gated community, and the preview lists its requirements",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "gate-learn-more",
        capability: "Read what each kind of access gate does, from the gates editor's Learn more",
        legacy: ["components_mobile/home/access_gates/AccessGates.svelte:107"],
        desktop: {
            difference: "the old desktop UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
        mobile: {
            difference: "the gates screen has a short introduction and no link",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "gate-link-warning",
        capability:
            "The invite link's screen says anyone with the link joins without meeting the gates, and that a Diamond member earns referral rewards",
        legacy: ["components_mobile/home/membership/Share.svelte:89"],
        desktop: {
            difference: "the invite link's screen gives no warning",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the link screen says only that anyone with the link can join",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "gate-two-levels-any",
        capability:
            "Pick which payment meets an any-of gate when joining a community and its channel together",
        legacy: ["components_mobile/home/SlidingModals.svelte:911"],
        desktop: TWO_ANY,
        mobile: {
            difference: "joining both together gives no choice of payment",
            decided: "Julian 2026-12-22",
        },
    },
];
