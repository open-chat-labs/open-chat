import type { MessageMenuAction } from "@client";
import {
    headerMenuItems,
    headerSearchStatus,
    messageMenuItems,
    moderationMenuItems,
    readonlyMenuItems,
    type HeaderMenuState,
} from "./conversation.adapter";

describe("a message's menu", () => {
    const offers = (...actions: MessageMenuAction[]) => new Set<MessageMenuAction>(actions);

    test("lists what the message offers in the menu's order, with what removes it last, apart", () => {
        const items = messageMenuItems(
            offers("delete", "copy", "forward", "reply", "pin", "report", "remind", "block_user"),
        );
        expect(items.map((i) => i.action)).toEqual([
            "reply",
            "forward",
            "copy",
            "pin",
            "remind",
            "separator",
            "block_user",
            "report",
            "delete",
        ]);
        expect(items.find((i) => i.action === "delete")).toEqual({
            action: "delete",
            label: "deleteMessage",
            mask: "var(--icon-trash)",
            variant: "danger",
        });
    });

    test("a revealed deleted message's: Copy, Undelete and Hide", () => {
        const items = messageMenuItems(new Set(["undelete", "copy", "hide"] as const));
        expect(items.map((i) => i.action)).toEqual(["copy", "undelete", "hide"]);
        expect(items.find((i) => i.action === "hide")).toEqual({
            action: "hide",
            label: "hideRevealedMessage",
            mask: "var(--icon-eye-off)",
            variant: "regular",
        });
    });

    test("has no separator when only one side has anything", () => {
        expect(messageMenuItems(offers("copy")).map((i) => i.action)).toEqual(["copy"]);
        expect(messageMenuItems(offers("delete_for_me")).map((i) => i.action)).toEqual([
            "delete_for_me",
        ]);
    });

    test("offers Collapse on a proposal", () => {
        expect(messageMenuItems(offers("collapse_proposal"))).toEqual([
            {
                action: "collapse_proposal",
                label: "proposal.collapse",
                mask: "var(--icon-chevron-up)",
                variant: "regular",
            },
        ]);
    });

    test("offers Tip last before the danger items, as the old desktop menu did", () => {
        expect(
            messageMenuItems(offers("delete", "tip", "copy", "reply")).map((i) => i.action),
        ).toEqual(["reply", "copy", "tip", "separator", "delete"]);
    });

    test("offers a thread's items after Reply: start one, or follow or unfollow it", () => {
        expect(
            messageMenuItems(offers("copy", "start_thread", "reply")).map((i) => i.action),
        ).toEqual(["reply", "start_thread", "copy"]);
        expect(
            messageMenuItems(offers("unfollow_thread", "copy")).map((i) => [i.action, i.label]),
        ).toEqual([
            ["unfollow_thread", "unfollowThread"],
            ["copy", "copy"],
        ]);
    });
});

// a row's messages are kept between renders: a voice message's playback must stay live in them

describe("the header menu's moderator items", () => {
    const state = (moderation: HeaderMenuState["moderation"]): HeaderMenuState => ({
        kind: "group",
        favourite: false,
        muted: false,
        everyoneMuted: false,
        isBot: false,
        unread: false,
        actions: ["leave"],
        unblockLabel: "Unblock user",
        botLabels: { permissions: "Review bot permissions", remove: "Remove bot" },
        canEdit: false,
        inviteLabel: undefined,
        shareLabel: undefined,
        moderation,
    });

    test("come last, after leave, with the app's words; freezing is a danger item", () => {
        const items = headerMenuItems(state([{ action: "freeze", label: "Freeze group" }]));
        expect(items.slice(-2).map((i) => i.id)).toEqual(["leave", "freeze"]);
        expect(items.at(-1)).toEqual({
            id: "freeze",
            label: "Freeze group",
            mask: "var(--icon-lock) center/contain no-repeat",
            variant: "danger",
        });
    });

    test("are a platform moderator's only", () => {
        expect(
            moderationMenuItems(state([{ action: "unfreeze", label: "Unfreeze group" }])).map(
                (i) => [i.id, i.variant],
            ),
        ).toEqual([["unfreeze", "regular"]]);
        expect(moderationMenuItems(state([]))).toEqual([]);
        expect(headerMenuItems(state([])).some((i) => i.id.includes("reeze"))).toBe(false);
    });

    // #10816 invariant 3: a read-only chat's menu (a preview's) offers a group's or channel's Copy
    // link and a moderator's items, nothing that needs the user to be in the chat
    test("with Copy link, are all a read-only group's menu has", () => {
        const freeze = state([{ action: "freeze", label: "Freeze group" }]);
        expect(readonlyMenuItems(freeze).map((i) => i.id)).toEqual(["copyUrl", "freeze"]);
        expect(readonlyMenuItems({ ...freeze, kind: "channel", moderation: [] })).toEqual([
            expect.objectContaining({ id: "copyUrl" }),
        ]);
        expect(readonlyMenuItems({ ...freeze, kind: "user", moderation: [] })).toEqual([]);
    });
});

describe("the header's search", () => {
    const at = (over: Partial<Parameters<typeof headerSearchStatus>[0]>) =>
        headerSearchStatus({ searching: false, total: 0, current: 0, noMatches: false, ...over });

    test("counts the match shown of how many, says when there are none, and else nothing", () => {
        expect(at({ total: 4, current: 1 })).toEqual({ kind: "matches", current: 1, total: 4 });
        expect(at({ noMatches: true })).toEqual({ kind: "none" });
        expect(at({})).toEqual({ kind: "idle" });
    });

    test("is searching while a search is under way, whatever the last one found", () => {
        expect(at({ searching: true, total: 4 })).toEqual({ kind: "searching" });
    });
});
