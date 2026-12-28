import { screenBackground } from "./browserBars";
import type { NativeScreen, StackStep } from "./router/locations";

const chatId = { kind: "group_chat", groupId: "g" } as const;
const route = { kind: "global_chat_selected_route", chatId } as never;

function steps(...screens: NativeScreen[]): StackStep[] {
    return screens.map((screen, i) => ({ key: `${i}`, screen }) as StackStep);
}

const chats: NativeScreen = { kind: "chats", scope: { kind: "chats" } };
const conversation: NativeScreen = { kind: "conversation", route };

describe("the background showing", () => {
    test("is the page's on a tab's root and on most pushed screens", () => {
        expect(screenBackground("tabs", steps(chats), false)).toBe("page");
        expect(screenBackground("tabs", steps(chats, { kind: "new_chat" }), false)).toBe("page");
        expect(screenBackground("tabs", [], false)).toBe("page");
    });

    test("is the chat's in a conversation, a thread and the pinned messages", () => {
        expect(screenBackground("tabs", steps(chats, conversation), false)).toBe("chat");
        expect(
            screenBackground("tabs", steps(chats, conversation, { kind: "thread", route }), false),
        ).toBe("chat");
        expect(
            screenBackground(
                "tabs",
                steps(chats, conversation, { kind: "pinned_messages", chatId }),
                false,
            ),
        ).toBe("chat");
    });

    test("is the top screen's, so going on from a conversation, and back, changes it", () => {
        const details: NativeScreen = { kind: "chat_details", chatId };
        expect(screenBackground("tabs", steps(chats, conversation, details), false)).toBe("page");
        expect(screenBackground("tabs", steps(chats, conversation), false)).toBe("chat");
        expect(screenBackground("tabs", steps(chats), false)).toBe("page");
    });

    test("is the call's while the call screen is up, over any screen", () => {
        expect(screenBackground("tabs", steps(chats, conversation), true)).toBe("call");
        expect(screenBackground("signed_out", [], true)).toBe("call");
    });

    test("is the page's outside the tabs, whatever the stacks still hold", () => {
        expect(screenBackground("signed_out", steps(chats, conversation), false)).toBe("page");
        expect(screenBackground("not_found", steps(chats, conversation), false)).toBe("page");
    });
});
