import type { Request } from "@playwright/test";
import { createPrivateGroup, createPublicGroup, groupOfTwo } from "../fixtures/groups";
import { composer, expectMessage, messageAction, sendText, submit } from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { poll, postPoll } from "../fixtures/polls";
import { openGroup } from "../fixtures/routes";
import type { User } from "../fixtures/users";

// What the app does around its screens (#10550): the terms, web push, links that act, and what it
// says when something it did for the user didn't go through.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** Whether `request` calls the canister method `method`: its name is in the body as it is. */
const calls = (request: Request, method: string): boolean =>
    request.postDataBuffer()?.includes(method) ?? false;

/** Refuses `user`'s calls to the canister method `method`, as a replica in trouble does. */
async function refuse(user: User, method: string): Promise<void> {
    await user.context.route("**/api/**", async (route) => {
        if (calls(route.request(), method)) await route.fulfill({ status: 400, body: "refused" });
        else await route.fallback();
    });
}

/** Lets the calls `refuse` refused through again. */
const refuseNothing = (user: User) => user.context.unroute("**/api/**");

// #11196
test("someone on older terms accepts the new ones to go on, and is asked once", async ({
    users,
}) => {
    const user = await users.signedIn("terms");
    const { page, context } = user;
    // the replica's terms are at their first version, so one load of this browser hears that its
    // user has accepted none
    await context.addInitScript(() => {
        if (sessionStorage.getItem("e2e_terms_accepted") !== null) return;
        type Handler = ((ev: MessageEvent) => unknown) | null;
        window.Worker = class extends Worker {
            #handler: Handler = null;
            override get onmessage() {
                return this.#handler;
            }
            override set onmessage(handler: Handler) {
                this.#handler = handler;
                super.onmessage = (ev: MessageEvent) => {
                    const data = ev.data;
                    if (
                        data?.requestKind === "getCurrentUser" &&
                        data.response?.kind === "created_user"
                    ) {
                        data.response.acceptedTermsVersion = 0;
                    }
                    handler?.(ev);
                };
            }
        };
    });
    await page.goto("/");
    const prompt = page.getByRole("dialog", { name: "Our terms have changed" });
    await expect(prompt).toBeVisible({ timeout: 60_000 });
    for (const [name, href] of [
        ["Read the updated terms", "/terms"],
        ["Read the privacy notice", "/privacy"],
    ]) {
        const link = prompt.getByRole("link", { name });
        await expect(link).toHaveAttribute("href", href);
        await expect(link).toHaveAttribute("target", "_blank");
    }
    // there's no way past it
    await page.keyboard.press("Escape");
    await expect(prompt).toBeVisible();

    // nor on an acceptance that isn't recorded
    const agree = prompt.getByRole("button", { name: "I agree" });
    await refuse(user, "accept_terms");
    await agree.click();
    await expect(prompt).toContainText("Something went wrong recording your acceptance");
    await refuseNothing(user);

    const recorded = page.waitForResponse((r) => calls(r.request(), "accept_terms") && r.ok());
    await agree.click();
    await recorded;
    await expect(prompt).toHaveCount(0);

    await page.evaluate(() => sessionStorage.setItem("e2e_terms_accepted", "true"));
    await page.reload();
    await expect(page.getByRole("button", { name: /^OpenChatBot \S/ })).toBeVisible({
        timeout: 60_000,
    });
    await expect(prompt).toHaveCount(0);
});

// #11203
test("a browser that allows notifications is subscribed to push, and a notification clicked opens its chat", async ({
    users,
    pair,
}) => {
    const user = await users.signedIn("pushed");
    const { page, context, tree } = user;
    const { a } = pair;
    const name = unique("notified");
    const groupId = await createPublicGroup(a, name);
    const endpoint = `https://push.example/${unique("device").replace(" ", "/")}`;
    await context.grantPermissions(["notifications"]);
    // the browser's push service is on the internet, so it's stood in for
    await context.addInitScript((endpoint) => {
        Object.defineProperty(Notification, "permission", { get: () => "granted" });
        const keys = { p256dh: "e2e-p256dh", auth: "e2e-auth" };
        const subscription = { endpoint, toJSON: () => ({ endpoint, keys }) };
        PushManager.prototype.getSubscription = async () => null;
        PushManager.prototype.subscribe = async () => subscription as unknown as PushSubscription;
    }, endpoint);
    const subscribed = context.waitForEvent("request", {
        predicate: (r) => calls(r, "push_subscription") && calls(r, endpoint),
        timeout: 60_000,
    });
    await page.goto("/");
    await subscribed;

    // a sheet open over the chats, on a phone, goes with the arrival from outside
    await expect(page.getByRole("button", { name: /^OpenChatBot \S/ })).toBeVisible();
    if (tree === "mobile") {
        await page.getByRole("button", { name: "Chats options" }).click();
        await expect(page.getByRole("menu")).toBeVisible();
    }
    // what the service worker tells the open tab
    await page.evaluate((path) => {
        navigator.serviceWorker.dispatchEvent(
            new MessageEvent("message", { data: { type: "NOTIFICATION_CLICKED", path } }),
        );
    }, `/group/${groupId}`);
    await expect(page).toHaveURL(new RegExp(groupId));
    await expect(page.getByRole("button", { name: /^Join/ }).first()).toBeVisible();
    if (tree === "mobile") {
        await expect(page.getByRole("menu")).toHaveCount(0);
        // and one press of back leaves the chat
        await page.goBack();
        await expect(page).toHaveURL(/\/chats$/);
        await expect(page.getByRole("button", { name: /^OpenChatBot \S/ })).toBeVisible();
    }
});

test(
    "a link with ?autojoin joins the group it opens",
    { tag: "@desktop-only" },
    async ({ pair }) => {
        const { a, b } = pair;
        const groupId = await createPublicGroup(a, unique("autojoin"));
        await b.page.goto(`/chats/group/${groupId}?autojoin`);
        await expect(composer(b)).toBeVisible({ timeout: 60_000 });
        await expect(b.page.getByRole("button", { name: /^Join/ })).toHaveCount(0);
        await sendText(b, unique("joined by the link"));
    },
);

test("a poll that can't be sent says so", async ({ users }) => {
    // their own person: their calls are refused
    const user = await users.signedIn("unsent");
    const groupId = await createPrivateGroup(user, unique("unsent"), []);
    await openGroup(user, groupId);
    await expect(composer(user)).toBeVisible();
    await refuse(user, "send_message");
    const question = unique("does this arrive?");
    await postPoll(user, groupId, question, ["yes", "no"]).catch(() => undefined);
    await expect(
        user.page.getByText("An unexpected error occurred sending your message"),
    ).toBeVisible({ timeout: 60_000 });
    await expect(poll(user, question)).toHaveCount(0);
});

test(
    "an archived chat opened to write in that won't come out of the archive says so",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const user = await users.signedIn("archivist");
        const { page } = user;
        const groupId = await createPrivateGroup(user, unique("archived"), []);
        await openGroup(user, groupId);
        await sendText(user, unique("before"));
        expect(
            await page.evaluate(
                (groupId) =>
                    window.__ocTest!.client.archiveChat({ kind: "group_chat", groupId }, false),
                groupId,
            ),
        ).toBe(true);

        // opening it to write in it is what takes it out
        await refuse(user, "archive_unarchive_chats");
        await openGroup(user, groupId);
        await expect(page.getByText("Failed to un-archive chat")).toBeVisible({ timeout: 60_000 });
        await expect(composer(user)).toBeVisible();
    },
);

test(
    "a mention in a pinned message opens that person's profile",
    { tag: "@desktop-only" },
    async ({ pair }) => {
        const { a, b, idB, nameB } = pair;
        const groupId = await groupOfTwo(a, b, idB, unique("mentioned"));
        const tail = unique("in a pin");
        await openGroup(a, groupId);
        await composer(a).click();
        await a.page.keyboard.type(`@${nameB}`);
        await a.page
            .getByRole("listbox", { name: "People to mention" })
            .getByRole("option", { name: new RegExp(nameB) })
            .click();
        await a.page.keyboard.type(` ${tail}`);
        await submit(a);
        await expectMessage(a, tail);
        await messageAction(a, tail, "pin");

        await a.page
            .getByRole("main")
            .getByRole("button", { name: "Pinned messages", exact: true })
            .click();
        await expect(a.page.getByRole("button", { name: "Go to message" })).toBeVisible();
        // the pinned list's, over the conversation's
        await a.page
            .getByRole("dialog")
            .getByText(new RegExp(`^@?${nameB}$`))
            .click();
        await expect(a.page.getByRole("dialog").getByText(`@${nameB}`).last()).toBeVisible();
        await expect(a.page.getByRole("button", { name: /^(Message|Chat)/ }).last()).toBeVisible();
    },
);

test(
    "a signed-out phone's browser gets the home page, with the apps and the way to the other pages",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const { page } = await users.add("visitor", {
            viewport: { width: 412, height: 839 },
            isMobile: true,
            hasTouch: true,
        });
        await page.goto("/");
        await expect(page.getByRole("heading", { level: 1 })).toContainText("Fully featured.");
        await page.getByRole("link", { name: "Try the native app" }).click();
        await expect(page.getByRole("link", { name: /^Play Store version/ })).toBeInViewport();
        await page.getByRole("link", { name: "Terms", exact: true }).click();
        await expect(page).toHaveURL(/\/terms/);
        await page.goto("/");
        await page.getByRole("link", { name: "Whitepaper", exact: true }).last().click();
        await expect(page).toHaveURL(/\/whitepaper/);
    },
);

test(
    "a ringtone plays without being chosen, until it's stopped",
    { tag: "@desktop-only" },
    async ({ pair }) => {
        const { page } = pair.a;
        await page.goto("/chats?profile=chats");
        const playing = await page.evaluateHandle(() => {
            const sounds = new Set<string>();
            HTMLMediaElement.prototype.play = async function () {
                sounds.add(this.src);
            };
            HTMLMediaElement.prototype.pause = function () {
                sounds.delete(this.src);
            };
            return sounds;
        });
        const count = () => playing.evaluate((sounds) => sounds.size);
        const chosen = () =>
            page.evaluate(() =>
                Object.entries(localStorage).filter(([key]) => /ringtone/i.test(key)),
            );
        const before = await chosen();
        await page.getByRole("button", { name: "Preview Siren", exact: true }).click();
        expect(await count()).toBe(1);
        await page.getByRole("button", { name: "Stop preview" }).click();
        expect(await count()).toBe(0);
        expect(await chosen()).toEqual(before);
    },
);
