import type { BrowserContext } from "@playwright/test";
import { groupOfTwo } from "../fixtures/groups";
import { expect, test } from "../fixtures/pair";
import { openGroup } from "../fixtures/routes";

// Meme Fighter (#10550 phase 3, N9 #10376): a meme made in the maker is sent to the chat at once,
// from the web's dialog and from v3 mobile's pushed screen. The maker is another site
// (maker.memefighter.app), so the suite stands in for it: a page at its origin that speaks its
// messages (READY → INIT → INIT_RESPONSE, then MEME_CREATED with the meme's url).

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

const MAKER = "https://maker.memefighter.app";

// a 1×1 PNG
const PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64",
);

const FAKE_MAKER = `<!doctype html><html><body>
<button id="make">Make a meme</button>
<script>
    window.addEventListener("message", (e) => {
        if (e.data && e.data.messageType === "INIT") {
            parent.postMessage({ messageType: "INIT_RESPONSE", payload: { status: "ok" } }, "*");
        }
    });
    document.getElementById("make").onclick = () =>
        parent.postMessage({ messageType: "MEME_CREATED", payload: "${MAKER}/meme.png" }, "*");
    parent.postMessage({ messageType: "READY" }, "*");
</script></body></html>`;

async function standInForMaker(context: BrowserContext, meme: string) {
    await context.route(`${MAKER}/**`, (route) =>
        route.request().url().endsWith(".png")
            ? route.fulfill({ contentType: "image/png", body: PNG })
            : route.fulfill({
                  contentType: "text/html",
                  body: FAKE_MAKER.replace("meme.png", meme),
              }),
    );
}

test("a meme made in Meme Fighter is sent to the group at once", async ({ pair }) => {
    const { a, b, idB } = pair;
    const meme = `meme-${unique("m").replace(/\s/g, "")}.png`;
    await standInForMaker(a.page.context(), meme);
    await standInForMaker(b.page.context(), meme);
    const groupId = await groupOfTwo(a, b, idB, unique("memes"));
    await openGroup(a, groupId);

    await a.page.getByRole("button", { name: "Add to message" }).click();
    if (a.tree === "mobile") {
        await a.page
            .getByRole("group", { name: "Attach" })
            .getByRole("button", { name: "Meme fighter" })
            .click();
    } else {
        await a.page.getByRole("menuitem", { name: "Meme Fighter" }).click();
    }
    // the app's tooltip moves a title to an aria-label once the pointer is over the element
    await a.page
        .frameLocator('iframe[title*="Meme Fighter"], iframe[aria-label*="Meme Fighter"]')
        .getByRole("button", { name: "Make a meme" })
        .click();
    await a.page
        .getByRole("button", { name: a.tree === "mobile" ? "Send meme" : "Send", exact: true })
        .click();

    // v3 mobile: back in the chat, the attach panel has gone too
    if (a.tree === "mobile") {
        await expect(a.page.getByRole("region", { name: "Meme fighter" })).toBeHidden();
        await expect(a.page.getByRole("group", { name: "Attach" })).toBeHidden();
    }

    await openGroup(b, groupId);
    // the meme's tile draws it (as an image or its background)
    await expect(b.page.locator(`img[src$="/${meme}"], [style*="/${meme}"]`).first()).toBeVisible();
});
