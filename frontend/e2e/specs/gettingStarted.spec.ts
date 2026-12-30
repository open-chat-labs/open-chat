import { sendText } from "../fixtures/messages";
import { openDirectChat } from "../fixtures/routes";
import { expect, freshUsername, MOBILE_START, signUp, test, userIdOf } from "../fixtures/users";

// The Getting started card at the top of a new account's Chats (#10835). The pool's users are
// more than 14 days old by the time a run uses them, so this one signs up.

// a 1×1 PNG
const PHOTO =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

test("a new account's Getting started card ticks its steps off, and once closed stays closed @mobile-only", async ({
    users,
}) => {
    const [me, friend] = await Promise.all([users.add("starter"), users.signedIn("friend")]);
    const username = freshUsername("e2estart");
    await signUp(me, username);
    const page = me.page;
    const card = page.getByRole("region", { name: "Getting started" });
    await expect(card.getByText(`Welcome, @${username}`)).toBeVisible({ timeout: 60_000 });
    await expect(card.getByText(/^0 of 4 done/)).toBeVisible();

    // CHIT through its step, which opens the claim
    await card.getByRole("button", { name: /Claim your first CHIT/ }).click();
    await page.getByRole("button", { name: /^Claim \d+ CHIT$/ }).click();
    await expect(page.getByText(/1 day streak|1-day streak|Streak\s*1/i).first()).toBeVisible();

    // a photo through the client: the photo step's picker is the OS's
    await page.evaluate(async (base64) => {
        const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([data], { type: "image/png" }));
        await window.__ocTest!.client.setUserAvatar(data, url);
    }, PHOTO);

    // a second way to sign in: another phone's passkey, linked with a code. The step itself offers a
    // recovery email, which can't be confirmed here: the local canister has no email sender
    const code = await page.evaluate(
        async () => (await window.__ocTest!.client.createAccountLinkingCode())?.value,
    );
    const phone = await users.add("phone");
    await phone.page.goto(MOBILE_START);
    await phone.page.getByRole("button", { name: "I already have an account" }).click();
    await phone.page.getByRole("button", { name: /^Link with existing account/ }).click();
    await phone.page.getByRole("textbox", { name: "Linking code" }).fill(code!);
    await phone.page.getByRole("button", { name: "Link this phone" }).click();
    const userId = await userIdOf(me);
    await expect.poll(() => userIdOf(phone), { timeout: 90_000 }).toBe(userId);

    // a first chat
    await openDirectChat(me, (await userIdOf(friend))!);
    await sendText(me, "hello from someone new");

    await page.goto("/");
    await expect(card.getByText("You're all set")).toBeVisible({ timeout: 60_000 });
    await card.getByRole("button", { name: "Close" }).click();
    await expect(card).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole("button", { name: /^OpenChatBot \S/ })).toBeVisible({
        timeout: 60_000,
    });
    await expect(card).toHaveCount(0);
});
