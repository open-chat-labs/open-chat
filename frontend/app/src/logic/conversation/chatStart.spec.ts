import type { MultiUserChat } from "@client";
import { describe, expect, test } from "vitest";
import { chatStart, chatStartShows } from "./chatStart";

describe("the start of a group or channel (#11230 invariant 13)", () => {
    test("welcomes to it by name, with its description, verified mark and member count", () => {
        const chat = {
            kind: "group_chat",
            name: "Rust",
            description: "All **things**",
            verified: true,
            public: false,
            memberCount: 12,
            level: "group",
        } as MultiUserChat;
        expect(chatStart(chat)).toMatchObject({
            title: { key: "group.welcome", params: { groupName: "Rust" } },
            verified: true,
            description: "All **things**",
            members: { key: "thisIsPrivateGroupWithN", params: { number: 12 }, level: "group" },
        });
    });

    test("shows once the list is loaded back to the first event the reader can see", () => {
        const at = (earliestLoaded: number | undefined, earliestAvailable = 0) =>
            chatStartShows({ initialised: true, empty: false, earliestLoaded, earliestAvailable });
        expect(at(undefined)).toBe(false);
        expect(at(40)).toBe(false);
        expect(at(0)).toBe(true);
        // history hidden from before they joined
        expect(at(40, 40)).toBe(true);
        expect(
            chatStartShows({
                initialised: true,
                empty: true,
                earliestLoaded: undefined,
                earliestAvailable: 0,
            }),
        ).toBe(true);
    });
});
