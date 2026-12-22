import { expectMessage, sendText } from "../fixtures/messages";
import { goToDirectChat, openDirectChat } from "../fixtures/routes";
import { expect, test, userIdOf } from "../fixtures/users";

test("a direct message reaches the person it was sent to", async ({ users }) => {
    const [a, b] = await Promise.all([users.signedIn("a"), users.signedIn("b")]);
    const [idA, idB] = await Promise.all([userIdOf(a), userIdOf(b)]);

    await openDirectChat(a, idB!);
    const text = `hello ${Date.now().toString(36)}`;
    await sendText(a, text);

    await openDirectChat(b, idA!);
    await expectMessage(b, text);
});

test(
    "the browser tab counts an unread message with the unread icon, and names the chat once it is read",
    { tag: "@desktop-only" },
    async ({ users }) => {
        // their own people, so nothing else becomes unread
        const [a, b] = await Promise.all([users.signedIn("a"), users.signedIn("b")]);
        const [idA, idB] = await Promise.all([userIdOf(a), userIdOf(b)]);
        // the head has index.html's icon link and the app's after it: a browser shows the last
        const icon = b.page.locator('link[rel="icon"]').last();
        // whatever the seed left unread (OpenChatBot's welcome) is read first
        await b.page.evaluate(() => window.__ocTest!.client.markAllReadForCurrentScope());
        await expect(b.page).toHaveTitle(/^OpenChat/);
        await expect(icon).toHaveAttribute("href", "/icon.png");

        await openDirectChat(a, idB!);
        const text = `tab ${Date.now().toString(36)}`;
        await sendText(a, text);
        await expect(b.page).toHaveTitle(/^\(1\) OpenChat/);
        await expect(icon).toHaveAttribute("href", "/icon-unread.png");

        // from inside the app: a reload could come before the read marks above reach the server
        await goToDirectChat(b, idA!);
        await expectMessage(b, text);
        await expect(b.page).toHaveTitle(`OpenChat - ${a.username}`);
        await expect(icon).toHaveAttribute("href", "/icon.png");
    },
);
