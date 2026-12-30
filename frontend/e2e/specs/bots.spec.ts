import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Principal } from "@icp-sdk/core/principal";
import { botId, forwardPriceChart, installBot, uninstallBot } from "../fixtures/bots";
import { createChannel, createCommunity } from "../fixtures/communities";
import { groupOfTwo, openGroupDetails } from "../fixtures/groups";
import type { Locator } from "@playwright/test";
import {
    composer,
    expectConfirmed,
    expectMessage,
    messageAction,
    messageRow,
    PHOTO,
    sendText,
} from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { followLink, goToDirectChat, openDirectChat, openGroup } from "../fixtures/routes";
import type { User } from "../fixtures/users";
import { postToWebhook, registerWebhook } from "../fixtures/webhooks";

// Bots and webhooks (#10550 phase 3). The seed installs the bot SDK's sample echo bot and publishes
// it (replica/bots.mjs), so every user is offered it. Adding one through Manage is desktop's here;
// its commands are run in both trees.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

async function openManage(user: User, section: string) {
    await user.page.getByRole("main").getByRole("button", { name: "More options" }).click();
    await user.page.getByRole("menuitem", { name: /^(Manage group|Group details)$/ }).click();
    await user.page.getByRole("dialog").getByRole("button", { name: section, exact: true }).click();
}

test("a bot added to a group answers its command, for everyone in it @desktop-only", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("bots"));
    await openGroup(a, groupId);

    await openManage(a, "Bots");
    await a.page
        .getByRole("button", { name: /EchoBot/ })
        .first()
        .click();
    await a.page.getByRole("button", { name: "Choose permissions" }).click();
    // every permission starts on (#11233); /echo needs to send text
    const sendText = a.page.getByRole("switch", { name: /send text messages/i });
    await expect(sendText).toHaveAttribute("aria-checked", "true");
    await a.page.getByRole("button", { name: "Install into group" }).click();
    // The dialog closes once the backend has installed it. Manage lists it before then (the
    // client's own copy), and leaving the page that soon drops the install still on its way (#10712)
    await expect(
        a.page.getByRole("dialog").filter({ hasText: /Install into group|Working…/ }),
    ).toHaveCount(0);
    await expect(a.page.getByText(/installed bots\s*·\s*1/i)).toBeVisible();
    await a.page.keyboard.press("Escape");
    await openGroup(a, groupId);
    await expect(a.page.getByText(/added by/).first()).toBeVisible();

    const said = unique("echo me");
    const composer = a.page.getByRole("textbox", { name: /message/i });
    const picker = a.page.getByRole("listbox", { name: "Bot commands" });
    // the picker offers /echo once A's client has heard the bot is installed
    await expect(async () => {
        await composer.fill("");
        await composer.pressSequentially("/ec");
        await expect(picker.getByRole("option", { name: /\/echo/ })).toBeVisible({
            timeout: 2_000,
        });
    }).toPass({ timeout: 60_000 });
    await composer.pressSequentially(`ho ${said}`);
    await composer.press("Enter");

    await openGroup(b, groupId);
    await expectMessage(b, said);
    // sent by the bot, its name over the message
    await expect(
        b.page.getByRole("main").getByText("EchoBot", { exact: true }).first(),
    ).toBeVisible();
});

/** Types `typed` in the composer until the bot command `name` is offered (its bot was just added). */
async function offered(user: User, typed: string, name: string) {
    const option = user.page
        .getByRole("listbox", { name: "Bot commands" })
        .getByRole("option", { name: new RegExp(`/${name}\\b`) });
    await expect(async () => {
        await composer(user).fill("");
        await composer(user).pressSequentially(typed);
        await expect(option).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 60_000 });
    return option;
}

test("a bot's command asks for the arguments it wasn't given, then runs for everyone", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("commands"));
    await openGroup(a, groupId);
    // no bot here yet: the built-in commands only (#11019 invariant 1)
    await offered(a, "/", "poll");
    await expect(a.page.getByRole("option", { name: /\/echo\b/ })).toHaveCount(0);
    await installBot(a, groupId, "EchoBot");

    await (await offered(a, "/ec", "echo")).click();
    const form = a.page.getByRole("dialog", { name: "/echo" });
    const send = form.getByRole("button", { name: "Send", exact: true });
    await expect(send).toBeDisabled();
    const said = unique("asked for");
    await form.getByRole("textbox").first().fill(said);
    await send.click();
    await expect(form).toHaveCount(0);

    await openGroup(b, groupId);
    await expectMessage(b, said);
    // as the bot's reply to A's command, marked as a bot's
    await expect(b.page.getByText(/used \/echo/).last()).toBeVisible();
    await expect(b.page.getByRole("img", { name: "Bot", exact: true }).last()).toBeVisible();
});

// #11030
test("a bot's name on its message opens its profile, which only an owner can change it from", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("profile"));
    await openGroup(a, groupId);
    // the app has loaded: the client can't find the bot before then
    await offered(a, "/", "poll");
    await installBot(a, groupId, "EchoBot");
    const said = unique("hello");
    await (await offered(a, "/ec", "echo")).click();
    const form = a.page.getByRole("dialog", { name: "/echo" });
    await form.getByRole("textbox").first().fill(said);
    await form.getByRole("button", { name: "Send", exact: true }).click();
    await expectMessage(a, said);

    const change = (user: User) =>
        user.page.getByRole("button", {
            name: user.tree === "mobile" ? "Update bot" : "Edit permissions",
        });
    const openProfile = async (user: User) => {
        await user.page
            .getByRole("button", { name: /^EchoBot/ })
            .last()
            .click();
        await expect(user.page.getByText("/echo", { exact: true }).last()).toBeVisible();
        // whose it is, by name and not by user id
        await expect(user.page.getByText(/created by @(?![a-z0-9]{5}-)\S+/).last()).toBeVisible();
    };
    await openProfile(a);
    await expect(change(a)).toBeVisible();

    await openGroup(b, groupId);
    await expectMessage(b, said);
    await openProfile(b);
    await expect(b.page.getByText(/Only admins can change its permissions/)).toBeVisible();
    await expect(change(b)).toHaveCount(0);

    // #11390 invariant 2: removed while A still has it open, it isn't offered to install in its place
    await expect(change(a)).toBeVisible();
    await uninstallBot(a, groupId, "EchoBot");
    await expect(a.page.getByText(/EchoBot isn’t installed in .* any more/)).toBeVisible();
    await expect(change(a)).toHaveCount(0);
    await expect(
        a.page.getByRole("button", { name: /^(Install|Choose permissions)$/ }),
    ).toHaveCount(0);
});

test("the built-in commands open the poll and crypto builders, and answer /diamond and /faq", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("builtin"));
    await openGroup(a, groupId);
    // Invariant: a command still listed is run by Send, never posted as a message
    await offered(a, "/poll", "poll");
    await a.page.getByRole("button", { name: "Send message" }).click();
    await expect(
        a.page
            .getByRole(a.tree === "mobile" ? "region" : "dialog", { name: /poll/i })
            .getByRole("textbox")
            .first(),
    ).toBeVisible();
    // nothing was sent for it
    await expect(a.page.getByText("/poll", { exact: true })).toHaveCount(0);

    await openGroup(a, groupId);
    await offered(a, "/crypto", "crypto");
    await a.page.getByRole("button", { name: "Send message" }).click();
    await expect(
        a.page
            .getByRole(a.tree === "mobile" ? "region" : "dialog", { name: /send|crypto/i })
            .getByRole("textbox")
            .first(),
    ).toBeVisible();

    // these two are answered in the chat, for everyone
    await openGroup(a, groupId);
    await offered(a, "/diamond", "diamond");
    await a.page.getByRole("button", { name: "Send message" }).click();
    await (await offered(a, "/faq", "faq")).click();
    const form = a.page.getByRole("dialog", { name: "/faq" });
    await form
        .getByRole("button")
        .filter({ hasNotText: /^(Send|Cancel|Close)?$/ })
        .first()
        .click();
    await form.getByRole("button", { name: "Send", exact: true }).click();
    await expect(form).toHaveCount(0);
    await openGroup(b, groupId);
    // the answers' links: the commands posted as text would have neither. The last is the chat's own,
    // the chat list's row having one too
    await expect(
        b.page.getByRole("link", { name: /Tell me about Diamond membership/ }).last(),
    ).toBeVisible();
    await expect(b.page.getByRole("link", { name: /FAQ: / }).last()).toBeVisible();
});

/** Types a command in `box` and runs it with Send, as one still listed is. */
async function runCommand(user: User, box: Locator, typed: string) {
    const name = typed.split(" ")[0];
    await expect(async () => {
        await box.fill("");
        await box.pressSequentially(typed);
        await expect(
            user.page
                .getByRole("listbox", { name: "Bot commands" })
                .getByRole("option", { name: new RegExp(`${name}\\b`) }),
        ).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 60_000 });
    await user.page.getByRole("button", { name: "Send message" }).last().click();
}

/** A search's text box: a plain one on desktop, a search field on a phone. */
const searchField = (user: User, name: string) =>
    user.page.getByRole(user.tree === "mobile" ? "searchbox" : "textbox", { name });

const threadComposer = (user: User) => user.page.getByRole("textbox", { name: /^Reply to/ });

const KLIPY = ["https://api.klipy.com/**", "https://static.klipy.com/**"];

/**
 * The suite's `test` with A's GIF searches answered in place of KLIPY, with one GIF named for what
 * was searched for. `gifSearches` is the searches, as they come ("" for the trending ones). KLIPY is
 * given back as the test ends, passed or not: the pair's other tests share A's page.
 */
const gifTest = test.extend<{ gifSearches: string[] }>({
    gifSearches: async ({ pair }, use) => {
        const { page } = pair.a;
        const searches: string[] = [];
        await page.route(KLIPY[0], (route) => {
            const q = new URL(route.request().url()).searchParams.get("q") ?? "";
            searches.push(q);
            const media = { url: "https://static.klipy.com/e2e.gif", dims: [16, 16] };
            return route.fulfill({
                json: {
                    results: [
                        {
                            id: `gif-${q}`,
                            title: `GIF of ${q === "" ? "trending" : q}`,
                            media_formats: { tinygif: media, mediumgif: media, mp4: media },
                        },
                    ],
                },
            });
        });
        await page.route(KLIPY[1], (route) =>
            route.fulfill({ contentType: PHOTO.mimeType, body: PHOTO.buffer }),
        );
        await use(searches);
        for (const url of KLIPY) await page.unroute(url);
    },
});

// #11488 invariants 1 and 2
gifTest(
    "/gif opens the GIF picker where it's typed on its words, and sends only the GIF picked",
    async ({ pair, gifSearches }) => {
        const { a, b, idB } = pair;
        const groupId = await groupOfTwo(a, b, idB, unique("gifs"));
        const otherId = await groupOfTwo(a, b, idB, unique("other"));
        const root = unique("a thread for a GIF");
        await openGroup(a, groupId);
        await sendText(a, root);
        await expectConfirmed(a, root);

        const field = searchField(a, "Search GIFs");
        await runCommand(a, composer(a), "/gif happy cats");
        await expect(field).toHaveValue("happy cats");
        await expect(a.page.getByRole("button", { name: "GIF of happy cats" })).toBeVisible();
        // searched for as they are, not the trending ones first
        expect(gifSearches).toEqual(["happy cats"]);

        // another chat gone to in the app has its own picker, closed. A group, which the app has
        // already: a chat still loading would start afresh whatever the last one left open
        await followLink(a, `${a.tree === "desktop" ? "/chats" : ""}/group/${otherId}`);
        await expect(a.page).toHaveURL(new RegExp(`/group/${otherId}`));
        await expect(messageRow(a, root)).toHaveCount(0);
        await expect(composer(a)).toBeVisible();
        await expect(field).toHaveCount(0);

        // with no words, the trending ones
        await openGroup(a, groupId);
        await runCommand(a, composer(a), "/gif");
        await expect(a.page.getByRole("button", { name: "GIF of trending" })).toBeVisible();
        await expect(field).toHaveValue("");

        // typed in a thread, the thread's own picker: the GIF picked is a reply
        await openGroup(a, groupId);
        await messageAction(a, root, "thread");
        await runCommand(a, threadComposer(a), "/gif dogs");
        await expect(field).toHaveCount(1);
        await expect(field).toHaveValue("dogs");
        await a.page.getByRole("button", { name: "GIF of dogs" }).click();
        // desktop attaches it for a caption, a phone sends it at once
        if (a.tree === "desktop") {
            await a.page.getByRole("button", { name: "Send message" }).last().click();
        }

        // B has the reply, and nothing in the chat since the message it's on
        await openGroup(b, groupId);
        await expect(
            messageRow(b, root).getByRole("button", { name: /^Open thread, 1 repl/ }),
        ).toBeVisible();
        const after = unique("after the GIF");
        await openGroup(a, groupId);
        await sendText(a, after);
        await expectMessage(b, after);
        const latest = await b.page.evaluate(
            (groupId) =>
                window.__ocTest!.client.lookupChatSummary({ kind: "group_chat", groupId })
                    ?.latestMessage?.event.messageIndex,
            groupId,
        );
        expect(latest).toBe(1);
    },
);

// #11488 invariant 3
test("/search opens the chat's search on its words, from the chat or a thread of it", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const word = unique("needle").split(" ")[1];
    const groupId = await groupOfTwo(a, b, idB, unique("search command"));
    await openGroup(a, groupId);
    const root = `first ${word}`;
    await sendText(a, root);
    await sendText(a, "nothing to see");
    await sendText(a, `second ${word}`);
    await expectConfirmed(a, `second ${word}`);
    // the search is the replica's, which has them once B does
    await openGroup(b, groupId);
    await expectMessage(b, `second ${word}`);

    const field = searchField(a, "Search in this chat");
    await runCommand(a, composer(a), `/search ${word}`);
    await expect(field).toHaveValue(word);
    await expect(field).toBeFocused();
    await expect(a.page.getByText("1 of 2", { exact: true })).toBeVisible();

    // with no words, it opens to be typed in
    await openGroup(a, groupId);
    await runCommand(a, composer(a), "/search");
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("");

    // from a thread, the chat's own search
    await openGroup(a, groupId);
    await messageAction(a, root, "thread");
    await runCommand(a, threadComposer(a), `/search ${word}`);
    await expect(field).toHaveValue(word);
    await expect(field).toBeFocused();
    await expect(a.page.getByText("1 of 2", { exact: true })).toBeVisible();

    // again with it open: on the new words, and the field has the focus again. A phone's thread has
    // closed; desktop's is still open beside the chat
    if (a.tree === "mobile") await messageAction(a, root, "thread");
    await runCommand(a, threadComposer(a), "/search nothing");
    await expect(field).toHaveValue("nothing");
    await expect(field).toBeFocused();
    await expect(a.page.getByText("1 of 1", { exact: true })).toBeVisible();
});

// #11047 invariant 4: the sheet is closed, not just out of sight, so it can't take Android's back
// (only the app has that; its part is tested in native/shell/overlays.svelte.spec.ts)
test("blocking someone closes the command form open in their chat, for good @mobile-only", async ({
    pair,
}) => {
    const { a, idB } = pair;
    await openDirectChat(a, idB);
    await (await offered(a, "/faq", "faq")).click();
    const form = a.page.getByRole("dialog", { name: "/faq" });
    await expect(form).toBeVisible();

    // as from another device: the sheet covers the chat's own menu
    const block = (blocked: boolean) =>
        a.page.evaluate(
            ({ idB, blocked }) => window.__ocTest!.client.setBlockedInDirectChat(idB, blocked),
            { idB, blocked },
        );
    await block(true);
    await expect(form).toHaveCount(0);
    await expect(composer(a)).toHaveCount(0);

    await block(false);
    await expect(composer(a)).toBeVisible();
    await expect(form).toHaveCount(0);
    // the pair's other tests start from an empty draft
    await composer(a).fill("");
});

// #11029
test("a bot's direct chat asks which permissions to give it, reviews them and removes it", async ({
    pair,
}) => {
    const { a } = pair;
    const mobile = a.tree === "mobile";
    const bot = await botId(a, "EchoBot");
    const install = a.page.getByRole("button", {
        name: mobile ? "Install" : "Install bot",
        exact: true,
    });
    const sendText = a.page.getByRole("switch", { name: /send text messages/i });
    const openChatMenu = async () => {
        const kebab = mobile
            ? a.page.getByRole("button", { name: /^(Chat|More) options$/ })
            : a.page.getByRole("main").getByRole("button", { name: "More options" });
        await kebab.click();
    };
    const chatMenu = async (item: string) => {
        await openChatMenu();
        await a.page.getByRole("menuitem", { name: item }).click();
    };
    // desktop's dialog starts on the bot's details
    const permissions = async () => {
        if (!mobile) await a.page.getByRole("button", { name: "Choose permissions" }).click();
    };

    // the bot's row in the chat list: its name, then the time
    const row = a.page.getByRole("button", { name: /^EchoBot \d/ });
    const turnDown = async () => {
        await permissions();
        await expect(sendText).toBeVisible();
        await a.page
            .getByRole("button", { name: mobile ? "Back" : "Close", exact: true })
            .last()
            .click();
        await expect(sendText).toHaveCount(0);
        await expect(a.page).not.toHaveURL(new RegExp(bot));
        await expect(row).toHaveCount(0);
    };

    // turned down, the chat goes
    await openDirectChat(a, bot);
    await turnDown();

    // asked again the next time, and installed with what's switched on: not what it starts with
    // (all on)
    await goToDirectChat(a, bot);
    await permissions();
    // with it off, /echo is said to stop working (#11213 invariant 1)
    const stopping = a.page.getByText(/will stop working/);
    await expect(sendText).toHaveAttribute("aria-checked", "true");
    await sendText.click();
    await expect(sendText).toHaveAttribute("aria-checked", "false");
    await expect(stopping).toBeVisible();
    await install.click();
    await expect(sendText).toHaveCount(0);

    // the backend has them: they're there after a reload, and the bot isn't asked about again
    await expect(async () => {
        await openDirectChat(a, bot);
        await chatMenu("Review bot permissions");
        await expect(sendText).toHaveAttribute("aria-checked", "false", { timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
    await a.page
        .getByRole("button", { name: mobile ? "Back" : "Close", exact: true })
        .last()
        .click();
    await expect(sendText).toHaveCount(0);

    await a.page.goto("/");
    await expect(row).toBeVisible();
    await openDirectChat(a, bot);

    // deleting the chat would leave the bot, so only removing it is offered
    await openChatMenu();
    await expect(a.page.getByRole("menuitem", { name: "Remove bot" })).toBeVisible();
    await expect(a.page.getByRole("menuitem", { name: "Delete chat" })).toHaveCount(0);
    await a.page.getByRole("menuitem", { name: "Remove bot" }).click();
    if (!mobile)
        await a.page
            .getByRole("button", { name: /^Remove/ })
            .last()
            .click();
    await expect(a.page).not.toHaveURL(new RegExp(bot));
    // mobile's is sent once its Undo has gone
    await expect(a.page.getByRole("button", { name: "Undo" })).toHaveCount(0);
    // gone, so it's asked about again, and turned down the chat goes again
    await goToDirectChat(a, bot);
    await turnDown();
});

// #11201 invariant 1
test("a bot's price chart message shows its chart and where its prices are from", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("prices"));
    const title = unique("ADA 3 days");
    await forwardPriceChart(a, groupId, title);

    await openGroup(b, groupId);
    const message = messageRow(b, title);
    await expect(message.getByRole("slider", { name: title })).toBeVisible();
    await expect(message.getByRole("link", { name: "CoinGecko" })).toBeVisible();
});

// what a bot asks for to send text (the message permissions' first bit), and nothing more
const SENDS_TEXT = { chat: 0, community: 0, message: 1 };
const HELLO = {
    description: "Says hello",
    commands: [{ name: "hello", description: "Say it", params: [], permissions: SENDS_TEXT }],
};

/** What OpenChat's signed token tells a bot about the command it's to run. */
type AskedOfBot = { name: string; args: unknown; messageId: string };

/** A bot's answer to a command: its status, and its body as JSON (a message, or why it failed). */
type BotAnswer = { status: number; body: unknown };

/**
 * Serves a bot as a bot developer's own server does, until the callback is done: its definition, and
 * `answer`'s answers to the commands it's asked to run.
 */
async function servingBot(
    run: (endpoint: string) => Promise<void>,
    definition: object = HELLO,
    answer: (asked: AskedOfBot) => BotAnswer = () => ({ status: 200, body: {} }),
): Promise<void> {
    const server = createServer((req, res) => {
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Access-Control-Allow-Headers", "x-oc-jwt, content-type");
        res.setHeader("Content-Type", "application/json");
        if (req.method !== "POST") {
            res.end(JSON.stringify(definition));
            return;
        }
        const [, claims] = String(req.headers["x-oc-jwt"]).split(".");
        const token = Buffer.from(claims, "base64url").toString();
        const { command } = JSON.parse(token);
        const messageId = /"message_id":"?(\d+)/.exec(token)![1];
        const { status, body } = answer({ name: command.name, args: command.args, messageId });
        res.statusCode = status;
        res.end(JSON.stringify(body));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
        await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    } finally {
        server.close();
    }
}

// #10984
test("a bot is registered, updated and removed by its owner, from the commands @desktop-only", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("own bots"));
    const name = `hello_${Date.now().toString(36)}`;
    await openGroup(a, groupId);
    const run = async (command: string) => (await offered(a, `/${command}`, command)).click();
    const field = (dialog: ReturnType<typeof a.page.getByRole>, label: string) =>
        dialog.getByRole("textbox", { name: label });

    await servingBot(async (endpoint) => {
        await run("register_bot");
        const register = a.page.getByRole("dialog", { name: "Register a bot" });
        const submit = register.getByRole("button", { name: "Register", exact: true });
        await field(register, "Bot name").fill(name);
        await field(register, "Principal").fill(Principal.fromUint8Array(randomBytes(29)).toText());
        await field(register, "Bot endpoint").fill(endpoint);
        await expect(submit).toBeDisabled();
        await register.getByRole("button", { name: "Load definition" }).click();
        await expect(register.getByText("/hello")).toBeVisible();
        await submit.click();
        await expect(register).toHaveCount(0);

        const dialog = a.page.getByRole("dialog");
        const bot = dialog.getByRole("button", { name: new RegExp(name) });
        await run("update_bot");
        await bot.click();
        const update = a.page.getByRole("dialog", { name: `Update ${name}` });
        // #11396 invariant 3
        await update.locator('input[type="file"]').setInputFiles({
            name: "broken.png",
            mimeType: "image/png",
            buffer: Buffer.from("not a picture"),
        });
        await expect(update.getByText("Avatar update failed")).toBeVisible();
        await update.getByRole("button", { name: "Load definition" }).click();
        await update.getByRole("button", { name: "Update", exact: true }).click();
        await expect(update).toHaveCount(0);

        await run("remove_bot");
        await bot.click();
        await a.page
            .getByRole("dialog", { name: `Remove ${name}?` })
            .getByRole("button", { name: "Remove bot" })
            .click();
        await expect(a.page.getByRole("dialog")).toHaveCount(0);
        await run("remove_bot");
        // the seed's first user owns another bot, EchoBot
        await expect(
            dialog
                .getByText(/not the owner of any registered bots/)
                .or(dialog.getByRole("button", { name: /EchoBot/ })),
        ).toBeVisible();
        await expect(bot).toHaveCount(0);
        await a.page.keyboard.press("Escape");
    });
});

test("a message posted to a group's webhook reaches its members under the webhook's name", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("webhooks"));
    const name = `hook_${Date.now().toString(36)}`; // webhook names are 3 to 15 characters
    const url = await registerWebhook(a, groupId, name);

    const text = unique("deployed");
    await postToWebhook(url, text);

    await openGroup(b, groupId);
    await expectMessage(b, text);
    await expect(b.page.getByText(name).first()).toBeVisible();
    // marked, so it can't pass for a person's (#11213, #11233)
    await expect(b.page.getByRole("img", { name: "Webhook", exact: true })).toBeVisible();
});

/** Where the open group's (or community's) bots are managed, or on desktop its webhooks. */
async function openBots(user: User, section: "Bots" | "Webhooks" = "Bots"): Promise<void> {
    if (user.tree === "desktop") {
        await openManage(user, section);
    } else {
        await openGroupDetails(user);
        await user.page.getByRole("button", { name: "Bots and webhooks" }).click();
    }
}

/** Posts to a webhook's URL and says whether it was taken: a refusal is a 200 too, saying why. */
const taken = async (url: string, text: string) => {
    const response = await fetch(url, { method: "POST", body: text });
    return response.ok && "Success" in (await response.json());
};

// Invariants: only the URL a webhook has now can post, so regenerating or deleting it stops the old
// one; renaming it doesn't
test("a webhook is registered, renamed, given a new URL and deleted, and only its URL of the moment posts", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const { page, tree, context } = a;
    const desktop = tree === "desktop";
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const groupId = await groupOfTwo(a, b, idB, unique("webhooks"));
    const stamp = Date.now().toString(36);
    const [name, renamed] = [`alerts_${stamp}`, `alarms_${stamp}`].map((n) => n.slice(0, 15));
    const nameBox = desktop
        ? page.getByPlaceholder("deploy_notifier")
        : page.getByRole("textbox", { name: "Name" });
    const copyUrl = async () => {
        const copied = () => page.evaluate(() => navigator.clipboard.readText());
        await page.evaluate(() => navigator.clipboard.writeText(""));
        await page.getByRole("button", { name: "Copy the URL" }).click();
        await expect.poll(copied).toMatch(/\/webhook\//);
        return copied();
    };

    await openGroup(a, groupId);
    await openBots(a, "Webhooks");
    await page
        .getByRole("button", { name: desktop ? "Register webhook" : "Add webhook" })
        .first()
        .click();
    if (desktop) {
        await page.getByRole("button", { name: "How webhooks work" }).click();
        await expect(page.getByRole("link", { name: "bots developer guide" })).toHaveAttribute(
            "href",
            "https://github.com/open-chat-labs/open-chat-bots",
        );
    }
    await nameBox.fill(name);
    if (desktop) await page.locator('input[type="file"]').last().setInputFiles(PHOTO);
    await page.getByRole("button", { name: "Register webhook" }).last().click();
    const url = await copyUrl();
    const first = unique("alert");
    expect(await taken(url, first)).toBe(true);

    await nameBox.fill(renamed);
    await page.getByRole("button", { name: "Update webhook" }).click();
    await expect(nameBox).toHaveCount(0);
    // the one in the list: its messages in the chat behind have its name on them too
    const row = page.getByRole("button", { name: new RegExp(`^${renamed}`) }).last();
    if (desktop) await expect(row.locator('[style*="url("]')).toBeVisible();
    await row.click();
    const second = unique("alert");
    expect(await taken(url, second)).toBe(true);

    if (desktop) await page.getByRole("button", { name: "Regenerate", exact: true }).click();
    else await page.getByRole("button", { name: "Regenerate URL" }).click();
    await page.getByRole("button", { name: "Regenerate URL" }).last().click();
    let replaced = url;
    await expect(async () => {
        replaced = await copyUrl();
        expect(replaced).not.toBe(url);
    }).toPass({ timeout: 30_000 });
    const [stale, third, late] = ["stale", "alert", "late"].map(unique);
    expect(await taken(url, stale)).toBe(false);
    expect(await taken(replaced, third)).toBe(true);

    // they're under its name now, with the picture picked when it was registered, which only
    // desktop has
    await openGroup(b, groupId);
    for (const text of [first, second, third]) await expectMessage(b, text);
    const from = b.page.getByRole("button", { name: renamed, exact: true }).first();
    await expect(from).toBeVisible();
    if (desktop) await expect(from.locator("img")).toHaveAttribute("src", /./);

    await page.getByRole("button", { name: "Delete webhook" }).click();
    await page.getByRole("button", { name: "Delete webhook" }).last().click();
    await expect(nameBox).toHaveCount(0);
    await expect(page.getByText(renamed)).toHaveCount(0);
    await expect.poll(() => taken(replaced, late)).toBe(false);

    await openGroup(b, groupId);
    await expectMessage(b, third);
    for (const text of [stale, late]) await expect(b.page.getByText(text)).toHaveCount(0);
});

/** Registers the bot served at `endpoint` as `owner`'s own, through their client; returns its id. */
async function registerOwnBot(owner: User, name: string, endpoint: string): Promise<string> {
    const id = Principal.fromUint8Array(randomBytes(29)).toText();
    const registered = await owner.page.evaluate(
        async ({ id, name, endpoint, avatarUrl }) => {
            const client = window.__ocTest!.client;
            const definition = await client.getBotDefinition(endpoint);
            if (definition.kind !== "bot_definition") return JSON.stringify(definition);
            const { userId } = await client.getCurrentUser();
            const bot = {
                kind: "external_bot",
                id,
                ownerId: userId!,
                name,
                avatarUrl,
                endpoint,
                definition,
                registrationStatus: { kind: "private" },
            };
            if (!(await client.registerBot(id, bot))) return "refused";
            // it's given an id of its own, and unpublished it's found only for somewhere to add it
            const here = { kind: "direct_chat" as const, userId: userId! };
            const found = await client.exploreBots(undefined, 0, 50, here, false);
            return { botId: found.matches?.find((b) => b.name === name)?.id };
        },
        {
            id,
            name,
            endpoint,
            avatarUrl: `data:image/png;base64,${PHOTO.buffer.toString("base64")}`,
        },
    );
    expect(registered, `registering ${name}`).toEqual({ botId: expect.any(String) });
    return (registered as { botId: string }).botId;
}

const param = (name: string, param_type: unknown) => ({ name, required: true, param_type });
const command = (name: string, params: unknown[] = [], more: object = {}) => ({
    name,
    description: `The ${name} one`,
    params,
    permissions: SENDS_TEXT,
    ...more,
});
const HELPER = {
    description: "Helps out",
    commands: [
        command("report", [
            param("title", {
                StringParam: { min_length: 1, max_length: 50, choices: [], multi_line: false },
            }),
            param("amount", { DecimalParam: { min_value: 0, max_value: 100, choices: [] } }),
            param("size", {
                StringParam: {
                    min_length: 1,
                    max_length: 10,
                    multi_line: false,
                    choices: [
                        { name: "Small", value: "s" },
                        { name: "Large", value: "l" },
                    ],
                },
            }),
            param("person", "UserParam"),
            param("due", { DateTimeParam: { future_only: true } }),
        ]),
        command("broken"),
        command("busy"),
        command(
            "say",
            [
                param("message", {
                    StringParam: {
                        min_length: 1,
                        max_length: 1000,
                        choices: [],
                        multi_line: true,
                    },
                }),
            ],
            { direct_messages: true },
        ),
    ],
    autonomous_config: { permissions: SENDS_TEXT },
};

// Invariants: a bot gets only the permissions left switched on, and loses the lot when it's removed;
// what's typed in its form, or its direct chat, is what it's sent
test("a developer's bot is looked over, installed, used, changed and removed in a group", async ({
    pair,
}) => {
    const { a, b, idB, nameA, nameB } = pair;
    const { page, tree } = a;
    const desktop = tree === "desktop";
    const groupId = await groupOfTwo(a, b, idB, unique("helper"));
    const name = `help_${Date.now().toString(36)}`;
    const asked: AskedOfBot[] = [];
    const reply = unique("only for you");
    const answered = unique("I heard you");
    const answer = (ask: AskedOfBot): BotAnswer => {
        asked.push(ask);
        if (ask.name === "broken") return { status: 500, body: "it broke" };
        if (ask.name === "busy") return { status: 429, body: "not now" };
        const ephemeral = ask.name === "report";
        return {
            status: 200,
            body: {
                message: {
                    id: ask.messageId,
                    content: { Text: { text: ephemeral ? reply : answered } },
                    finalised: true,
                    ephemeral,
                },
            },
        };
    };
    await openGroup(a, groupId);
    await expect(composer(a)).toBeVisible();

    await servingBot(
        async (endpoint) => {
            const bot = await registerOwnBot(a, name, endpoint);
            const send = page.getByRole("switch", { name: "Send text messages" });
            const blocked = page.getByText(/commands? will stop working/);
            /** Opens the bot from the group's list, to install it or change what it may do. */
            const open = async (installed: boolean) => {
                await openGroup(a, groupId);
                await openBots(a);
                if (desktop) {
                    await page
                        .getByRole("dialog")
                        .getByRole("button", { name: new RegExp(name) })
                        .click();
                } else if (installed) {
                    await page.getByRole("button", { name: `Options for ${name}` }).click();
                } else {
                    await page.getByRole("button", { name: "Add a bot" }).click();
                    await page.getByRole("button", { name: new RegExp(name) }).click();
                }
            };
            const permissions = async () => {
                if (desktop) {
                    await page.getByRole("button", { name: /^(Choose|Edit) permissions$/ }).click();
                }
            };

            // who made it, what it says it does, and its picture
            await expect(async () => {
                await open(false);
                await expect(page.getByText("Helps out").last()).toBeVisible({ timeout: 5_000 });
            }).toPass({ timeout: 60_000 });
            await expect(page.getByText(`created by @${nameA}`).last()).toBeVisible();
            await expect(page.getByText("/report", { exact: true }).last()).toBeVisible();
            await expect(page.getByText("The report one").last()).toBeVisible();
            // in the details themselves: the list they're opened from has it too. On a phone they're
            // the innermost part of the page that says who made it
            const by = page.getByText(`created by @${nameA}`);
            const details = desktop
                ? page.getByRole("dialog").filter({ has: by }).last()
                : page.locator("div").filter({ has: by }).last();
            await expect(
                details.locator(desktop ? '[style*="/avatar/"]' : 'img[src*="/avatar/"]'),
            ).toBeVisible();

            // for its commands and to act by itself, all on to start with
            await permissions();
            await expect(send).toHaveCount(2);
            for (const which of [send.first(), send.last()]) {
                await expect(which).toHaveAttribute("aria-checked", "true");
            }
            await expect(blocked).toHaveCount(0);
            if (desktop) {
                await expect(page.getByText(/^Grant only what this bot needs/)).toBeVisible();
            }
            await send.first().click();
            await expect(blocked).toBeVisible();
            await send.first().click();
            await expect(blocked).toHaveCount(0);
            await page
                .getByRole("button", {
                    name: desktop ? "Install into group" : "Install",
                    exact: true,
                })
                .click();
            await expect(send).toHaveCount(0);

            // its form asks for each kind of argument, and it's sent what was put in it
            await openGroup(a, groupId);
            await (await offered(a, "/repo", "report")).click();
            const form = page.getByRole("dialog", { name: "/report" });
            const run = form.getByRole("button", { name: "Send", exact: true });
            const title = unique("quarterly");
            await form.getByLabel("title").fill(title);
            await form.getByLabel("amount").fill("12.5");
            await form.getByText("Large", { exact: true }).click();
            await form.getByLabel("person").fill(nameB);
            await form.getByRole("button", { name: new RegExp(`@${nameB}$`) }).click();
            await expect(run).toBeDisabled();
            await form.getByLabel("due").fill("2099-01-02T03:04");
            await run.click();
            await expect(form).toHaveCount(0);
            await expect.poll(() => asked.length).toBe(1);
            const sent = JSON.stringify(asked[0].args);
            for (const value of [title, "12.5", '"l"', idB]) expect(sent).toContain(value);
            expect(sent).toMatch(/DateTime":"?40\d{11}/);

            // its private reply is over the composer, under the bot's name and the command's, and
            // isn't one of the chat's messages
            const banner = page.getByText(`${name} /report`, { exact: true });
            await expect(banner.locator("..")).toContainText(reply);
            const after = unique("after the reply");
            await sendText(a, after);
            await expectMessage(a, after);
            await expect(messageRow(a, reply)).toHaveCount(0);

            // a failure, and too many commands, are said
            await offered(a, "/broken", "broken");
            await page.getByRole("button", { name: "Send message" }).click();
            await expect(page.getByText(/failed to execute the bot command/)).toBeVisible();
            await offered(a, "/busy", "busy");
            await page.getByRole("button", { name: "Send message" }).click();
            await expect(page.getByText(/Too many requests to this bot/)).toBeVisible();

            // its command permission withdrawn, the change is kept
            await open(true);
            if (!desktop) await page.getByRole("menuitem", { name: "Permissions" }).click();
            await permissions();
            await expect(send.first()).toHaveAttribute("aria-checked", "true");
            await send.first().click();
            await page
                .getByRole("button", { name: desktop ? "Save permissions" : "Update bot" })
                .click();
            await expect(send).toHaveCount(0);
            await page.reload();
            await open(true);
            if (!desktop) await page.getByRole("menuitem", { name: "Permissions" }).click();
            await permissions();
            await expect(send.first()).toHaveAttribute("aria-checked", "false");
            await expect(send.last()).toHaveAttribute("aria-checked", "true");

            // removed, it's no longer in the group's list
            await open(true);
            if (desktop) {
                await page.getByRole("button", { name: /^Remove help_/ }).click();
                await page.getByRole("button", { name: "Remove bot" }).click();
            } else {
                // it's sent once Undo has gone, and starting the app again could drop it
                const uninstalled = a.context.waitForEvent("response", (r) =>
                    Boolean(r.request().postDataBuffer()?.includes("uninstall_bot")),
                );
                await page.getByRole("menuitem", { name: "Remove bot" }).click();
                await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
                await uninstalled;
            }
            if (desktop) {
                await openGroup(b, groupId);
                await openBots(b);
                await expect(b.page.getByText(/no bots/i)).toBeVisible();
            } else {
                // a member who can't change the group's bots isn't shown them here
                await page.reload();
                await openGroup(a, groupId);
                await openBots(a);
                await expect(page.getByRole("button", { name: "Add a bot" })).toBeVisible();
                await expect(page.getByRole("button", { name: `Options for ${name}` })).toHaveCount(
                    0,
                );
            }

            const removed = await page.evaluate((id) => window.__ocTest!.client.removeBot(id), bot);
            expect(removed).toBe(true);
        },
        HELPER,
        answer,
    );
});

test("what's typed in a bot's direct chat goes to the bot, and its reply shows", async ({
    pair,
}) => {
    const { a, idB } = pair;
    const { page, tree } = a;
    const name = `talk_${Date.now().toString(36)}`;
    const [said, answered] = [unique("hello bot"), unique("hello you")];
    const asked: AskedOfBot[] = [];
    // a chat open, their client is ready
    await openDirectChat(a, idB);
    await expect(composer(a)).toBeVisible();
    await servingBot(
        async (endpoint) => {
            const bot = await registerOwnBot(a, name, endpoint);
            const install = page.getByRole("button", {
                name: tree === "desktop" ? "Install bot" : "Install",
                exact: true,
            });
            // once the client has heard of the new bot
            await expect(async () => {
                await openDirectChat(a, bot);
                await expect(page.getByText("Helps out").last()).toBeVisible({ timeout: 5_000 });
            }).toPass({ timeout: 60_000 });
            if (tree === "desktop") {
                await page.getByRole("button", { name: "Choose permissions" }).click();
            }
            await install.click();
            await expect(page.getByRole("switch", { name: "Send text messages" })).toHaveCount(0);
            await sendText(a, said);
            await expectMessage(a, said);
            await expect(page.getByText(answered).last()).toBeVisible();
            expect(JSON.stringify(asked[0].args)).toContain(said);
            const removed = await page.evaluate((id) => window.__ocTest!.client.removeBot(id), bot);
            expect(removed).toBe(true);
        },
        HELPER,
        (ask) => {
            asked.push(ask);
            return {
                status: 200,
                body: {
                    message: {
                        id: ask.messageId,
                        content: { Text: { text: answered } },
                        finalised: true,
                    },
                },
            };
        },
    );
});

test("a bot added to a community answers in its channels", async ({ pair }) => {
    const { a } = pair;
    const { page, tree } = a;
    const desktop = tree === "desktop";
    const communityId = await createCommunity(a, unique("botted"));
    const channelId = await createChannel(a, communityId, unique("chatter"));
    await page.goto(`/community/${communityId}`);
    if (desktop) await expect(page).toHaveURL(/\/channel\/\d+/);
    await page
        .getByRole("button", { name: desktop ? "More options" : "Community options" })
        .first()
        .click();
    await page.getByRole("menuitem", { name: desktop ? "Edit community" : "Manage" }).click();
    if (desktop) {
        await page.getByRole("dialog").getByRole("button", { name: "Bots", exact: true }).click();
        await page
            .getByRole("button", { name: /EchoBot/ })
            .first()
            .click();
        await page.getByRole("button", { name: "Choose permissions" }).click();
    } else {
        await page.getByRole("button", { name: "Bots and webhooks" }).click();
        await page.getByRole("button", { name: "Add a bot" }).click();
        await page.getByRole("button", { name: /EchoBot/ }).click();
    }
    const send = page.getByRole("switch", { name: "Send text messages" });
    await expect(send).toHaveAttribute("aria-checked", "true");
    await page
        .getByRole("button", { name: desktop ? "Install bot" : "Install", exact: true })
        .click();
    await expect(send).toHaveCount(0);
    await expect(
        desktop
            ? page.getByText(/installed bots\s*·\s*1/i)
            : page.getByRole("button", { name: "Options for EchoBot" }),
    ).toBeVisible();

    await page.goto(`/community/${communityId}/channel/${channelId}`);
    const said = unique("echo here");
    await (await offered(a, "/ec", "echo")).click();
    const form = page.getByRole("dialog", { name: "/echo" });
    await form.getByRole("textbox").first().fill(said);
    await form.getByRole("button", { name: "Send", exact: true }).click();
    await expect(form).toHaveCount(0);
    await expectMessage(a, said);
});
