// Bots and webhooks (#10550 phase 3): what the old trees let a user do with bots (finding one,
// adding it to a group, community or their direct chats with the permissions it gets, running its
// commands from the composer, registering their own) and with a group's or channel's webhooks.
// Finding a bot from the chat list's search is search-people, and the profile's Bot configuration
// is profile-bot-config. The seed installs the SDK's EchoBot (replica/bots.mjs). Legacy refs are
// under frontend/app/src.

const COMMAND = "a bot added to a group answers its command, for everyone in it @desktop-only";
const ARGUMENTS = "a bot's command asks for the arguments it wasn't given, then runs for everyone";
const POSTED = "a message posted to a group's webhook reaches its members under the webhook's name";
const BOT_DM = "a bot's direct chat asks which permissions to give it, reviews them and removes it";
const PROFILE =
    "a bot's name on its message opens its profile, which only an owner can change it from";

const OWN_BOTS =
    "a bot is registered, updated and removed by its owner, from the commands @desktop-only";
// developers register from a computer; whether phones need it is to be looked at again
const DESKTOP_ONLY = {
    difference: "Bots are registered, updated and removed on desktop only, for now",
    decided: "Julian 2026-12-23",
};

const DEVELOPER =
    "a developer's bot is looked over, installed, used, changed and removed in a group";
const WEBHOOK =
    "a webhook is registered, renamed, given a new URL and deleted, and only its URL of the moment posts";
const BUILT_IN =
    "the built-in commands open the poll and crypto builders, and answer /diamond and /faq";
const GIF_COMMAND =
    "/gif opens the GIF picker where it's typed on its words, and sends only the GIF picked";
const SEARCH_COMMAND =
    "/search opens the chat's search on its words, from the chat or a thread of it";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    {
        id: "bot-explore",
        capability: "Browse and search the bot directory, and open a bot from it",
        legacy: [
            "components_mobile/home/communities/explore/Explore.svelte:320",
            "components_mobile/home/communities/explore/Explore.svelte:381",
        ],
        desktop: { missing: "#11016" },
        mobile: { missing: "#11016" },
    },
    {
        id: "bot-explore-unpublished",
        capability: "Show unpublished bots in the directory (for a bot's developer)",
        legacy: ["components_mobile/home/communities/explore/BotFilters.svelte:20"],
        ...both({ missing: "#11016" }),
    },
    {
        id: "bot-details",
        capability:
            "See a bot's details: its owner, description, commands and the permissions it asks for",
        legacy: [
            "components/bots/BotMember.svelte:80",
            "components_mobile/bots/BotDetailsPage.svelte:292",
        ],
        ...both(DEVELOPER),
    },
    {
        id: "bot-profile-from-message",
        capability: "Open a bot's profile, with its commands, from its name on a message",
        legacy: [
            "components/home/ChatMessage.svelte:500",
            "components_mobile/home/ChatMessage.svelte:302",
        ],
        ...both(PROFILE),
    },
    {
        id: "bot-installed-list",
        capability: "See which bots are installed in a group or community",
        legacy: [
            "components/bots/BotsTab.svelte:152",
            "components_mobile/home/groupdetails/GroupDetails.svelte:303",
        ],
        ...both(DEVELOPER),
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
        mobile: DEVELOPER,
    },
    {
        id: "bot-install-community",
        capability: "Add a bot to a community, where its channels can use it",
        legacy: [
            "components/home/ChannelOrCommunityMembers.svelte:134",
            "components_mobile/home/communities/details/CommunitySummary.svelte:217",
        ],
        ...both("a bot added to a community answers in its channels"),
    },
    {
        id: "bot-install-autonomous",
        capability: "Grant a bot autonomous permissions, to act without a command",
        legacy: [
            "components/bots/install/BotInstaller.svelte:83",
            "components_mobile/bots/install/BotInstaller.svelte:206",
        ],
        ...both(DEVELOPER),
    },
    {
        id: "bot-permissions-change",
        capability: "Review and change an installed bot's permissions",
        legacy: [
            "components/bots/BotMember.svelte:68",
            "components_mobile/bots/BotDetailsPage.svelte:229",
        ],
        ...both(DEVELOPER),
    },
    {
        id: "bot-remove",
        capability: "Remove a bot from a group or community",
        legacy: [
            "components/bots/BotMember.svelte:57",
            "components/home/CurrentChatMenu.svelte:741",
            "components_mobile/bots/BotDetailsPage.svelte:235",
        ],
        ...both(DEVELOPER),
    },
    {
        id: "bot-dm-install",
        capability:
            "Opening a direct chat with a bot not yet added asks which permissions to give it",
        legacy: [
            "components/home/MiddlePanel.svelte:127",
            "components_mobile/home/MiddlePanel.svelte:37",
        ],
        ...both(BOT_DM),
    },
    {
        id: "bot-dm-manage",
        capability:
            "Review a bot's permissions in your direct chats, or remove it, from its chat's menu",
        legacy: [
            "components/bots/DirectChatHeader.svelte:137",
            "components_mobile/bots/DirectChatHeader.svelte:106",
        ],
        ...both(BOT_DM),
    },
    {
        id: "bot-dm-message",
        capability: "Text typed in a bot's direct chat goes to the bot, and its reply shows",
        legacy: [
            "components/home/MessageEntry.svelte:241",
            "components_mobile/home/MessageEntry.svelte:456",
        ],
        ...both("what's typed in a bot's direct chat goes to the bot, and its reply shows"),
    },
    {
        id: "bot-command-picker",
        capability: 'Typing "/" lists the commands you may run here, narrowed as you type',
        legacy: [
            "components/home/MessageEntry.svelte:452",
            "components_mobile/home/MessageEntry.svelte:695",
        ],
        desktop: COMMAND,
        mobile: ARGUMENTS,
    },
    {
        id: "bot-command-args",
        capability:
            "A command's parameters are asked for in a form: text, number, choice, user, date",
        legacy: [
            "components/home/MessageEntry.svelte:444",
            "components_mobile/home/MessageEntry.svelte:687",
        ],
        ...both(DEVELOPER),
    },
    {
        id: "bot-command-run",
        capability: "Run a bot's command, and the bot's reply shows in the chat for everyone",
        legacy: [
            "components/bots/CommandSelector.svelte:78",
            "components_mobile/bots/CommandSelector.svelte:85",
        ],
        desktop: COMMAND,
        mobile: ARGUMENTS,
    },
    {
        id: "bot-command-context",
        capability: "A bot's reply says who used which command, with its arguments",
        legacy: [
            "components/home/ChatMessage.svelte:558",
            "components_mobile/home/ChatMessage.svelte:821",
        ],
        ...both({ missing: "#11013" }),
    },
    {
        id: "bot-badge",
        capability: "A bot's messages carry a bot badge",
        legacy: [
            "components/home/ChatMessage.svelte:640",
            "components_mobile/home/message/MessageBubble.svelte:260",
        ],
        ...both(ARGUMENTS),
    },
    {
        id: "bot-ephemeral",
        capability:
            "A bot's private reply shows above the composer, and isn't one of the chat's messages",
        legacy: ["components/home/Footer.svelte:187", "components_mobile/home/Footer.svelte:143"],
        ...both(DEVELOPER),
    },
    {
        id: "bot-ephemeral-minute",
        capability: "A bot's private reply goes after a minute",
        legacy: [
            "components/bots/EphemeralMessage.svelte:28",
            "components_mobile/bots/EphemeralMessage.svelte:28",
        ],
        ...both({ covered: "app/src/logic/conversation/ephemeralReply.svelte.spec.ts" }),
    },
    {
        id: "bot-command-failure",
        capability: "A command that fails, or is sent too often, says so",
        legacy: [
            "components/bots/CommandSelector.svelte:88",
            "components_mobile/bots/CommandSelector.svelte:95",
        ],
        ...both(DEVELOPER),
    },
    {
        id: "bot-builtin-poll",
        capability: "The OpenChat bot's /poll command opens the poll builder",
        legacy: ["../../openchat-client/src/openchat.ts:15354"],
        ...both(BUILT_IN),
    },
    {
        id: "bot-builtin-commands",
        capability: "The OpenChat bot's other commands: /diamond, /faq, /crypto",
        legacy: ["../../openchat-client/src/openchat.ts:15354"],
        ...both(BUILT_IN),
    },
    {
        id: "bot-builtin-gif",
        capability: "The OpenChat bot's /gif command: the GIF picker, on the words typed",
        legacy: ["../../openchat-client/src/openchat.ts:15354"],
        ...both(GIF_COMMAND),
    },
    {
        id: "bot-builtin-search",
        capability: "The OpenChat bot's /search command: the chat's search, on the words typed",
        legacy: ["../../openchat-client/src/openchat.ts:15354"],
        ...both(SEARCH_COMMAND),
    },
    {
        id: "bot-register",
        capability: "Register a bot: its principal, endpoint and definition, and autonomous config",
        legacy: [
            "components_mobile/home/communities/explore/Explore.svelte:275",
            "components_mobile/bots/BotBuilderModal.svelte:51",
            "components/home/Home.svelte:815",
        ],
        desktop: OWN_BOTS,
        mobile: DESKTOP_ONLY,
    },
    {
        id: "bot-update",
        capability: "Update your registered bot: reload its definition, change its endpoint",
        legacy: [
            "components/home/Home.svelte:817",
            "components_mobile/home/SlidingModals.svelte:629",
        ],
        desktop: OWN_BOTS,
        mobile: DESKTOP_ONLY,
    },
    {
        id: "bot-unregister",
        capability: "Remove a bot you registered",
        legacy: [
            "components/home/Home.svelte:819",
            "components_mobile/home/SlidingModals.svelte:635",
        ],
        desktop: OWN_BOTS,
        mobile: DESKTOP_ONLY,
    },
    {
        id: "bot-proposal",
        capability: "Propose publishing a bot, or removing one, from a governance chat",
        legacy: [
            "components/home/proposal/MakeProposalModal.svelte:211",
            "components_mobile/home/proposal/MakeProposalModal.svelte:237",
        ],
        ...both({ covered: "app/src/logic/proposal/proposalForm.svelte.spec.ts" }),
    },
    {
        id: "webhook-register",
        capability: "Register a webhook in a group or channel, with a name and picture",
        legacy: [
            "components/home/CurrentChatMenu.svelte:596",
            "components/home/Home.svelte:821",
            "components_mobile/home/membership/BotsList.svelte:139",
            "components_mobile/home/SlidingModals.svelte:827",
        ],
        ...both(WEBHOOK),
    },
    {
        id: "webhook-url",
        capability: "See and copy a webhook's URL",
        legacy: [
            "components/bots/WebhookModal.svelte:128",
            "components_mobile/bots/WebhookModal.svelte:186",
        ],
        ...both(WEBHOOK),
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
        ...both(WEBHOOK),
    },
    {
        id: "webhook-regenerate",
        capability: "Regenerate a webhook's URL, after which the old one stops working",
        legacy: [
            "components/bots/WebhookModal.svelte:105",
            "components_mobile/bots/WebhookMember.svelte:85",
        ],
        ...both(WEBHOOK),
    },
    {
        id: "webhook-delete",
        capability: "Delete a webhook",
        legacy: [
            "components/bots/WebhookMember.svelte:80",
            "components_mobile/bots/WebhookMember.svelte:88",
        ],
        ...both(WEBHOOK),
    },
    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "bot-working-dots",
        capability: "A bot's reply shows working dots until the bot has finished writing it",
        legacy: [
            "components/bots/BotMessageContext.svelte:90",
            "components_mobile/bots/BotMessageContext.svelte:85",
        ],
        desktop: {
            difference: "the dots show only until the reply's first words arrive",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the dots show only until the reply's first words arrive",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "bot-ephemeral-message",
        capability:
            "A bot's private reply shows as a full message of any kind, with the bot's picture and a bar counting down the minute, paused while held",
        legacy: [
            "components/bots/EphemeralMessage.svelte:68",
            "components_mobile/bots/EphemeralMessage.svelte:80",
        ],
        desktop: {
            difference: "a private reply shows as text above the message box for a minute",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "a private reply shows as text above the message box for a minute",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "bot-install-commands-greyed",
        capability: "Installing a bot, a command greys out while a permission it needs is withheld",
        legacy: [
            "components/bots/BotCommands.svelte:28",
            "components_mobile/bots/BotCommands.svelte:33",
        ],
        desktop: DEVELOPER,
        mobile: BOT_DM,
    },
    {
        id: "bot-command-markers",
        capability: "A bot's commands are marked admin-only or as working in direct chats",
        legacy: [
            "components/bots/BotCommands.svelte:40",
            "components_mobile/bots/BotCommands.svelte:40",
        ],
        desktop: {
            difference: "the dialog lists command names and descriptions only",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "a bot's screen lists command names and descriptions only",
            decided: "Julian 2026-12-23",
        },
    },
    {
        id: "bot-permissions-explained",
        capability:
            "Installing a bot explains its command and autonomous permissions, with a Find out more link on mobile",
        legacy: [
            "components/bots/install/BotInstaller.svelte:80",
            "components_mobile/bots/BotsPermissionInfo.svelte:13",
        ],
        desktop: DEVELOPER,
        mobile: {
            difference: "the install screen has labelled switches and no explanation",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "bot-install-permissions-on",
        capability: "Installing a bot starts with every permission it asks for switched on",
        legacy: [
            "components/bots/install/BotInstaller.svelte:35",
            "components_mobile/bots/install/BotInstaller.svelte:56",
        ],
        desktop: COMMAND,
        mobile: DEVELOPER,
    },
    {
        id: "bot-details-owner",
        capability: "A bot's details name its owner",
        legacy: [
            "components/bots/install/BotProperties.svelte:60",
            "components_mobile/bots/BotDetailsPage.svelte:207",
        ],
        desktop: DEVELOPER,
        mobile: PROFILE,
    },
    {
        id: "bot-details-published",
        capability:
            "A bot's details mark whether it is published, and show its description with links and formatting",
        legacy: [
            "components/bots/install/BotProperties.svelte:54",
            "components/bots/install/BotProperties.svelte:68",
            "components_mobile/bots/BotDetailsPage.svelte:203",
            "components_mobile/bots/BotDetailsPage.svelte:285",
        ],
        desktop: {
            difference:
                "the bot's description is plain text, and nothing says whether it is published",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference:
                "the bot's description is plain text, and nothing says whether it is published",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "bot-details-picture",
        capability: "A bot's details show its picture",
        legacy: [
            "components/bots/install/BotProperties.svelte:48",
            "components_mobile/bots/BotDetailsPage.svelte:199",
        ],
        ...both(DEVELOPER),
    },
    {
        id: "bot-details-id",
        capability: "A bot's owner sees its id in its details",
        legacy: [
            "components/bots/install/BotProperties.svelte:72",
            "components_mobile/bots/install/BotProperties.svelte:72",
        ],
        desktop: {
            difference: "a bot's details don't show its id, to its owner or anyone else",
            decided: "Julian 2026-12-23",
        },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },
    {
        id: "bot-dm-start-card",
        capability: "The start of a bot's direct chat shows its description and its commands",
        legacy: [
            "components/home/InitialChatMessage.svelte:107",
            "components_mobile/home/InitialChatMessage.svelte:106",
        ],
        desktop: {
            difference: "a bot's chat starts with its first messages",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "a bot's chat starts with its first messages",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "bot-badge-chat-list",
        capability: "A bot's chat carries a bot badge in the chat list",
        legacy: [
            "components/home/ChatSummary.svelte:342",
            "components_mobile/home/ChatSummary.svelte:437",
        ],
        desktop: {
            difference: "a bot's chat looks like any other in the list",
            decided: "Julian 2026-12-23",
        },
        mobile: {
            difference: "a bot's chat looks like any other in the list",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "bot-command-param-hint",
        capability: "The command list shows each parameter's description, on hover or a press",
        legacy: [
            "components/bots/CommandSelector.svelte:165",
            "components_mobile/bots/CommandSelector.svelte:182",
        ],
        desktop: {
            difference:
                "the command list shows option names only, and the options form describes them",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference:
                "the command list shows option names only, and the options form describes them",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "bot-config-guide-link",
        capability: "The profile's bot settings link to the bot developer documentation",
        legacy: [
            "components/home/profile/UserProfile.svelte:633",
            "components_mobile/home/user_profile/BotConfig.svelte:42",
        ],
        desktop:
            "storage says what's used of a Diamond member's allowance, and Bots copies the connection details",
        mobile: {
            difference: "the bot settings have a short explanation and no link",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "webhook-picture",
        capability: "Choose a webhook's picture, which shows on its row in the list",
        legacy: [
            "components/bots/WebhookModal.svelte:156",
            "components/bots/WebhookMember.svelte:54",
            "components_mobile/bots/WebhookModal.svelte:196",
            "components_mobile/bots/WebhookMember.svelte:65",
        ],
        desktop: WEBHOOK,
        mobile: {
            difference: "a webhook keeps the picture it has, and the app has no way to change it",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "webhook-guide-link",
        capability: "Add webhook links to the bots developer guide",
        legacy: ["components_mobile/bots/WebhookModal.svelte:163"],
        desktop: {
            difference: "Add webhook has a help line and no link, and the profile links the guide",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "Add webhook has a short explanation and no link",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "webhook-badge",
        capability: "A webhook's messages carry a webhook mark",
        legacy: [
            "components/home/ChatMessage.svelte:643",
            "components_mobile/home/message/MessageBubble.svelte:262",
        ],
        ...both(
            "a message posted to a group's webhook reaches its members under the webhook's name",
        ),
    },
];
