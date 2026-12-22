import { infoStatus, reactionRows, tipRows } from "./messageInfo.adapter";

describe("a message's info", () => {
    test("the double tick is read; a plain tick is sent", () => {
        expect(infoStatus("delivered")).toBe("native.conversation.info.read");
        expect(infoStatus("sent")).toBe("native.conversation.info.sent");
        expect(infoStatus("sending")).toBe("native.conversation.info.sending");
        expect(infoStatus("failed")).toBe("native.conversation.info.failed");
    });

    test("a row for each reaction of each person, the reader's own first, then by name", () => {
        const names: Record<string, string> = { me: "You", a: "Zoe", b: "Ann" };
        const rows = reactionRows(
            [
                { reaction: "👍", userIds: new Set(["a", "me", "b"]) },
                { reaction: "😂", userIds: new Set(["a"]) },
            ],
            "me",
            (userId) => names[userId],
        );
        expect(rows.map((r) => `${r.emoji} ${r.name}`)).toEqual([
            "👍 You",
            "👍 Ann",
            "👍 Zoe",
            "😂 Zoe",
        ]);
    });

    // a phone has no hover, so the tip chip's tooltip can't say it there
    test("#11230 invariant 8: a row for each person's tip with how much they gave, the reader's own first", () => {
        const names: Record<string, string> = { a: "Zoe", b: "Ann" };
        const rows = tipRows(
            {
                chat: { a: 200_000_000n, me: 50_000_000n, b: 100_000_000n },
                icp: { a: 100_000_000n },
                unknown: { a: 1n },
            },
            {
                me: "me",
                you: "You",
                userName: (userId) => names[userId],
                token: (ledger) =>
                    ledger === "unknown"
                        ? undefined
                        : {
                              symbol: ledger.toUpperCase(),
                              logo: "",
                              amount: (e8s) => String(Number(e8s) / 1e8),
                          },
            },
        );
        expect(rows.map((r) => `${r.name} ${r.amount}`)).toEqual([
            "You 0.5 CHAT",
            "Ann 1 CHAT",
            "Zoe 2 CHAT",
            "Zoe 1 ICP",
        ]);
    });
});
