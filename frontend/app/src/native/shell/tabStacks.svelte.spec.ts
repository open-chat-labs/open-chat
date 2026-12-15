import type { CommunityIdentifier } from "@client";
import { resolve } from "@src/utils/routeTable.testing";
import {
    DIAMOND_SCREEN,
    DIAMOND_URL,
    locationFor,
    showsTabBar,
    type StackStep,
    type TabsLocation,
} from "../router/locations";
import { mergeStack, TabStacks, withoutStep } from "./tabStacks.svelte";

const community = (communityId: string): CommunityIdentifier => ({
    kind: "community",
    communityId,
});

// The place a URL names, as the shell gets it
// `communityId` null: the user has no community
function at(url: string, communityId: string | null = "c1"): TabsLocation {
    const location = locationFor(resolve(url), url, {
        signedOut: false,
        community: communityId === null ? undefined : community(communityId),
        wallet: true,
    });
    if (location.area !== "tabs") throw new Error(`${url} isn't in the tabs`);
    return location;
}

const urls = (steps: StackStep[] | undefined) => steps?.map((s) => s.url);

// A stack that got where it is by these URLs, one after another
function walk(...path: string[]): StackStep[] {
    let steps: StackStep[] | undefined;
    for (const url of path) steps = mergeStack(steps, at(url).steps).steps;
    return steps ?? [];
}

describe("a tab's stack arriving somewhere", () => {
    test("starts as the URL's own stack", () => {
        const { steps, change } = mergeStack(undefined, at("/chats/user/u1").steps);
        expect(urls(steps)).toEqual(["/chats", "/chats/user/u1"]);
        expect(change).toBe("replace");
    });

    test("pushes going deeper", () => {
        const { steps, change } = mergeStack(walk("/chats"), at("/chats/group/g1").steps);
        expect(urls(steps)).toEqual(["/chats", "/chats/group/g1"]);
        expect(change).toBe("push");
        const thread = mergeStack(steps, at("/chats/group/g1/5?open=true").steps);
        expect(urls(thread.steps)).toEqual([
            "/chats",
            "/chats/group/g1",
            "/chats/group/g1/5?open=true",
        ]);
        expect(thread.change).toBe("push");
    });

    test("pops back to a screen it has", () => {
        const { steps, change } = mergeStack(
            walk("/chats", "/chats/group/g1", "/chats/group/g1/5?open=true"),
            at("/chats/group/g1").steps,
        );
        expect(urls(steps)).toEqual(["/chats", "/chats/group/g1"]);
        expect(change).toBe("pop");
        const root = mergeStack(steps, at("/chats").steps);
        expect(urls(root.steps)).toEqual(["/chats"]);
        expect(root.change).toBe("pop");
    });

    test("keeps the screen it's on when only the URL's details change", () => {
        const before = walk("/chats", "/chats/group/g1");
        const { steps, change } = mergeStack(before, at("/chats/group/g1/57").steps);
        expect(urls(steps)).toEqual(["/chats", "/chats/group/g1/57"]);
        expect(steps.map((s) => s.key)).toEqual(before.map((s) => s.key));
        expect(change).toBe("same");
    });

    test("replaces what's above the screen in common going sideways", () => {
        const { steps, change } = mergeStack(
            walk("/chats", "/chats/group/g1"),
            at("/chats/user/u1").steps,
        );
        expect(urls(steps)).toEqual(["/chats", "/chats/user/u1"]);
        expect(change).toBe("replace");
        // Done on a Send lands on the token's page, over the wallet
        const done = mergeStack(
            walk("/wallet", "/wallet/ledger1", "/wallet/send?token=ledger1"),
            at("/wallet/ledger2").steps,
        );
        expect(urls(done.steps)).toEqual(["/wallet", "/wallet/ledger2"]);
        expect(done.change).toBe("replace");
    });

    test("keeps the screens it went through under the one in common", () => {
        // the threads list a conversation was opened from stays under it
        const { steps } = mergeStack(
            walk("/community/c1", "/community/c1?threads", "/community/c1/channel/9?threads"),
            at("/community/c1/channel/9/3?open=true").steps,
        );
        expect(urls(steps)).toEqual([
            "/community/c1",
            "/community/c1?threads",
            "/community/c1/channel/9",
            "/community/c1/channel/9/3?open=true",
        ]);
    });

    test("starts again, as a replacement, when the tab's root changes", () => {
        // not a pop: the channel doesn't slide out as if Back was pressed
        const { steps, change } = mergeStack(
            walk("/community/c1", "/community/c1/channel/9"),
            at("/community/c2").steps,
        );
        expect(urls(steps)).toEqual(["/community/c2"]);
        expect(change).toBe("replace");
        const channel = mergeStack(
            walk("/community/c1", "/community/c1/channel/9"),
            at("/community/c2/channel/4").steps,
        );
        expect(urls(channel.steps)).toEqual(["/community/c2", "/community/c2/channel/4"]);
        expect(channel.change).toBe("replace");
        // Explore as the root, then a community: another root too
        const explore = mergeStack(at("/welcome", null).steps, at("/community/c1").steps);
        expect(urls(explore.steps)).toEqual(["/community/c1"]);
        expect(explore.change).toBe("replace");
        // Favourites in place of the Chats list
        const favourites = mergeStack(walk("/chats", "/chats/group/g1"), at("/favourite").steps);
        expect(favourites.change).toBe("replace");
    });

    test("pushes Explore over the community the tab shows", () => {
        const { steps, change } = mergeStack(walk("/community/c1"), at("/communities").steps);
        expect(urls(steps)).toEqual(["/community/c1", "/communities"]);
        expect(change).toBe("push");
    });
});

describe("a stack without a finished screen", () => {
    test("is the screens under it", () => {
        const steps = walk("/wallet", "/wallet/ledger1", "/wallet/send?token=ledger1");
        expect(urls(withoutStep(steps, "wallet_flow:send"))).toEqual(["/wallet", "/wallet/ledger1"]);
    });

    test("is the screens under it when another is over it", () => {
        const steps = walk("/wallet", "/wallet/ledger1", "/wallet/send?token=ledger1");
        expect(urls(withoutStep(steps, steps[1].key))).toEqual(["/wallet"]);
    });

    test("is the same stack when the screen isn't in it, or is its root", () => {
        const steps = walk("/wallet", "/wallet/ledger1");
        expect(withoutStep(steps, "wallet_flow:send")).toBe(steps);
        expect(withoutStep(steps, steps[0].key)).toBe(steps);
    });
});

describe("a finished screen", () => {
    test("comes off its tab once the tab is left, so the tab opens under it", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/chats"));
        stacks.arrive(at("/wallet"));
        stacks.arrive(at("/wallet/send"));
        // sent, then View in chat
        stacks.finish("wallet_flow:send");
        stacks.arrive(at("/chats/group/g1"));
        expect(urls(stacks.stackOf("wallet"))).toEqual(["/wallet"]);
        expect(stacks.topUrl("wallet")).toBe("/wallet");
    });

    test("stays while its tab shows", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/wallet"));
        stacks.arrive(at("/wallet/send"));
        stacks.finish("wallet_flow:send");
        expect(urls(stacks.steps)).toEqual(["/wallet", "/wallet/send"]);
    });

    test("a flow left unfinished is kept, as a tab keeps its stack", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/wallet"));
        stacks.arrive(at("/wallet/send"));
        stacks.arrive(at("/chats"));
        expect(stacks.topUrl("wallet")).toBe("/wallet/send");
    });

    test("isn't marked any more once it's come off another way", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/wallet"));
        stacks.arrive(at("/wallet/send"));
        stacks.finish("wallet_flow:send");
        // Done: the token's page in its place
        stacks.arrive(at("/wallet/ledger1"));
        // a later Send, left unfinished, is kept
        stacks.arrive(at("/wallet/send"));
        stacks.arrive(at("/chats"));
        expect(stacks.topUrl("wallet")).toBe("/wallet/send");
    });

    test("comes off with the screens over it", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/wallet"));
        stacks.arrive(at("/wallet/ledger1"));
        stacks.arrive(at("/wallet/send?token=ledger1"));
        // the token's page is finished, with Send over it
        stacks.finish(stacks.steps[1].key);
        stacks.arrive(at("/chats"));
        expect(urls(stacks.stackOf("wallet"))).toEqual(["/wallet"]);
    });

    test("is marked only for the navigation that follows: one staying on the tab drops it", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/wallet"));
        stacks.arrive(at("/wallet/send"));
        stacks.finish("wallet_flow:send");
        // a screen pushed over it on the same tab, rather than leaving
        stacks.push({ kind: "new_chat" });
        stacks.arrive(at("/chats"));
        expect(stacks.topUrl("wallet")).toBe("/wallet/send");
        expect(stacks.stackOf("wallet")).toHaveLength(3);
    });

    test("a mark dropped by another screen on the same tab doesn't come back", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/wallet"));
        stacks.arrive(at("/wallet/ledger1"));
        stacks.finish(stacks.steps[1].key);
        // the wallet's root again, then the token's page and on: no leave followed the mark
        stacks.arrive(at("/wallet"));
        stacks.arrive(at("/wallet/ledger1"));
        stacks.arrive(at("/chats"));
        expect(stacks.topUrl("wallet")).toBe("/wallet/ledger1");
    });

    test("only a screen in the stack showing can be finished", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/wallet"));
        stacks.finish("wallet_flow:send");
        stacks.arrive(at("/wallet/send"));
        stacks.arrive(at("/chats"));
        expect(stacks.topUrl("wallet")).toBe("/wallet/send");
    });
});

describe("the tabs' stacks", () => {
    test("show the tab the URL is on", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/wallet/ledger1"));
        expect(stacks.tab).toBe("wallet");
        expect(urls(stacks.steps)).toEqual(["/wallet", "/wallet/ledger1"]);
        expect(stacks.change).toBe("switch");
    });

    test("keep each tab's stack across tab switches", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/chats"));
        stacks.arrive(at("/chats/group/g1"));
        stacks.arrive(at("/wallet"));
        stacks.arrive(at("/wallet/ledger1"));
        // tapping Chats goes to where it was left
        expect(stacks.topUrl("chats")).toBe("/chats/group/g1");
        stacks.arrive(at(stacks.topUrl("chats") ?? ""));
        expect(stacks.tab).toBe("chats");
        expect(urls(stacks.steps)).toEqual(["/chats", "/chats/group/g1"]);
        expect(urls(stacks.stackOf("wallet"))).toEqual(["/wallet", "/wallet/ledger1"]);
    });

    test("say how the stack showing changed", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/chats"));
        stacks.arrive(at("/chats/group/g1"));
        expect(stacks.change).toBe("push");
        stacks.arrive(at("/chats"));
        expect(stacks.change).toBe("pop");
        stacks.arrive(at("/wallet"));
        expect(stacks.change).toBe("switch");
    });

    test("go back to the screen under the top, and nowhere from a root", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/chats"));
        expect(stacks.backUrl()).toBeUndefined();
        stacks.arrive(at("/chats/group/g1/57"));
        stacks.arrive(at("/chats/group/g1/57?open=true"));
        expect(stacks.backUrl()).toBe("/chats/group/g1");
    });

    test("know where a tab not opened yet is", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/chats"));
        expect(stacks.topUrl("you")).toBeUndefined();
        expect(stacks.root("you")).toBeUndefined();
        expect(stacks.root("chats")?.url).toBe("/chats");
    });

    test("keep the stack a URL was entered with when only the data under it changes", () => {
        // no communities yet: Explore is the root; joining one doesn't push Explore over it
        const stacks = new TabStacks();
        stacks.arrive(at("/welcome", null));
        const steps = stacks.steps;
        stacks.arrive(at("/welcome", "c1"));
        expect(stacks.steps).toBe(steps);
        expect(urls(stacks.steps)).toEqual(["/welcome"]);
        // the next URL takes the new data in
        stacks.arrive(at("/communities", "c1"));
        expect(urls(stacks.steps)).toEqual(["/community/c1", "/communities"]);
    });

    test("don't change for the same place again", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/chats/group/g1"));
        const steps = stacks.steps;
        stacks.arrive(at("/chats/group/g1"));
        expect(stacks.steps).toBe(steps);
    });
});

describe("a screen with no URL", () => {
    const kinds = (stacks: TabStacks) => stacks.steps.map((s) => s.screen.kind);

    test("is pushed over the screen showing, at its URL, and Back takes it off", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/chats"));
        stacks.push({ kind: "new_chat" });
        expect(kinds(stacks)).toEqual(["chats", "new_chat"]);
        expect(urls(stacks.steps)).toEqual(["/chats", "/chats"]);
        expect(stacks.change).toBe("push");
        expect(stacks.localTop).toBe(true);
        expect(stacks.popLocal()).toBe(true);
        expect(kinds(stacks)).toEqual(["chats"]);
        expect(stacks.change).toBe("pop");
        // a screen with a URL isn't popped locally
        expect(stacks.popLocal()).toBe(false);
    });

    test("stays while the URL does (its place worked out again)", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/chats"));
        stacks.push({ kind: "new_chat" });
        stacks.arrive(at("/chats"));
        expect(kinds(stacks)).toEqual(["chats", "new_chat"]);
    });

    // #10906: New group, opened while the chats were loading, went as "/" went on to the list
    test.each(["/chats", "/favourite"])(
        'stays over "/" as it goes on to the chat list (%s) once the chats are in',
        (list) => {
            const stacks = new TabStacks();
            stacks.arrive(at("/"));
            stacks.push({ kind: "new_group" });
            stacks.arrive(at(list));
            expect(kinds(stacks)).toEqual(["chats", "new_group"]);
            expect(urls(stacks.steps)).toEqual([list, list]);
            expect(stacks.change).toBe("same");
        },
    );

    test('over "/", gives way to a chat picked in it before the chats are in', () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/"));
        stacks.push({ kind: "new_chat" });
        stacks.arrive(at("/chats/user/u1"));
        expect(kinds(stacks)).toEqual(["chats", "conversation"]);
        // another page the Chats tab shows its list for (a share) isn't where "/" goes
        stacks.arrive(at("/"));
        stacks.push({ kind: "new_chat" });
        stacks.arrive(at("/share"));
        expect(kinds(stacks)).toEqual(["chats"]);
    });

    test("gives way to where it goes: picking someone in New chat opens the chat in its place", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/chats"));
        stacks.push({ kind: "new_chat" });
        stacks.arrive(at("/chats/user/u1"));
        expect(kinds(stacks)).toEqual(["chats", "conversation"]);
        expect(stacks.change).toBe("replace");
    });

    test("is still there after another tab", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/chats"));
        stacks.push({ kind: "new_chat" });
        stacks.arrive(at("/wallet"));
        stacks.arrive(at(stacks.topUrl("chats") ?? ""));
        expect(stacks.tab).toBe("chats");
        expect(stacks.change).toBe("switch");
        expect(kinds(stacks)).toEqual(["chats", "new_chat"]);
    });

    // the conversation's Back after its details have been and gone goes back to the list (it was
    // reported to stay on the chat: a probe had tapped the header's last button, its menu)
    test("over a conversation (its details), leaves the conversation's Back as it was", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/chats"));
        stacks.arrive(at("/chats/user/u1"));
        stacks.push({ kind: "chat_details", chatId: { kind: "direct_chat", userId: "u1" } });
        expect(kinds(stacks)).toEqual(["chats", "conversation", "chat_details"]);
        expect(stacks.backUrl()).toBe("/chats/user/u1");
        expect(stacks.popLocal()).toBe(true);
        expect(stacks.localTop).toBe(false);
        expect(stacks.popLocal()).toBe(false);
        expect(stacks.backUrl()).toBe("/chats");
        stacks.arrive(at("/chats"));
        expect(kinds(stacks)).toEqual(["chats"]);
        expect(stacks.change).toBe("pop");
    });

    test("pushed again, is popped back to; the tab tapped again takes them all off", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/chats"));
        stacks.push({ kind: "new_chat" });
        stacks.push({ kind: "new_group" });
        stacks.push({ kind: "new_chat" });
        expect(kinds(stacks)).toEqual(["chats", "new_chat"]);
        stacks.push({ kind: "new_group" });
        expect(stacks.popLocals()).toBe(true);
        expect(kinds(stacks)).toEqual(["chats"]);
        expect(stacks.popLocals()).toBe(false);
    });
});

// From testing: Get Diamond on a community's Access gates opened Diamond on the You tab, so Back
// went to the You tab's root, and the Communities tab still had the gates page
describe("Diamond, opened from a flow on another tab", () => {
    const kinds = (stacks: TabStacks) => stacks.steps.map((s) => s.screen.kind);
    const c1 = community("c1");

    function onGates(): TabStacks {
        const stacks = new TabStacks();
        stacks.arrive(at("/profile_summary"));
        stacks.arrive(at("/community/c1"));
        stacks.push({ kind: "community_details", communityId: c1 });
        stacks.push({ kind: "community_settings", communityId: c1, page: "gates" });
        return stacks;
    }

    test("is pushed over the screen showing, on its tab: Back comes back to it", () => {
        const stacks = onGates();
        stacks.push(DIAMOND_SCREEN);
        expect(stacks.tab).toBe("communities");
        expect(kinds(stacks)).toEqual([
            "communities",
            "community_details",
            "community_settings",
            "diamond",
        ]);
        expect(stacks.change).toBe("push");
        expect(stacks.popLocal()).toBe(true);
        expect(kinds(stacks)).toEqual(["communities", "community_details", "community_settings"]);
    });

    test("leaves the You tab as it was", () => {
        const stacks = onGates();
        stacks.push(DIAMOND_SCREEN);
        expect(urls(stacks.stackOf("you"))).toEqual(["/profile_summary"]);
        // and the You tab's own Diamond row opens it there, at its URL, without touching this one
        stacks.arrive(at(DIAMOND_URL));
        expect(stacks.tab).toBe("you");
        expect(kinds(stacks)).toEqual(["you", "diamond"]);
        expect(stacks.backUrl()).toBe("/profile_summary");
        stacks.arrive(at(stacks.topUrl("communities") ?? ""));
        expect(kinds(stacks)).toEqual([
            "communities",
            "community_details",
            "community_settings",
            "diamond",
        ]);
    });
});

describe("a tab given its root before it's opened", () => {
    test("gets it without showing it", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/chats"));
        stacks.prime("wallet", at("/wallet").steps[0]);
        expect(stacks.tab).toBe("chats");
        expect(stacks.root("wallet")?.url).toBe("/wallet");
    });

    test("keeps the stack of a tab already opened", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/wallet"));
        stacks.arrive(at("/chats/user/u1"));
        stacks.prime("chats", at("/chats").steps[0]);
        expect(urls(stacks.stackOf("chats"))).toEqual(["/chats", "/chats/user/u1"]);
    });

    test("opens on the same root when it's then shown", () => {
        const stacks = new TabStacks();
        stacks.arrive(at("/chats"));
        const root = at("/wallet").steps[0];
        stacks.prime("wallet", root);
        stacks.arrive(at("/wallet"));
        expect(stacks.tab).toBe("wallet");
        expect(stacks.root("wallet")?.key).toBe(root.key);
        expect(urls(stacks.steps)).toEqual(["/wallet"]);
    });
});

// N8a, from testing: a community's preview opened from Explore slid in from the left
describe("a community's preview, as the stack changes", () => {
    // c9 is previewed (or on its way to be); c1 is the user's
    const previewAt = (url: string, previewing = true) => {
        const location = locationFor(resolve(url), url, {
            signedOut: false,
            community: community("c1"),
            previewing: (id) => previewing && id.communityId === "c9",
            wallet: true,
        });
        if (location.area !== "tabs") throw new Error(`${url} isn't in the tabs`);
        return location.steps;
    };
    const change = (from: string, to: string) => mergeStack(previewAt(from), previewAt(to)).change;

    test("Explore → the preview is a push", () => {
        expect(change("/communities", "/community/c9")).toBe("push");
    });

    test("the preview → Back to Explore is a pop", () => {
        expect(change("/community/c9", "/communities")).toBe("pop");
    });

    test("the preview → one of its channels is a push, and Back from it a pop", () => {
        expect(change("/community/c9", "/community/c9/channel/4")).toBe("push");
        expect(change("/community/c9/channel/4", "/community/c9")).toBe("pop");
    });

    // joined, it's the tab's root: another root, which takes the tab's place as a whole
    test("joining makes it the tab's root: a replace, never a pop", () => {
        const joined = previewAt("/community/c9", false);
        expect(mergeStack(previewAt("/community/c9"), joined).change).toBe("replace");
    });

    // From testing on Android: joined from the preview (the URL unchanged), the stack kept the
    // preview pushed over Explore, and the member's page showed there with no tab bar
    test("joined from the preview, at the same URL, the tab shows it as its root, with the tab bar", () => {
        const stacks = new TabStacks();
        const tabsAt = (steps: StackStep[]): TabsLocation => ({
            area: "tabs",
            tab: "communities",
            steps,
        });
        stacks.arrive(tabsAt(previewAt("/communities")));
        stacks.arrive(tabsAt(previewAt("/community/c9")));
        expect(stacks.steps.map((s) => s.key)).toEqual(["communities:c1", "explore", "preview:c9"]);
        stacks.arrive(tabsAt(previewAt("/community/c9", false)));
        expect(stacks.steps.map((s) => s.key)).toEqual(["communities:c9"]);
        // the page showing stays where it is: nothing slides
        expect(stacks.change).toBe("same");
        expect(showsTabBar(stacks.steps)).toBe(true);
    });

    // a channel joined from its join bar: the conversation stays as it is; Back from it is to the
    // community's page, the tab's root by then
    test("joined from a channel's join bar, the conversation stays", () => {
        const stacks = new TabStacks();
        const tabsAt = (steps: StackStep[]): TabsLocation => ({
            area: "tabs",
            tab: "communities",
            steps,
        });
        stacks.arrive(tabsAt(previewAt("/community/c9/channel/4")));
        const steps = stacks.steps;
        stacks.arrive(tabsAt(previewAt("/community/c9/channel/4", false)));
        expect(stacks.steps).toBe(steps);
        stacks.arrive(tabsAt(previewAt("/community/c9", false)));
        expect(stacks.steps.map((s) => s.key)).toEqual(["communities:c9"]);
        // Back to a page the stack had (by URL), though now the tab's root: a pop, which slides
        // the conversation off
        expect(stacks.change).toBe("pop");
        expect(showsTabBar(stacks.steps)).toBe(true);
    });

    test("a cold link to it: once it's known to be a preview, it's pushed over Explore", () => {
        const stacks = new TabStacks();
        const tabsAt = (steps: StackStep[]): TabsLocation => ({
            area: "tabs",
            tab: "communities",
            steps,
        });
        // before the user's communities are in, taken for theirs: the tab's root
        stacks.arrive(tabsAt(previewAt("/community/c9", false)));
        stacks.arrive(tabsAt(previewAt("/community/c9")));
        expect(stacks.steps.map((s) => s.key)).toEqual(["communities:c1", "explore", "preview:c9"]);
        // the page already showing doesn't slide in again
        expect(stacks.change).toBe("same");
        // joined
        stacks.arrive(tabsAt(previewAt("/community/c9", false)));
        expect(stacks.steps.map((s) => s.key)).toEqual(["communities:c9"]);
        expect(showsTabBar(stacks.steps)).toBe(true);
    });
});

describe("going back to another root", () => {
    const step = (key: string, url: string): StackStep => ({
        key,
        url,
        screen: { kind: "communities", communityId: community("c9") },
    });

    test("is a pop when the stack had it (by URL), a replace when it didn't", () => {
        const current = [
            step("communities:c1", "/community/c1"),
            step("preview:c9", "/community/c9"),
            step("x", "/x"),
        ];
        expect(mergeStack(current, [step("communities:c9", "/community/c9")]).change).toBe("pop");
        expect(mergeStack(current, [step("communities:c2", "/community/c2")]).change).toBe(
            "replace",
        );
    });
});
