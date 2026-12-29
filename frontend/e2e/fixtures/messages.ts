import { expect, type Locator } from "@playwright/test";
import type { Tree, User } from "./users";

/** A message's menu items, by what they do, as each tree labels them. */
const MENU_ITEMS = {
    reply: { desktop: "Quote reply", mobile: "Reply" },
    edit: { desktop: "Edit", mobile: "Edit" },
    delete: { desktop: "Delete", mobile: "Delete" },
    forward: { desktop: "Forward", mobile: "Forward" },
    thread: { desktop: "Reply in thread", mobile: "Reply in thread" },
    followThread: { desktop: "Follow this thread", mobile: "Follow this thread" },
    unfollowThread: { desktop: "Unfollow this thread", mobile: "Unfollow this thread" },
    pin: { desktop: "Pin", mobile: "Pin" },
    unpin: { desktop: "Unpin", mobile: "Unpin" },
    tip: { desktop: "Tip", mobile: "Tip" },
    report: { desktop: "Report", mobile: "Report" },
    replyPrivately: { desktop: "Reply privately", mobile: "Reply privately" },
    copy: { desktop: "Copy", mobile: "Copy" },
    copyLink: { desktop: "Copy message url", mobile: "Copy link" },
    share: { desktop: "Share", mobile: "Share" },
    translate: { desktop: "Translate", mobile: "Translate" },
    untranslate: { desktop: "Untranslate", mobile: "Untranslate" },
    // a phone only: desktop shows it on the message
    info: { desktop: "Info", mobile: "Info" },
} satisfies Record<string, Record<Tree, string>>;

export type MessageMenuItem = keyof typeof MENU_ITEMS;

/**
 * The open chat's message containing `text` (a spec's texts are unique). Not an exact match: a
 * caption shares its paragraph with the message's time.
 */
export function messageRow(user: User, text: string): Locator {
    return user.page.getByRole("group").filter({ hasText: text }).last();
}

/** The message menu of the open chat's message `text` (right-click, which both trees take). */
function messageMenu(user: User): Locator {
    return user.page.getByRole("menu", {
        name: user.tree === "desktop" ? "Message actions" : "Message options",
    });
}

/**
 * Opens the message's menu and waits for `ready` in it. A message that has only just arrived can
 * come straight from the sender's device, before the backend has confirmed it, and its menu only
 * offers some things once it has (messageMenu's `live`), so the menu is opened again until then.
 */
async function openMessageMenu(user: User, text: string, ready: Locator): Promise<void> {
    await expect(async () => {
        if (await messageMenu(user).isVisible()) await user.page.keyboard.press("Escape");
        await messageRow(user, text).click({ button: "right" });
        await expect(ready).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
}

function menuItem(user: User, item: MessageMenuItem): Locator {
    return messageMenu(user).getByRole("menuitem", {
        name: MENU_ITEMS[item][user.tree],
        exact: true,
    });
}

/**
 * Opens the menu of the open chat's message `text`, once it offers what a message the backend has
 * does, for a spec to see what else is in it.
 */
export async function openMessage(user: User, text: string): Promise<Locator> {
    await openMessageMenu(user, text, menuItem(user, "reply"));
    return messageMenu(user);
}

/** Picks `item` from the menu of the open chat's message `text`. */
export async function messageAction(
    user: User,
    text: string,
    item: MessageMenuItem,
): Promise<void> {
    await openMessageMenu(user, text, menuItem(user, item));
    await menuItem(user, item).click();
    if (item === "thread") {
        // on a phone the thread slides in over the chat, whose composer is found until it has
        await expect(user.page.getByRole("textbox", { name: /^Reply to/ })).toBeVisible();
    }
}

/** Picks `item` from the menu of a message that isn't offered a reply: deleted, hidden or never sent. */
export async function pickFrom(user: User, row: Locator, item: string): Promise<void> {
    const entry = user.page.getByRole("menuitem", { name: item, exact: true });
    await expect(async () => {
        if (!(await entry.isVisible())) await row.click({ button: "right" });
        await expect(entry).toBeVisible({ timeout: 2_000 });
    }).toPass();
    await entry.click();
}

/**
 * Waits for the backend to have confirmed the message `text`, which it shows by offering a reply.
 * The message showing, for its sender or anyone else, doesn't say so: it can come straight from the
 * sender's device while its send is still on its way, or about to be refused.
 */
export async function expectConfirmed(user: User, text: string): Promise<void> {
    await openMessageMenu(user, text, menuItem(user, "reply"));
    await user.page.keyboard.press("Escape");
    await expect(messageMenu(user)).toHaveCount(0);
}

/** The quick reactions of the message menu that's open. */
export function quickReaction(user: User): Locator {
    return user.page.getByRole(user.tree === "desktop" ? "menuitemcheckbox" : "button", {
        name: /^(React|Remove) \S+$/,
    });
}

/**
 * Adds (or, `remove`, takes back) one of the menu's quick reactions to the open chat's message
 * `text`.
 */
export async function react(
    user: User,
    text: string,
    emoji: string,
    remove = false,
): Promise<void> {
    // desktop's reactions are in the menu; mobile's in a bar above it
    // emoji data differs on whether an emoji ends in U+FE0F, so `emoji` is given without it and
    // matched either way
    const reaction = user.page.getByRole(user.tree === "desktop" ? "menuitemcheckbox" : "button", {
        name: new RegExp(`^${remove ? "Remove" : "React"} ${emoji}\uFE0F?$`, "u"),
    });
    await openMessageMenu(user, text, reaction);
    await reaction.click();
}

/**
 * Edits the user's own message `text` to `edited`, from its menu, as soon as the menu offers Edit
 * (only once the backend has confirmed the message, #10568).
 */
export async function editMessage(user: User, text: string, edited: string): Promise<void> {
    await messageAction(user, text, "edit");
    // the composer takes the message's text: wait for it, or it lands over what's typed next
    await expect.poll(() => composerText(user)).toBe(text);
    await composer(user).fill(edited);
    await submit(user, true);
}

/** Quote-replies to the open chat's message `text` with `reply`, from its menu. */
export async function replyTo(user: User, text: string, reply: string): Promise<void> {
    await messageAction(user, text, "reply");
    await expect(user.page.getByRole("status", { name: /^Replying to/ })).toBeVisible();
    await composer(user).fill(reply);
    await submit(user);
}

/** What `copy` puts on the open page's clipboard. */
export async function copied({ context, page }: User, copy: () => Promise<void>): Promise<string> {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.evaluate(() => navigator.clipboard.writeText("nothing copied"));
    await copy();
    const text = () => page.evaluate(() => navigator.clipboard.readText());
    await expect.poll(text).not.toBe("nothing copied");
    return text();
}

/** Sends the invite link desktop's open Share link page shows to the chat named `chatName`. */
export async function shareLinkToChat({ page }: User, chatName: string): Promise<void> {
    await page.getByRole("button", { name: "Share to chat" }).click();
    const dialog = page.getByRole("dialog", { name: "Share invite link" });
    await dialog.getByRole("searchbox", { name: "Search chats" }).fill(chatName);
    await dialog.getByRole("option", { name: chatName }).click();
    await dialog.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByText(`Invite link sent to ${chatName}`)).toBeVisible();
}

/** Forwards the message whose Forward was just picked to the chat named `chatName`. */
export async function forwardTo(user: User, chatName: string): Promise<void> {
    const dialog = user.page.getByRole("dialog", { name: "Forward" });
    await dialog.getByRole("searchbox", { name: "Search chats" }).fill(chatName);
    await dialog.getByRole("option", { name: chatName }).click();
    // both trees forward to several chats at once: desktop ticks them, then Next, then Forward
    // after the optional note (#10798)
    if (user.tree === "desktop") {
        await dialog.getByRole("button", { name: "Next · 1", exact: true }).click();
        await dialog.getByRole("button", { name: "Forward", exact: true }).click();
    } else {
        await dialog.getByRole("button", { name: "Forward to 1 chat", exact: true }).click();
    }
}

// a 16×16 PNG
const PHOTO_PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGM4YRRAEmIY1TCqYfhqAADop0oQdRM5SAAAAABJRU5ErkJggg==",
    "base64",
);

/** A photo for a file picker. */
export const PHOTO = { name: "photo.png", mimeType: "image/png", buffer: PHOTO_PNG };

/** A photo like no other, for what the backend tells apart by content, such as reported media. */
export async function uniquePhoto({ page }: User): Promise<typeof PHOTO> {
    const url = await page.evaluate(() => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 64;
        const context = canvas.getContext("2d")!;
        for (let i = 0; i < 64; i++) {
            context.fillStyle = `hsl(${Math.random() * 360} 80% 50%)`;
            context.fillRect((i % 8) * 8, Math.floor(i / 8) * 8, 8, 8);
        }
        return canvas.toDataURL("image/png");
    });
    return { ...PHOTO, buffer: Buffer.from(url.split(",")[1], "base64") };
}

/** Picks a picture with a phone's `button`, as it's cropped in the sheet that opens. */
export async function pickCropped(user: User, button: string): Promise<void> {
    const { page } = user;
    const picture = await uniquePhoto(user);
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: button }).click();
    await (await chooser).setFiles(picture);
    const done = page.getByRole("dialog").getByRole("button", { name: "Done", exact: true });
    await done.click();
    await expect(done).toHaveCount(0);
}

/** Sends a photo with `caption` in the open chat, picked through the composer's attach menu. */
export async function sendPhoto(user: User, caption: string, photo = PHOTO): Promise<void> {
    const page = user.page;
    await page.getByRole("button", { name: "Add to message" }).click();
    const chooser = page.waitForEvent("filechooser");
    if (user.tree === "desktop") {
        await page.getByRole("menuitem", { name: "Photo or video" }).click();
    } else {
        await page.getByRole("button", { name: "Photos & videos" }).click();
    }
    await (await chooser).setFiles(photo);
    await sendCaptioned(user, caption);
}

/** Pastes, or drops, `file` on `target`, as from another app. */
export async function giveFile(
    target: Locator,
    how: "paste" | "drop",
    file: { name: string; mimeType: string; buffer: Buffer },
): Promise<void> {
    await target.evaluate(
        (el, { how, name, type, base64 }) => {
            const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
            const data = new DataTransfer();
            data.items.add(new File([bytes], name, { type }));
            const init = { bubbles: true, cancelable: true };
            if (how === "paste") {
                el.dispatchEvent(new ClipboardEvent("paste", { ...init, clipboardData: data }));
            } else {
                el.dispatchEvent(new DragEvent("dragover", { ...init, dataTransfer: data }));
                el.dispatchEvent(new DragEvent("drop", { ...init, dataTransfer: data }));
            }
        },
        { how, name: file.name, type: file.mimeType, base64: file.buffer.toString("base64") },
    );
}

/** Sends what's attached in the open chat's composer with `caption`. */
export async function sendCaptioned(user: User, caption: string): Promise<void> {
    const box = user.page.getByRole("textbox", { name: /caption/i });
    await box.fill(caption);
    if (user.tree === "desktop") await box.press("Enter");
    else await user.page.getByRole("button", { name: "Send message" }).click();
}

/** Confirms deleting a message. */
export async function confirmDelete(user: User): Promise<void> {
    const dialog = user.page.getByRole(user.tree === "desktop" ? "dialog" : "alertdialog", {
        name: "Do you really want to delete this message?",
    });
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
}

/** Sends a text message in the open chat, as a person on that tree would. */
export async function sendText(user: User, text: string): Promise<void> {
    await composer(user).fill(text);
    await submit(user);
}

/**
 * Sends a message taller than the screen, to put what's before it out of view, and waits for the
 * backend to have it: messages sent one straight after another can swap places.
 */
export async function sendTallText(user: User): Promise<void> {
    const first = `tall ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    await sendText(user, [first, ...Array<string>(60).fill("and on")].join("\n"));
    await expectConfirmed(user, first);
}

/**
 * Waits for the message `text` to show in the open chat's conversation (not just in the chat
 * list's preview of it).
 */
export async function expectMessage(user: User, text: string): Promise<void> {
    await expect(messageRow(user, text)).toBeVisible();
}

/**
 * The composer's text box: the rich-text editor (#10576), or the plain text box it stands in for
 * until its code has loaded. Both are named by the placeholder, which in a bot's chat is about its
 * commands.
 */
export function composer(user: User): Locator {
    return user.page.getByRole("textbox", { name: /message|select a command/i });
}

/** The text in the composer's text box, whichever it is. */
export async function composerText(user: User): Promise<string> {
    return composer(user).evaluate((el) =>
        el instanceof HTMLTextAreaElement ? el.value : (el.textContent ?? ""),
    );
}

/** Sends what's in the composer: Enter on desktop, the send (or save) button on a phone. */
export async function submit(user: User, editing = false): Promise<void> {
    if (user.tree === "desktop") {
        await composer(user).press("Enter");
    } else {
        await user.page
            .getByRole("button", { name: editing ? "Save edit" : "Send message" })
            .click();
    }
}
