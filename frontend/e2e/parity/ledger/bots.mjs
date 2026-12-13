// Bots and webhooks (#10550 phase 3): what the old trees let a user do with bots (finding one,
// adding it to a group, community or their direct chats with the permissions it gets, running its
// commands from the composer, registering their own) and with a group's or channel's webhooks.
// Finding a bot from the chat list's search is search-people, and the profile's Bot configuration
// is profile-bot-config. The seed installs the SDK's EchoBot (replica/bots.mjs). Legacy refs are
// under frontend/app/src.

const COMMAND = "a bot added to a group answers its command, for everyone in it @desktop-only";
const POSTED = "a message posted to a group's webhook reaches its members under the webhook's name";
const REGISTERED = "a webhook registered in Manage posts what's sent to its URL @desktop-only";

const both = (entry) => ({ desktop: entry, mobile: entry });

const NOT_YET = { untested: "not yet" };
const NATIVE_PLACEHOLDER = "Manage's Bots and webhooks is a placeholder (#10373)";
const NO_NATIVE_COMMANDS = "no command picker in the composer";
const NO_REGISTER =
    "not built; /register_bot and the others aren't offered until it is (GAPS.md, 2026-11-19)";

export const rows = [
    {
        id: "bot-explore",
        capability: "Browse and search the bot directory, and open a bot from it",
        legacy: [
            "components_mobile/home/communities/explore/Explore.svelte:320",
            "components_mobile/home/communities/explore/Explore.svelte:381",
        ],
        desktop: {
            missing: "Explore lists communities only; Manage's Bots offers the first 20",
        },
        mobile: { missing: "Explore lists communities only" },
    },
    {
        id: "bot-explore-unpublished",
        capability: "Show unpublished bots in the directory (for a bot's developer)",
        legacy: ["components_mobile/home/communities/explore/BotFilters.svelte:20"],
        ...both({ missing: "no bot directory to filter" }),
    },
    {
        id: "bot-details",
        capability:
            "See a bot's details: its owner, description, commands and the permissions it asks for",
        legacy: [
            "components/bots/BotMember.svelte:80",
            "components_mobile/bots/BotDetailsPage.svelte:292",
        ],
        desktop: { untested: "not yet (Manage's Bots, BotDialog)" },
        mobile: { missing: NATIVE_PLACEHOLDER },
    },
    {
        id: "bot-profile-from-message",
        capability: "Open a bot's profile, with its commands, from its name on a message",
        legacy: [
            "components/home/ChatMessage.svelte:502",
            "components_mobile/home/ChatMessage.svelte:304",
        ],
        ...both({ missing: "the name opens a person's profile card, with no commands" }),
    },
    {
        id: "bot-installed-list",
        capability: "See which bots are installed in a group or community",
        legacy: [
            "components/bots/BotsTab.svelte:152",
            "components_mobile/home/groupdetails/GroupDetails.svelte:303",
        ],
        desktop: NOT_YET,
        mobile: {
            missing:
                "the details list no bots (a community's shows a count only); Manage's page is a placeholder (#10373)",
        },
    },
    {
        id: "bot-install-group",
        capability: "Add a bot to a group, choosing the permissions it gets",
        legacy: [
            "components/bots/BotsTab.svelte:144",
            "components_mobile/bots/BotDetailsPage.svelte:242",
            "components_mobile/home/SlidingModals.svelte:860",
        ],
        desktop: COMMAND,
        mobile: { missing: NATIVE_PLACEHOLDER },
    },
    {
        id: "bot-install-community",
        capability: "Add a bot to a community, where its channels can use it",
        legacy: [
            "components/home/ChannelOrCommunityMembers.svelte:134",
            "components_mobile/home/communities/details/CommunitySummary.svelte:217",
        ],
        desktop: NOT_YET,
        mobile: { missing: NATIVE_PLACEHOLDER },
    },
    {
        id: "bot-install-autonomous",
        capability: "Grant a bot autonomous permissions, to act without a command",
        legacy: [
            "components/bots/install/BotInstaller.svelte:83",
            "components_mobile/bots/install/BotInstaller.svelte:206",
        ],
        desktop: { untested: "not yet (BotDialog's Autonomous permissions)" },
        mobile: { missing: NATIVE_PLACEHOLDER },
    },
    {
        id: "bot-permissions-change",
        capability: "Review and change an installed bot's permissions",
        legacy: [
            "components/bots/BotMember.svelte:68",
            "components_mobile/bots/BotDetailsPage.svelte:229",
        ],
        desktop: NOT_YET,
        mobile: { missing: NATIVE_PLACEHOLDER },
    },
    {
        id: "bot-remove",
        capability: "Remove a bot from a group or community",
        legacy: [
            "components/bots/BotMember.svelte:57",
            "components/home/CurrentChatMenu.svelte:748",
            "components_mobile/bots/BotDetailsPage.svelte:235",
        ],
        desktop: NOT_YET,
        mobile: { missing: NATIVE_PLACEHOLDER },
    },
    {
        id: "bot-dm-install",
        capability:
            "Opening a direct chat with a bot not yet added asks which permissions to give it",
        legacy: [
            "components/home/MiddlePanel.svelte:127",
            "components_mobile/home/MiddlePanel.svelte:37",
        ],
        desktop: {
            untested:
                "built: web/features/conversation/ConversationScreen.svelte (logic/bots/directBotInstall.ts, BotDialog)",
        },
        mobile: {
            missing:
                'no install step for a bot\'s direct chat (GAPS.md, "Bots for developers, and bots on native")',
        },
    },
    {
        id: "bot-dm-manage",
        capability:
            "Review a bot's permissions in your direct chats, or remove it, from its chat's menu",
        legacy: [
            "components/bots/DirectChatHeader.svelte:137",
            "components_mobile/bots/DirectChatHeader.svelte:106",
        ],
        ...both({ missing: "the bot DM's menu has neither (not in GAPS.md)" }),
    },
    {
        id: "bot-dm-message",
        capability: "Text typed in a bot's direct chat goes to the bot, and its reply shows",
        legacy: [
            "components/home/MessageEntry.svelte:241",
            "components_mobile/home/MessageEntry.svelte:456",
        ],
        ...both(NOT_YET),
    },
    {
        id: "bot-command-picker",
        capability: 'Typing "/" lists the commands you may run here, narrowed as you type',
        legacy: [
            "components/home/MessageEntry.svelte:452",
            "components_mobile/home/MessageEntry.svelte:695",
        ],
        desktop: COMMAND,
        mobile: { missing: NO_NATIVE_COMMANDS },
    },
    {
        id: "bot-command-args",
        capability:
            "A command's parameters are asked for in a form: text, number, choice, user, date",
        legacy: [
            "components/home/MessageEntry.svelte:444",
            "components_mobile/home/MessageEntry.svelte:687",
        ],
        desktop: { untested: "not yet (BotCommandDialog)" },
        mobile: { missing: NO_NATIVE_COMMANDS },
    },
    {
        id: "bot-command-run",
        capability: "Run a bot's command, and the bot's reply shows in the chat for everyone",
        legacy: [
            "components/bots/CommandSelector.svelte:78",
            "components_mobile/bots/CommandSelector.svelte:85",
        ],
        desktop: COMMAND,
        mobile: { missing: NO_NATIVE_COMMANDS },
    },
    {
        id: "bot-command-context",
        capability: "A bot's reply says who used which command, with its arguments",
        legacy: [
            "components/home/ChatMessage.svelte:560",
            "components_mobile/home/ChatMessage.svelte:823",
        ],
        ...both({
            missing:
                "the reply's byline says who used which command (logic/conversation/messageRow.ts botByline), not its arguments",
        }),
    },
    {
        id: "bot-badge",
        capability: "A bot's messages carry a bot badge",
        legacy: [
            "components/home/ChatMessage.svelte:642",
            "components_mobile/home/message/MessageBubble.svelte:260",
        ],
        desktop: {
            untested:
                "built: web/features/conversation/MessageArea.svelte (logic/conversation/messageRow.ts sentByBot)",
        },
        mobile: {
            untested:
                "built: native/features/conversation/ConversationScreen.svelte (logic/conversation/messageRow.ts sentByBot)",
        },
    },
    {
        id: "bot-ephemeral",
        capability: "A bot's private reply shows above the composer for a minute",
        legacy: ["components/home/Footer.svelte:187", "components_mobile/home/Footer.svelte:143"],
        desktop: {
            untested:
                "built: web/features/conversation/MessageArea.svelte (logic/conversation/ephemeralReply.svelte.ts)",
        },
        mobile: {
            untested:
                "built: native/features/conversation/ConversationComposer.svelte (logic/conversation/ephemeralReply.svelte.ts)",
        },
    },
    {
        id: "bot-command-failure",
        capability: "A command that fails, or is sent too often, says so",
        legacy: [
            "components/bots/CommandSelector.svelte:88",
            "components_mobile/bots/CommandSelector.svelte:95",
        ],
        desktop: NOT_YET,
        mobile: { missing: NO_NATIVE_COMMANDS },
    },
    {
        id: "bot-builtin-commands",
        capability:
            "The OpenChat bot's own commands: /diamond, /faq, /poll, /crypto, /gif, /search",
        legacy: ["../../openchat-client/src/openchat.ts:15354"],
        desktop: { untested: "not yet (/gif and /search aren't offered, decided 2026-11-19)" },
        mobile: { missing: NO_NATIVE_COMMANDS },
    },
    {
        id: "bot-register",
        capability: "Register a bot: its principal, endpoint and definition, and autonomous config",
        legacy: [
            "components_mobile/home/communities/explore/Explore.svelte:275",
            "components_mobile/bots/BotBuilderModal.svelte:46",
            "components/home/Home.svelte:820",
        ],
        ...both({ missing: NO_REGISTER }),
    },
    {
        id: "bot-update",
        capability: "Update your registered bot: reload its definition, change its endpoint",
        legacy: [
            "components/home/Home.svelte:822",
            "components_mobile/home/SlidingModals.svelte:629",
        ],
        ...both({ missing: NO_REGISTER }),
    },
    {
        id: "bot-unregister",
        capability: "Remove a bot you registered",
        legacy: [
            "components/home/Home.svelte:824",
            "components_mobile/home/SlidingModals.svelte:635",
        ],
        ...both({ missing: NO_REGISTER }),
    },
    {
        id: "bot-proposal",
        capability: "Propose publishing a bot, or removing one, from a governance chat",
        legacy: [
            "components/home/proposal/MakeProposalModal.svelte:253",
            "components_mobile/home/proposal/MakeProposalModal.svelte:252",
        ],
        ...both({
            missing:
                'no way to make a proposal: logic/proposal/proposalForm has no view (GAPS.md, "Bots for developers, and bots on native")',
        }),
    },
    {
        id: "webhook-register",
        capability: "Register a webhook in a group or channel, with a name and picture",
        legacy: [
            "components/home/CurrentChatMenu.svelte:603",
            "components/home/Home.svelte:826",
            "components_mobile/home/membership/BotsList.svelte:139",
            "components_mobile/home/SlidingModals.svelte:827",
        ],
        desktop: REGISTERED,
        mobile: { missing: NATIVE_PLACEHOLDER },
    },
    {
        id: "webhook-url",
        capability: "See and copy a webhook's URL",
        legacy: [
            "components/bots/WebhookModal.svelte:128",
            "components_mobile/bots/WebhookModal.svelte:186",
        ],
        desktop: REGISTERED,
        mobile: { missing: NATIVE_PLACEHOLDER },
    },
    {
        id: "webhook-post",
        capability:
            "A message posted to a webhook's URL shows in the chat under the webhook's name",
        legacy: [
            "components/home/ChatEvent.svelte:146",
            "components_mobile/home/ChatEvent.svelte:145",
        ],
        ...both(POSTED),
    },
    {
        id: "webhook-edit",
        capability: "Rename a webhook or change its picture",
        legacy: [
            "components/bots/WebhookMember.svelte:72",
            "components_mobile/bots/WebhookMember.svelte:60",
        ],
        desktop: NOT_YET,
        mobile: { missing: NATIVE_PLACEHOLDER },
    },
    {
        id: "webhook-regenerate",
        capability: "Regenerate a webhook's URL, after which the old one stops working",
        legacy: [
            "components/bots/WebhookModal.svelte:105",
            "components_mobile/bots/WebhookMember.svelte:85",
        ],
        desktop: NOT_YET,
        mobile: { missing: NATIVE_PLACEHOLDER },
    },
    {
        id: "webhook-delete",
        capability: "Delete a webhook",
        legacy: [
            "components/bots/WebhookMember.svelte:80",
            "components_mobile/bots/WebhookMember.svelte:88",
        ],
        desktop: NOT_YET,
        mobile: { missing: NATIVE_PLACEHOLDER },
    },
];
