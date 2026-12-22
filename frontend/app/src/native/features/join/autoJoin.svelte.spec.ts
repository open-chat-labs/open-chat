import type { GroupChatIdentifier } from "@client";
import { describe, expect, test } from "vitest";
import { AutoJoin } from "./autoJoin.svelte";

const group = (groupId: string): GroupChatIdentifier => ({ kind: "group_chat", groupId });

// #11206 invariant 4: a ?autojoin link starts the join of its own chat, once
describe("a ?autojoin link's join", () => {
    test("waits for its chat's join bar, and is started once", () => {
        const join = new AutoJoin();
        join.request(group("a"));
        join.selected(group("a"));
        expect(join.waitingFor(group("b"))).toBe(false);
        expect(join.waitingFor(group("a"))).toBe(true);
        join.taken();
        expect(join.waitingFor(group("a"))).toBe(false);
    });

    test("is dropped when the user goes to another chat first", () => {
        const join = new AutoJoin();
        join.request(group("a"));
        join.selected(undefined);
        join.selected(group("a"));
        expect(join.waitingFor(group("a"))).toBe(false);
    });
});
