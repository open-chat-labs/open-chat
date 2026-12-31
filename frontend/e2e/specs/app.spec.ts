import type { Request } from "@playwright/test";
import {
    createPrivateGroup,
    createPublicGroup,
    groupOfTwo,
    setGroupDescription,
} from "../fixtures/groups";
import { composer, expectMessage, sendText, submit } from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { poll, postPoll } from "../fixtures/polls";
import { openProfile } from "../fixtures/profile";
import { followLink, openGroup } from "../fixtures/routes";
import { MOBILE_START, type User } from "../fixtures/users";
import { patchReplies } from "../fixtures/worker";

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
    // the replica's terms are at their first version, so this browser hears that its user has
    // accepted none, until it has recorded an acceptance: from then on, the version it sent
    await context.addInitScript(() => {
        const post = Worker.prototype.postMessage;
        Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
            const message = args[0] as { kind?: string; version?: number };
            if (message?.kind === "acceptTerms") {
                sessionStorage.setItem("e2e_terms_sent", String(message.version));
            }
            Reflect.apply(post, this, args);
        } as typeof post;
    });
    await patchReplies(user, () => ({
        acceptTerms: () => {
            const sent = sessionStorage.getItem("e2e_terms_sent");
            if (sent !== null) sessionStorage.setItem("e2e_terms_accepted", sent);
        },
        getCurrentUser: (response) => {
            response.acceptedTermsVersion = Number(sessionStorage.getItem("e2e_terms_accepted"));
        },
    }));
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
        // one press of back leaves the chat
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
    // one that arrives first: the client has the group by then
    await sendText(user, unique("before"));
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
        await followLink(user, `/chats/group/${groupId}`);
        await expect(page.getByText("Failed to un-archive chat")).toBeVisible({ timeout: 60_000 });
        await expect(composer(user)).toBeVisible();
    },
);

test(
    "a mention in a message or a group's description opens that person's profile",
    { tag: "@desktop-only" },
    async ({ pair }) => {
        const { a, b, idB, nameB } = pair;
        const { page } = a;
        const groupId = await groupOfTwo(a, b, idB, unique("mentioned"));
        await setGroupDescription(a, groupId, `Ask @UserId(${idB}) about it`);
        const tail = unique("knows");
        await openGroup(a, groupId);
        await composer(a).click();
        await page.keyboard.type(`@${nameB}`);
        await page
            .getByRole("listbox", { name: "People to mention" })
            .getByRole("option", { name: new RegExp(nameB) })
            .click();
        await page.keyboard.type(` ${tail}`);
        await submit(a);
        await expectMessage(a, tail);

        // the message's, then the description's in the panel beside it
        for (const place of ["main", "complementary"] as const) {
            await page.getByRole(place).getByText(`@${nameB}`, { exact: true }).click();
            const profile = page.getByRole("dialog");
            await expect(profile.getByText(nameB, { exact: true }).first()).toBeVisible();
            await page.keyboard.press("Escape");
            await expect(profile).toHaveCount(0);
        }
    },
);

test(
    "a ringtone plays without being chosen, until it's stopped",
    { tag: "@desktop-only" },
    async ({ pair }) => {
        const { page } = pair.a;
        await page.goto("/chats?profile");
        await page.getByRole("button", { name: "Chats & calls" }).click();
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
        await page.getByRole("button", { name: "Stop preview", exact: true }).click();
        expect(await count()).toBe(0);
        expect(await chosen()).toEqual(before);
    },
);

// #11530 invariant 2: settings lead to the classic interface and, from there, back
test(
    "someone picks the classic interface in settings, and goes back from its settings",
    { tag: "@desktop-only" },
    async ({ users }) => {
        // their own person: the choice is kept in their browser
        const user = await users.signedIn("classic");
        const { page } = user;
        await openProfile(user, { desktop: "Appearance", mobile: "Appearance" });
        await page.getByRole("button", { name: "Use the classic interface: Reload" }).click();
        // the old UI's menu, still there after a reload
        await expect(page.getByRole("button", { name: "Main menu" })).toBeVisible();
        await page.reload();

        await page.getByRole("button", { name: "Profile settings" }).click();
        await page.getByText("Appearance", { exact: true }).click();
        await page.getByRole("button", { name: "Use the new interface" }).click();
        await expect(page.getByRole("button", { name: "Wallet" })).toBeVisible();
    },
);

// #11530 invariant 6: someone whose way to sign in v3 mobile doesn't have can't reach settings
test(
    "someone signed out picks the classic interface on the start screen, and goes back",
    { tag: "@mobile-only" },
    async ({ users }) => {
        const { page } = await users.add("classic");
        await page.goto(MOBILE_START);
        await page.getByRole("button", { name: "I already have an account" }).click();
        await page.getByRole("button", { name: /^Use the classic interface/ }).click();
        // the old mobile UI's start, which v3 mobile's doesn't have
        await expect(page.getByRole("button", { name: "Explore communities" })).toBeVisible();

        await page.getByRole("button", { name: "Use the new interface" }).click();
        // it goes to "/", which is the home page there
        await expect(page.getByRole("link", { name: /^Play Store version/ })).toBeVisible();
    },
);
