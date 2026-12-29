import type { BrowserContext, Locator } from "@playwright/test";
import { groupOfTwo } from "../fixtures/groups";
import {
    composer,
    expectMessage,
    giveFile,
    messageRow,
    PHOTO,
    sendCaptioned,
    sendText,
    submit,
} from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { followLink, goToDirectChat, openDirectChat, openGroup } from "../fixtures/routes";
import type { User } from "../fixtures/users";

// Writing a message (#10550): its formatting, draft, emoji, GIF, files, voice and link previews.
// The two people are the worker's pair. KLIPY and the link preview service are other sites, so the
// suite stands in for them.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

const CORS = { "access-control-allow-origin": "*" };

test("formatting shows while it's written, and an unsent draft is kept while in another chat", async ({
    pair,
}) => {
    const { a, b, idA, idB } = pair;
    const [bold, rest] = [unique("loud"), unique("and quiet")];
    const groupId = await groupOfTwo(a, b, idB, unique("elsewhere"));
    await openDirectChat(a, idB);
    // the rich-text editor, rather than the box it stands in for until it's loaded
    const editor = a.page.locator("[contenteditable=true]");
    await editor.click();
    await editor.pressSequentially(`**${bold}** ${rest}`);
    await expect(composer(a).getByRole("strong")).toHaveText(bold);

    await followLink(a, a.tree === "desktop" ? `/chats/group/${groupId}` : `/group/${groupId}`);
    await expect(a.page).toHaveURL(new RegExp(`/group/${groupId}`));
    await expect(composer(a)).toBeVisible();
    await expect(composer(a)).not.toContainText(rest);

    await goToDirectChat(a, idB);
    await expect(composer(a)).toContainText(rest);
    await expect(composer(a).getByRole("strong")).toHaveText(bold);
    await submit(a);

    await openDirectChat(b, idA);
    await expect(messageRow(b, rest).getByRole("strong")).toHaveText(bold);
});

const GIF_TITLE = "Dancing e2e cat";

const KLIPY = /^https:\/\/(api|static)\.klipy\.com\//;

/** Stands in for KLIPY, whose one GIF is GIF_TITLE, until the test unroutes `KLIPY`. */
async function standInForKlipy(context: BrowserContext): Promise<void> {
    const file = (name: string) => ({ url: `https://static.klipy.com/${name}`, dims: [16, 16] });
    const gif = {
        id: "e2e",
        title: GIF_TITLE,
        content_description: GIF_TITLE,
        media_formats: {
            tinygif: file("cat.gif"),
            mediumgif: file("cat.gif"),
            mp4: file("cat.mp4"),
        },
    };
    await context.route(KLIPY, (route) =>
        new URL(route.request().url()).hostname === "api.klipy.com"
            ? route.fulfill({ json: { results: [gif], next: "" }, headers: CORS })
            : route.fulfill({ contentType: "image/png", body: PHOTO.buffer, headers: CORS }),
    );
}

async function openEmojiAndGifs(user: User): Promise<Locator> {
    await user.page.getByRole("button", { name: "Emoji and GIFs" }).click();
    return user.tree === "desktop"
        ? user.page.getByRole("dialog", { name: /^(Emoji|GIFs)$/ }).first()
        : user.page.getByRole("group", { name: "Emoji and GIFs" });
}

test("an emoji and a GIF picked in the composer reach the other person, the GIF with KLIPY's credit and a caption where it takes one", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    for (const user of [a, b]) await standInForKlipy(user.context);
    const text = unique("so happy");
    const credit = (within: Locator) => within.getByRole("img", { name: "Powered by KLIPY" });
    const send = () => a.page.getByRole("button", { name: "Send message" }).click();
    const groupId = await groupOfTwo(a, b, idB, unique("gifs"));
    await openGroup(a, groupId);
    await composer(a).fill(text);

    const picker = await openEmojiAndGifs(a);
    const search = picker.getByPlaceholder("Search emoji");
    await search.fill("rocket");
    await a.page
        .getByRole("button", { name: /^rocket$/i })
        .first()
        .click();
    await expect(composer(a)).toContainText("\u{1F680}");
    // a phone's search is over the composer, which has nothing attached to send the GIF with
    if (a.tree === "mobile") {
        await search.blur();
        await send();
        await expectMessage(b, text);
    }

    // the picker is still open, on what was picked
    await picker.getByText("GIF", { exact: true }).first().click();
    await expect(credit(a.page.locator("body"))).toBeVisible();
    const gif = a.page.getByRole("button", { name: GIF_TITLE });
    await gif.click();
    if (a.tree === "desktop") {
        // the one on the GIF attached, the picker gone
        await expect(gif).toHaveCount(0);
        await expect(credit(a.page.locator("body"))).toBeVisible();
        await send();
    }

    await expect(messageRow(b, text)).toContainText("\u{1F680}");
    const received = a.tree === "desktop" ? messageRow(b, text) : b.page.locator("body");
    await expect(credit(received)).toBeVisible();
    for (const { context } of [a, b]) await context.unroute(KLIPY);
});

test("a photo pasted into the composer is sent as one", async ({ pair }) => {
    const { a, b, idA, idB } = pair;
    const caption = unique("pasted");
    await openDirectChat(a, idB);
    await composer(a).click();
    await giveFile(composer(a), "paste", PHOTO);
    await sendCaptioned(a, caption);

    await openDirectChat(b, idA);
    await expect(messageRow(b, caption).getByRole("button", { name: /^Open image/ })).toBeVisible();
});

test(
    "a photo dropped on the conversation is sent as one",
    { tag: "@desktop-only" },
    async ({ pair }) => {
        const { a, b, idA, idB } = pair;
        const [before, caption] = [unique("drop it here"), unique("dropped")];
        await openDirectChat(a, idB);
        await sendText(a, before);
        await giveFile(messageRow(a, before), "drop", PHOTO);
        await sendCaptioned(a, caption);

        await openDirectChat(b, idA);
        await expect(
            messageRow(b, caption).getByRole("button", { name: /^Open image/ }),
        ).toBeVisible();
    },
);

test("a voice message recorded in the composer reaches the other person, who can play it", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    // not for an origin: that would refuse it whatever later tests in this context ask for
    await a.context.grantPermissions(["microphone"]);
    const groupId = await groupOfTwo(a, b, idB, unique("voice"));
    await openGroup(a, groupId);
    await a.page.getByRole("button", { name: "Record voice message" }).click();
    const stop = a.page.getByRole("button", { name: "Stop recording" });
    await expect(stop).toBeVisible();
    // something to hear: the recorder's clock has moved on
    await expect(a.page.getByText("0:01", { exact: true })).toBeVisible();
    await stop.click();
    await expect(a.page.getByRole("button", { name: "Play recording" })).toBeVisible();
    await a.page.getByRole("button", { name: "Send voice message" }).click();

    const play = b.page.getByRole("button", { name: "Play voice message" });
    await expect(play).toBeVisible();
    await play.click();
    await expect(b.page.getByRole("button", { name: "Pause voice message" })).toBeVisible();
});

test("a link's preview reaches the other person, until its sender removes it", async ({ pair }) => {
    const { a, b, idA, idB } = pair;
    const [text, title] = [unique("read this"), unique("An e2e page")];
    const url = `https://example.com/${Date.now().toString(36)}`;
    const asked: (string | null)[] = [];
    await a.context.route("**/preview?url=*", (route) => {
        asked.push(new URL(route.request().url()).searchParams.get("url"));
        return route.fulfill({ json: { title, description: "About it" }, headers: CORS });
    });
    await openDirectChat(a, idB);
    await sendText(a, `${text} ${url}`);
    await openDirectChat(b, idA);
    await expect(messageRow(b, text)).toContainText(title);
    expect(asked).toEqual([url]);
    // only its sender can take it off
    await expect(messageRow(b, text).getByRole("button", { name: "Remove preview" })).toHaveCount(
        0,
    );

    await messageRow(a, text).hover();
    await messageRow(a, text).getByRole("button", { name: "Remove preview" }).click();
    await a.page
        .getByRole(a.tree === "desktop" ? "dialog" : "alertdialog", { name: "Remove preview?" })
        .getByRole("button", { name: "Remove", exact: true })
        .click();
    await expect(messageRow(b, text)).not.toContainText(title);
    await expectMessage(b, text);
    await a.context.unroute("**/preview?url=*");
});
