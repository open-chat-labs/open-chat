import type { Locator } from "@playwright/test";
import { createPrivateGroup, groupOfTwo } from "../fixtures/groups";
import {
    composer,
    expectConfirmed,
    expectMessage,
    giveFile,
    messageAction,
    messageRow,
    PHOTO,
    sendCaptioned,
    sendPhoto,
    sendTallText,
    sendText,
} from "../fixtures/messages";
import { attachTransfer, fundIcp, openSendCrypto, sendCrypto } from "../fixtures/money";
import { expect, test } from "../fixtures/pair";
import { poll, postPoll } from "../fixtures/polls";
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
        ? user.page.getByRole("main").getByRole("button", { name: /^Pinned messages/ })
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
    // marked on desktop's button until they're seen (#11500)
    const marked = b.page.getByRole("button", { name: "Pinned messages, new", exact: true });
    if (b.tree === "desktop") await expect(marked).toBeVisible();
    await pinsIndicator(b).click();
    await expect(pinnedList(b)).toBeVisible();
    await expect(b.page.getByText(text).first()).toBeVisible();
    await expect(marked).toHaveCount(0);

    await messageAction(a, text, "unpin");
    await openGroup(b, groupId);
    await expectMessage(b, text);
    await expect(pinsIndicator(b)).toHaveCount(0);
});

test("the pinned list shows a pin as the chat does, goes to its message, and unpins it", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const caption = unique("pinned photo");
    const last = unique("the end");
    const groupId = await groupOfTwo(a, b, idB, unique("pinned list"));
    await openGroup(a, groupId);
    await sendPhoto(a, caption);
    await expectMessage(b, caption);
    await messageAction(a, caption, "pin");
    await expect(pinsIndicator(b)).toBeVisible();
    // enough after it to scroll it out of view
    await sendTallText(a);
    await sendText(a, last);
    await expect(messageRow(a, last)).toBeInViewport();
    await expect(messageRow(a, caption)).not.toBeInViewport();

    const unpin = a.page.getByRole("button", {
        name: a.tree === "desktop" ? "Unpin" : "Unpin message",
        exact: true,
    });
    await pinsIndicator(a).click();
    await expect(unpin).toHaveCount(1);
    if (a.tree === "desktop") {
        // desktop's list says what the message is; a phone's shows it
        await pinnedList(a).click();
    } else {
        const pin = a.page.getByRole("button").filter({ hasText: caption }).getByRole("group");
        await expect(pin.getByRole("button", { name: /^Open image/ })).toBeVisible();
        await pin.getByText(caption).click();
    }
    await expect(messageRow(a, caption)).toBeInViewport();

    if (a.tree === "mobile") {
        // back on the chat, once the list has slid away
        await expect(unpin).toHaveCount(0);
        await pinsIndicator(a).click();
    }
    await unpin.click();
    await expect(unpin).toHaveCount(0);
    // a phone's unpin waits a few seconds for an Undo
    await expect(pinsIndicator(b)).toHaveCount(0, { timeout: 60_000 });
});

/** A second of video, which the browser records itself. */
async function recordVideo(user: User): Promise<Buffer> {
    const base64 = await user.page.evaluate(async () => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 64;
        const draw = setInterval(() => {
            const ctx = canvas.getContext("2d")!;
            ctx.fillStyle = `hsl(${performance.now() % 360} 80% 50%)`;
            ctx.fillRect(0, 0, 64, 64);
        }, 40);
        const recorder = new MediaRecorder(canvas.captureStream(25), { mimeType: "video/webm" });
        const parts: Blob[] = [];
        recorder.ondataavailable = (e) => parts.push(e.data);
        const stopped = new Promise((resolve) => (recorder.onstop = resolve));
        recorder.start();
        setTimeout(() => recorder.stop(), 1000);
        await stopped;
        clearInterval(draw);
        const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
        return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
    });
    return Buffer.from(base64, "base64");
}

test(
    "the pinned list draws a photo and its reply quote, a video, a file, a poll and a transfer as the chat does",
    { tag: "@mobile-only" },
    async ({ pair }) => {
        const { a, b, idB, nameB } = pair;
        await fundIcp(a, 1);
        const [said, photo, video, notes, question] = [
            unique("quote me"),
            unique("a photo"),
            unique("a video"),
            unique("some notes"),
            unique("which one"),
        ];
        const groupId = await groupOfTwo(a, b, idB, unique("all kinds"));
        await sendText(b, said);
        await openGroup(a, groupId);
        await expectConfirmed(a, said);

        await messageAction(a, said, "reply");
        await giveFile(composer(a), "paste", PHOTO);
        await sendCaptioned(a, photo);
        await expectConfirmed(a, photo);
        const webm = { name: "e2e.webm", mimeType: "video/webm", buffer: await recordVideo(a) };
        await giveFile(composer(a), "paste", webm);
        await sendCaptioned(a, video);
        await expectConfirmed(a, video);
        const txt = { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("notes") };
        await giveFile(composer(a), "paste", txt);
        await sendCaptioned(a, notes);
        await expectConfirmed(a, notes);
        await postPoll(a, groupId, question, ["This", "That"]);
        await expect(poll(a, question)).toBeVisible();
        await openSendCrypto(a);
        await sendCrypto(a)
            .getByRole("button", { name: "Choose a member", disabled: false })
            .click();
        await a.page
            .getByRole("dialog", { name: "Send to" })
            .getByRole("button", { name: new RegExp(`@${nameB}`) })
            .click();
        await attachTransfer(a, "0.2");
        await a.page.getByRole("button", { name: "Send message" }).click();
        await expectMessage(b, "0.2");

        const pinned = await a.page.evaluate(async (groupId) => {
            const client = window.__ocTest!.client;
            const results: boolean[] = [];
            for (const i of [1, 2, 3, 4, 5]) {
                results.push(await client.pinMessage({ kind: "group_chat", groupId }, i));
            }
            return results;
        }, groupId);
        expect(pinned).toEqual([true, true, true, true, true]);

        await pinsIndicator(a).click();
        const pin = (text: string | RegExp) =>
            a.page.getByRole("button").filter({ hasText: text }).getByRole("group");
        await expect(pin(photo).getByRole("button", { name: /^Open image/ })).toBeVisible();
        await expect(pin(photo)).toContainText(said);
        await expect(
            pin(video)
                .getByRole("button", { name: /^(Open|Play) video/ })
                .first(),
        ).toBeVisible();
        await expect(pin(notes)).toContainText("notes.txt");
        await expect(pin(question).getByRole("radio", { name: /This/ })).toBeVisible();
        await expect(pin(/0\.20?\s*ICP/)).toBeVisible();
    },
);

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
test("the pinned messages open at the newest one", async ({ users }) => {
    // their own person: a user may send only so many messages a minute, a Diamond member twice as many
    const a = await users.signedIn("a", { diamond: true });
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
    // one per pin: a phone's list is titled by how many there are instead
    const items =
        a.tree === "desktop"
            ? pinnedList(a)
            : a.page.getByRole("button", { name: "Unpin message", exact: true });
    await expect(items).toHaveCount(count);
    await expect(items.last()).toBeInViewport();
    await expect(items.first()).not.toBeInViewport();
});
