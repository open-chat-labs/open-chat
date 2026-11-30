import { groupOfTwo } from "../fixtures/groups";
import { expectMessage } from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { openGroup } from "../fixtures/routes";
import type { User } from "../fixtures/users";
import { postToWebhook, registerWebhook } from "../fixtures/webhooks";

// Bots and webhooks (#10550 phase 3). The seed installs the bot SDK's sample echo bot and publishes
// it (replica/bots.mjs), so every user is offered it. v3 mobile has no bots, webhooks or command
// picker yet (Manage's "Bots and webhooks" is a placeholder), so adding one is desktop's.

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
    // every permission starts off; /echo needs to send text
    const sendText = a.page.getByRole("switch", { name: /send text messages/i });
    await sendText.click();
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
