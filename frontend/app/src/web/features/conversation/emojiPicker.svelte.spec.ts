import { PremiumItem, type CustomEmoji } from "@client";
import { describe, expect, test } from "vitest";
import { pickedReaction } from "./emojiPicker.svelte";

const wave: CustomEmoji = {
    kind: "custom",
    code: "wave",
    url: "/wave.gif",
    filename: "wave.gif",
    premiumItem: PremiumItem.PopularEmojis,
};
const custom = new Map([[wave.code, wave]]);

function image(locked: boolean) {
    return {
        kind: "image",
        code: "wave",
        url: wave.url,
        name: "wave",
        text: "!emoji(wave)",
        locked,
    } as const;
}

describe("an emoji picked for a reaction", () => {
    test("a custom emoji reacts as @CE(code), the key the old trees and other clients read", () => {
        expect(pickedReaction(image(false), custom)).toEqual({
            kind: "react",
            reaction: "@CE(wave)",
        });
    });

    test("one from a pack not bought yet doesn't react: its pack is offered first", () => {
        expect(pickedReaction(image(true), custom)).toEqual({
            kind: "buy",
            item: PremiumItem.PopularEmojis,
            reaction: "@CE(wave)",
        });
    });

    test("a character reacts as itself", () => {
        expect(pickedReaction({ kind: "char", char: "👍🏽", name: "thumbs up" }, custom)).toEqual({
            kind: "react",
            reaction: "👍🏽",
        });
    });
});
