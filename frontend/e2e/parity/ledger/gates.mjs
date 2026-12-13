// Access gates (#10550 phase 3): setting a group's, channel's or community's gates, and meeting
// them to join, in the old trees and the new. What a gate asks is decided by the backend
// (libraries/gated_groups); the client only pre-checks what it can from the user's own data
// (openchat-client's doesUserMeetAccessGate) and every tree walks the same GateEvaluation
// (logic/access) and join flow (logic/join). Streaks and account age are prize limits, not access
// gates (prizes.mjs). Legacy refs are under frontend/app/src.

const NOT_YET = { untested: "not yet" };

const DIAMOND = "a Diamond-gated group lets a Diamond member in and holds others back";
const PAY = "a payment gate charges the joiner its price and pays the owner 98%";
const BALANCE =
    "a token balance gate refuses someone short of it, and admits them once they hold it";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    // ── setting gates ──
    {
        id: "gate-editor",
        capability:
            "Set a group's, channel's or community's gates when making it, and change them later",
        legacy: [
            "components/home/VisibilityControl.svelte:197",
            "components/home/createOrUpdateGroup/CreateOrUpdateGroup.svelte:193",
            "components/home/communities/edit/Edit.svelte:163",
            "components_mobile/home/createOrUpdateGroup/GroupInfo.svelte:299",
            "components_mobile/home/communities/createOrUpdate/CommunityInfo.svelte:284",
            "components_mobile/home/SlidingModals.svelte:720",
        ],
        desktop: NOT_YET,
        mobile: { untested: "not yet (no New channel on native: communities.mjs)" },
    },
    {
        id: "gate-diamond-only",
        capability: "Only Diamond members can add gates",
        legacy: [
            "components/home/VisibilityControl.svelte:45",
            "components_mobile/home/access_gates/AccessGates.svelte:122",
        ],
        desktop: {
            untested:
                "not yet (editing needs Diamond too, as the old mobile; the old desktop asked only when making a group or community, never for a channel)",
        },
        mobile: { untested: "not yet (gates already set can be taken off without it)" },
    },
    {
        id: "gate-set-diamond",
        capability: "Gate on Diamond membership, or on lifetime Diamond",
        legacy: [
            "components/home/access/LeafGateBuilder.svelte:355",
            "components_mobile/home/access_gates/AccessGates.svelte:157",
        ],
        ...both(NOT_YET),
    },
    {
        id: "gate-set-payment",
        capability: "Gate on a one-off payment in a token, at a price",
        legacy: [
            "components/home/access/LeafGateBuilder.svelte:308",
            "components_mobile/home/access_gates/EditPaymentGate.svelte:50",
        ],
        ...both({
            untested:
                "not yet (any price above 0, where the old editors asked at least 100 × the token's fee)",
        }),
    },
    {
        id: "gate-set-balance",
        capability: "Gate on holding a minimum balance of a token",
        legacy: [
            "components/home/access/LeafGateBuilder.svelte:328",
            "components_mobile/home/access_gates/EditBalanceGate.svelte:46",
        ],
        ...both({
            untested:
                "not yet (only the tokens a payment gate can take, and any amount above 0: #10817)",
        }),
    },
    {
        id: "gate-set-neuron",
        capability: "Gate on holding an SNS neuron, with a minimum stake and dissolve delay",
        legacy: [
            "components/home/access/LeafGateBuilder.svelte:279",
            "components_mobile/home/access_gates/EditNeuronGate.svelte:43",
        ],
        ...both(NOT_YET),
    },
    {
        id: "gate-set-chit",
        capability: "Gate on having earned a minimum of CHIT",
        legacy: [
            "components/home/access/LeafGateBuilder.svelte:348",
            "components_mobile/home/access_gates/EditChitGate.svelte:35",
        ],
        ...both(NOT_YET),
    },
    {
        id: "gate-set-locked",
        capability: "Lock a group, channel or community so only those invited can join",
        legacy: [
            "utils/access.ts:165",
            "components_mobile/home/access_gates/AccessGates.svelte:34",
        ],
        desktop: NOT_YET,
        mobile: {
            untested:
                "built: native/features/groupSettings/GatesPage.svelte (settings.adapter.ts SWITCH_GATES' locked_gate)",
        },
    },
    {
        id: "gate-set-credential",
        capability: "Gate on a verified credential (old desktop only)",
        legacy: ["components/home/access/LeafGateBuilder.svelte:388"],
        ...both({
            missing:
                "not offered (the design retired credential gates): one already set shows, to take off",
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
        ...both(NOT_YET),
    },
    {
        id: "gate-recheck",
        capability: "Have members re-checked against the gates every so many days",
        legacy: [
            "components/home/access/AccessGateBuilder.svelte:206",
            "components_mobile/home/access_gates/AccessGates.svelte:173",
        ],
        desktop: { untested: "not yet (1 day to 6 months, from a list)" },
        mobile: { untested: "not yet (weekly, monthly or quarterly)" },
    },
    {
        id: "gate-invited-note",
        capability: "Told, while setting gates, that people invited don't have to meet them",
        legacy: [
            "components/home/access/AccessGateControl.svelte:36",
            "components_mobile/home/access_gates/AccessGates.svelte:117",
        ],
        desktop: {
            untested: "not yet (said only while no gate is set: the library's empty state)",
        },
        mobile: NOT_YET,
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
        ...both({ untested: "not yet (how many requirements, not which)" }),
    },
    {
        id: "gate-details",
        capability: "See a group's gates and its re-check interval in its details",
        legacy: [
            "components/home/groupdetails/GroupDetailsBody.svelte:154",
            "components_mobile/home/groupdetails/GroupDetails.svelte:312",
        ],
        desktop: NOT_YET,
        mobile: {
            untested:
                "built: native/features/details/GroupDetails.svelte (RequirementsCard, read only, for those Manage isn't for)",
        },
    },

    // ── meeting gates ──
    {
        id: "gate-requirements",
        capability: "Review a gate's requirements before joining, met or not, a level at a time",
        legacy: [
            "components/home/Home.svelte:896",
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
        desktop: {
            untested: "not yet (Get Diamond swaps to the Diamond dialog; Join again after: #10815)",
        },
        mobile: {
            missing:
                "buying isn't built: Get Diamond opens Diamond, whose Upgrade only says paying is coming (GAPS.md: Diamond purchase on native)",
        },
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
        desktop: NOT_YET,
        mobile: { untested: "not yet (no Get ICP or wallet address: #10378)" },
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
        ...both(NOT_YET),
    },
    {
        id: "gate-join-neuron",
        capability: "Join a neuron-gated chat, confirming you hold a qualifying neuron",
        legacy: ["components_mobile/home/access/NeuronGateEvaluator.svelte:145"],
        ...both(NOT_YET),
    },
    {
        id: "gate-join-credential",
        capability: "Join a credential-gated chat, verifying the credential with Internet Identity",
        legacy: ["components/home/access/CredentialGateEvaluator.svelte:43"],
        desktop: {
            untested:
                "built: web/features/join/JoinGateDialogScreen.svelte (logic/join/joinGate.ts verifyCredential)",
        },
        mobile: {
            missing:
                "a credential can't be verified: the join sheet shows it unmet (native doesn't call logic/join verifyCredential)",
        },
    },
    {
        id: "gate-join-any",
        capability: "Meet an any-of gate by one requirement, paying only for that one",
        legacy: [
            "components/home/access/AccessGateEvaluator.svelte:129",
            "components_mobile/home/access/AccessGateEvaluator.svelte:162",
        ],
        desktop: NOT_YET,
        mobile: {
            untested:
                "not yet (takes a requirement already met, else the first payment the wallet covers; no picking: #10844)",
        },
    },
    {
        id: "gate-two-levels",
        capability:
            "Join a gated channel of a gated community not yet joined, meeting the community's gates, then the channel's",
        legacy: [
            "../../openchat-client/src/openchat.ts:8592",
            "components/home/Home.svelte:896",
            "components_mobile/home/SlidingModals.svelte:912",
        ],
        ...both(NOT_YET),
    },
    {
        id: "gate-refused",
        capability: "Refused by the backend, and told which gates weren't met",
        legacy: [
            "components/home/Home.svelte:906",
            "components_mobile/home/PreviewFooter.svelte:95",
        ],
        ...both({ untested: 'not yet (says "Access gate not met", not which: #10815)' }),
    },
    {
        id: "gate-locked-join",
        capability: "A locked chat can't be joined: its Join says Locked",
        legacy: [
            "components/home/PreviewFooter.svelte:84",
            "components_mobile/home/PreviewFooter.svelte:71",
        ],
        ...both(NOT_YET),
    },
    {
        id: "gate-invited-bypass",
        capability: "Someone invited joins without meeting the gates",
        legacy: [
            "../../openchat-client/src/openchat.ts:8600",
            "components/home/access/AccessGateControl.svelte:39",
        ],
        ...both(NOT_YET),
    },
    {
        id: "gate-referral",
        capability:
            "Join a community gated on referral through a member's referral link (the gate can't be set from any tree)",
        legacy: ["../../openchat-client/src/openchat.ts:14502"],
        ...both(NOT_YET),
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
        ...both(NOT_YET),
    },
    {
        id: "gate-rejoin",
        capability:
            "Rejoin after lapsing, meeting the gates again (paying again for a payment gate)",
        legacy: [
            "components/home/PreviewFooter.svelte:90",
            "components_mobile/home/PreviewFooter.svelte:79",
        ],
        ...both(NOT_YET),
    },
    {
        id: "gate-lapsed-list",
        capability: "See the lapsed members in a list of their own",
        legacy: [
            "components/home/groupdetails/Members.svelte:245",
            "components_mobile/home/membership/MemberManagement.svelte:171",
        ],
        ...both(NOT_YET),
    },
];
