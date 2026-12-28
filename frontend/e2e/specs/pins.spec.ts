import type { Locator } from "@playwright/test";
import { createPrivateGroup, groupOfTwo } from "../fixtures/groups";
import { expectConfirmed, expectMessage, messageAction, sendText } from "../fixtures/messages";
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

/**
 * Taps where `link` is inside `within`, as a finger would. The link takes no taps there, so the tap
 * is `within`'s. Waits for `within` to stop moving (a screen sliding in) and for nothing to be over
 * the spot (a toast).
 */
async function tapLinkIn(within: Locator, link: string): Promise<void> {
    await within.click({ trial: true });
    const outer = await within.boundingBox();
    const inner = await within.getByRole("link", { name: link }).boundingBox();
    // just inside the link's start: the strip's one line can cut its end off
    await within.click({
        position: { x: inner!.x - outer!.x + 8, y: inner!.y - outer!.y + inner!.height / 2 },
    });
}

// Invariant: on a phone, a tap on a link in a pinned message goes to the message in the chat, from
// the strip under the header and from the Pinned messages screen. The link is only followed from
// the message itself. (Desktop's list has Go to message, and its links are off too.)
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

        let followed = 0;
        a.context.on("page", () => followed++);

        // the strip: its tap goes to the pin, which is already in view here
        await tapLinkIn(a.page.getByRole("button", { name: /^Pinned message/ }), link);

        // the list: the pin's bubble (the chat's row and the strip show the link too)
        await pinsIndicator(a).click();
        await expect(pinnedList(a)).toBeVisible();
        await tapLinkIn(
            a.page.getByRole("button").filter({ hasText: label }).getByRole("group"),
            link,
        );

        await expect(pinnedList(a)).toBeHidden();
        await expectMessage(a, label);
        expect(followed).toBe(0);
    },
);

// #11240 invariant 1: with more pins than fit, the list opens at the last of them, not the first
test("the pinned messages open at the newest one", { tag: "@desktop-only" }, async ({ pair }) => {
    const { a } = pair;
    const label = unique("many pins");
    const count = 14;
    const groupId = await createPrivateGroup(a, label, []);
    await openGroup(a, groupId);
    for (let i = 0; i < count; i++) {
        await sendText(a, `${label} pin ${i}.`);
        await expectConfirmed(a, `${label} pin ${i}.`);
    }
    const pinned = await a.page.evaluate(
        async ({ groupId, count }) => {
            const client = window.__ocTest!.client;
            const results: boolean[] = [];
            for (let i = 0; i < count; i++) {
                results.push(await client.pinMessage({ kind: "group_chat", groupId }, i));
            }
            return results;
        },
        { groupId, count },
    );
    expect(pinned).not.toContain(false);

    await pinsIndicator(a).click();
    const items = pinnedList(a);
    await expect(items).toHaveCount(count);
    await expect(items.last()).toBeInViewport();
    await expect(items.first()).not.toBeInViewport();
});
