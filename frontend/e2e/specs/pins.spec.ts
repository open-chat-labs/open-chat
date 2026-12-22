import type { Locator } from "@playwright/test";
import {
    createPrivateGroup,
    groupOfTwo,
    openGroupDetails,
    setGroupRules,
} from "../fixtures/groups";
import { expectMessage, messageAction, messageRow, sendText } from "../fixtures/messages";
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

// #11206 invariant 7: a name opens its profile wherever a message or its text shows, not only in
// the conversation
test(
    "a sender or an @mention in pinned messages, a message's info or a group's rules opens their profile",
    { tag: "@mobile-only" },
    async ({ pair }) => {
        const { a, b, idB, nameB } = pair;
        const label = unique("mentions");
        const groupId = await groupOfTwo(a, b, idB, unique("names"));
        const sent = await b.page.evaluate(
            ({ groupId, text }) =>
                window.__ocTest!.client.sendContent(
                    { chatId: { kind: "group_chat", groupId } },
                    { kind: "text_content", text },
                ),
            { groupId, text: `${label} @UserId(${idB})` },
        );
        expect(sent.kind).toBe("posted");
        // after the message: b, asked to accept them, couldn't send it
        await setGroupRules(a, groupId, `Ask @UserId(${idB}) first`);

        const { page } = a;
        // the screen on top is the last one in the page: the conversation stays under it
        const mention = page.locator("profile-link", { hasText: `@${nameB}` }).last();
        const card = page
            .getByRole("dialog")
            .filter({ has: page.getByRole("button", { name: "Message", exact: true }) });
        const opensProfile = async (tapped: Locator) => {
            await tapped.click();
            await expect(card).toContainText(nameB);
            await page.keyboard.press("Escape");
            await expect(card).toHaveCount(0);
        };

        await openGroup(a, groupId);
        await expectMessage(a, label);
        await messageAction(a, label, "pin");
        await pinsIndicator(a).click();
        await expect(pinnedList(a)).toBeVisible();
        await opensProfile(page.getByRole("button", { name: nameB, exact: true }).last());
        await opensProfile(mention);
        // neither went to the message, as the rest of the bubble does
        await expect(pinnedList(a)).toBeVisible();

        await openGroup(a, groupId);
        await expectMessage(a, label);
        await messageRow(a, label).click({ button: "right" });
        await page.getByRole("menuitem", { name: "Info", exact: true }).click();
        await expect(page.getByText("Message info")).toBeVisible();
        await opensProfile(mention);

        await openGroup(a, groupId);
        await openGroupDetails(a);
        await expect(page.getByText("Ask", { exact: false }).last()).toBeVisible();
        await opensProfile(mention);
    },
);
