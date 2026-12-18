import { createPrivateGroup, groupOfTwo } from "../fixtures/groups";
import { expectMessage, messageAction, sendText } from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { openGroup } from "../fixtures/routes";
import type { User } from "../fixtures/users";

// Pins (#10550 phase 3): a message one person pins is in the other's pinned messages, until it's
// unpinned.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/**
 * What shows the open group has pins: desktop's header pin button, a phone's strip above the
 * conversation. Neither is there when nothing is pinned.
 */
function pinsIndicator(user: User) {
    return user.tree === "desktop"
        ? user.page.getByRole("main").getByRole("button", { name: "Pinned messages", exact: true })
        : user.page.getByRole("button", { name: "All pinned messages" });
}

/**
 * The open list of pinned messages: desktop's items have Go to message, a phone's screen is titled
 * by how many there are (its items' Unpin is only for someone allowed to pin).
 */
function pinnedList(user: User) {
    return user.tree === "desktop"
        ? user.page.getByRole("button", { name: "Go to message" })
        : user.page.getByText("1 pinned message");
}

test("a pinned message is in the other person's pinned messages, until it's unpinned", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const text = unique("pin me");
    const groupId = await groupOfTwo(a, b, idB, unique("pins"));
    await openGroup(a, groupId);
    await sendText(a, text);
    await expectMessage(b, text);

    await messageAction(a, text, "pin");

    await openGroup(b, groupId);
    await expectMessage(b, text);
    await pinsIndicator(b).click();
    await expect(pinnedList(b)).toBeVisible();
    await expect(b.page.getByText(text).first()).toBeVisible();

    await messageAction(a, text, "unpin");
    await openGroup(b, groupId);
    await expectMessage(b, text);
    await expect(pinsIndicator(b)).toHaveCount(0);
});

// Invariant: on a phone's Pinned messages screen a tap on a pinned message goes to it in the chat,
// a tap on a link in it too. The link is only followed from the message itself. (Desktop's list
// shows the text without links, and has Go to message.)
test(
    "a tap on a link in a pinned message goes to the message, and doesn't follow the link",
    { tag: "@mobile-only" },
    async ({ pair }) => {
        const { a } = pair;
        const label = unique("pinned link");
        const link = "https://example.com/pinned";
        const groupId = await createPrivateGroup(a, unique("pin links"), []);
        await openGroup(a, groupId);
        await sendText(a, `${label} ${link}`);
        await expectMessage(a, label);
        await messageAction(a, label, "pin");
        await pinsIndicator(a).click();
        await expect(pinnedList(a)).toBeVisible();

        let followed = 0;
        a.context.on("page", () => followed++);
        // the pin's bubble in the list (the chat's row and the strip show the link too), once the
        // screen has slid in. The tap is at the link's place, as a finger's would be: the link
        // itself takes no taps there
        const bubble = a.page.getByRole("button").filter({ hasText: label }).getByRole("group");
        await bubble.click({ trial: true });
        const box = await bubble.getByRole("link", { name: link }).boundingBox();
        await a.page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);

        await expect(pinnedList(a)).toBeHidden();
        await expectMessage(a, label);
        expect(followed).toBe(0);
    },
);
