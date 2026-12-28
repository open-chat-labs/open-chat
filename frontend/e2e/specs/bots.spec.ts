import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Principal } from "@icp-sdk/core/principal";
import { botId, forwardPriceChart, installBot, uninstallBot } from "../fixtures/bots";
import { groupOfTwo } from "../fixtures/groups";
import { composer, expectMessage, messageRow } from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { goToDirectChat, openDirectChat, openGroup } from "../fixtures/routes";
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
    // as the bot's reply to A's command
    await expect(b.page.getByText(/used \/echo/).last()).toBeVisible();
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

test("the built-in /poll command opens the poll builder", async ({ pair }) => {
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

/** Serves a bot's definition as a bot developer's own server does, until the callback is done. */
async function servingBot(run: (endpoint: string) => Promise<void>): Promise<void> {
    const permissions = { chat: 0, community: 0, message: 1 };
    const server = createServer((_, res) => {
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Content-Type", "application/json");
        res.end(
            JSON.stringify({
                description: "Says hello",
                commands: [{ name: "hello", description: "Say it", params: [], permissions }],
            }),
        );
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
        await field(register, "Principal").fill(
            Principal.fromUint8Array(randomBytes(29)).toText(),
        );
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

test("a webhook registered in Manage posts what's sent to its URL @desktop-only", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("webhooks"));
    await openGroup(a, groupId);
    const name = `alerts_${Date.now().toString(36)}`;

    await openManage(a, "Webhooks");
    await a.page.getByRole("button", { name: "Register webhook" }).first().click();
    await a.page.getByPlaceholder("deploy_notifier").fill(name);
    await a.page.getByRole("button", { name: "Register webhook" }).last().click();
    const url = (await a.page
        .getByRole("button", { name: /^http.*\/webhook\// })
        .textContent())!.trim();

    const text = unique("alert");
    await postToWebhook(url, text);
    await openGroup(b, groupId);
    await expectMessage(b, text);
});
