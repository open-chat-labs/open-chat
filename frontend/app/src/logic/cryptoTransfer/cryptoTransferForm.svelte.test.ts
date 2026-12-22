import {
    allUsersStore,
    anonymousUser,
    cryptoBalanceStore,
    cryptoLookup,
    currentUserStore,
    ICP_SYMBOL,
    LEDGER_CANISTER_CHAT,
    LEDGER_CANISTER_ICP,
    localUpdates,
    type ChatSummary,
    type CryptocurrencyDetails,
    type MessageContext,
    type OpenChat,
    type UserSummary,
} from "@client";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { CryptoTransferForm } from "./cryptoTransferForm.svelte";

const icp: CryptocurrencyDetails = {
    name: "Internet Computer",
    symbol: ICP_SYMBOL,
    ledger: LEDGER_CANISTER_ICP,
    index: undefined,
    decimals: 8,
    transferFee: 10_000n,
    logo: "",
    infoUrl: "",
    transactionUrlFormat: "",
    supportedStandards: [],
    added: 0n,
    enabled: true,
    oneSecEnabled: false,
    evmContractAddresses: [],
    lastUpdated: 0n,
};

const user = (userId: string, kind: "user" | "bot" = "user"): UserSummary =>
    ({ kind, userId, username: userId }) as UserSummary;

const group = {
    kind: "group_chat",
    id: { kind: "group_chat", groupId: "g" },
} as ChatSummary;
const dm = {
    kind: "direct_chat",
    id: { kind: "direct_chat", userId: "bob" },
    them: { userId: "bob" },
} as ChatSummary;
const context: MessageContext = { chatId: group.id };

// the form builders get their own: the token's balance is the one already known
const form = (chat: ChatSummary, defaultReceiver?: string) =>
    new CryptoTransferForm({} as OpenChat, LEDGER_CANISTER_ICP, chat, defaultReceiver, 0n, {
        refreshBalance: false,
    });

describe("a transfer from a builder", () => {
    beforeEach(() => {
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        allUsersStore.set(
            new Map([
                ["me", user("me")],
                ["bob", user("bob")],
                ["carol", user("carol")],
                ["bot", user("bot", "bot")],
            ]),
        );
        cryptoLookup.set(new Map([[icp.ledger, icp]]));
        cryptoBalanceStore.setBalance(icp.ledger, 100_000_000n);
    });

    afterEach(() => {
        localUpdates.draftMessages.delete(context);
        currentUserStore.set(anonymousUser());
        allUsersStore.set(new Map());
        cryptoLookup.set(new Map());
    });

    const attached = () => localUpdates.draftMessages.value.get(context)?.attachment;

    // what the builder does: the transfer is read, then confirmed
    const attachTyped = (f: CryptoTransferForm, ledger: string, amount: string, to: string) =>
        f.review(ledger, amount, to) === "confirm" && f.confirm(context) ? "attached" : "invalid";

    // #10813 invariant 1
    test("Send crypto sends nothing until the user presses Confirm on the confirm step", () => {
        const f = form(group);
        expect(f.review(icp.ledger, "0.5", "bob")).toBe("confirm");
        expect(f.stage).toMatchObject({ kind: "confirming", symbol: ICP_SYMBOL });
        expect(attached()).toBeUndefined();
        // back to the builder: still nothing, and nothing left to confirm
        f.back();
        expect(f.stage).toEqual({ kind: "editing" });
        expect(f.confirm(context)).toBe(false);
        expect(attached()).toBeUndefined();
        // an invalid transfer has nothing to confirm either
        expect(f.review(icp.ledger, "5", "bob")).toBe("invalid");
        expect(f.confirm(context)).toBe(false);
        expect(attached()).toBeUndefined();
        // only Confirm attaches it
        f.review(icp.ledger, "0.5", "bob");
        expect(f.confirm(context)).toBe(true);
        const content = attached();
        expect(content?.kind === "crypto_content" && content.transfer.amountE8s).toBe(50_000_000n);
    });

    // 5d invariant 5
    test("a transfer never defaults to the sender as its recipient", () => {
        expect(form(group, "me").receiver).toBeUndefined();
        expect(form(group, "bob").receiver?.userId).toBe("bob");
        expect(form(dm).receiver?.userId).toBe("bob");
        // nor is it attached to them when picked
        expect(attachTyped(form(group), icp.ledger, "0.5", "me")).toBe("invalid");
        expect(attached()).toBeUndefined();
    });

    // 5d invariant 3
    test("an attached transfer amount is the typed amount in the token's smallest unit exactly", () => {
        expect(attachTyped(form(group), icp.ledger, "0.29", "bob")).toBe("attached");
        const content = attached();
        expect(content?.kind === "crypto_content" && content.transfer).toMatchObject({
            kind: "pending",
            ledger: icp.ledger,
            recipient: "bob",
            // 0.29 * 1e8 as a float is 28999999.999999996
            amountE8s: 29_000_000n,
            feeE8s: 10_000n,
        });
        // a comma decimal mark reads the same
        expect(attachTyped(form(group), icp.ledger, "0,29", "bob")).toBe("attached");
        const again = attached();
        expect(again?.kind === "crypto_content" && again.transfer.amountE8s).toBe(29_000_000n);
    });

    test("is at least the minimum, and within the balance less the transfer's and approval's fees", () => {
        // 10 fees
        expect(attachTyped(form(group), icp.ledger, "0.00099", "bob")).toBe("invalid");
        expect(attachTyped(form(group), icp.ledger, "0.001", "bob")).toBe("attached");
        // 1 ICP held: two fees (the transfer's and its approval's) stay for the ledger
        expect(attachTyped(form(group), icp.ledger, "0.9998", "bob")).toBe("attached");
        expect(attachTyped(form(group), icp.ledger, "0.99981", "bob")).toBe("invalid");
    });

    test("never goes to a bot, which has no wallet", () => {
        expect(attachTyped(form(group), icp.ledger, "0.5", "bot")).toBe("invalid");
    });

    // N9 invariant 7 (#10376)
    test("in a direct chat, goes only to the other person", () => {
        expect(attachTyped(form(dm), icp.ledger, "0.5", "carol")).toBe("invalid");
        expect(attached()).toBeUndefined();
        expect(attachTyped(form(dm), icp.ledger, "0.5", "bob")).toBe("attached");
    });

    // N9 invariant 2 (#10376): the button a builder pins says why it can't attach, and attaches
    // nothing past the balance less the fees
    test("says what keeps it from being attached, the first that applies", () => {
        const f = form(group);
        expect(f.block).toBe("recipient");
        f.receiver = user("bob");
        expect(f.block).toBe("amount");
        f.tokenState.draftAmount = 99_980_001n;
        expect(f.block).toBe("balance");
        f.tokenState.draftAmount = 99_999n;
        expect(f.block).toBe("minimum");
        f.tokenState.draftAmount = 99_980_000n;
        expect(f.block).toBe("loading");
        f.balanceChecked();
        expect(f.block).toBeUndefined();
    });

    // a token the registry doesn't carry would fall back to ICP
    test("isn't attached in a token the registry doesn't carry", () => {
        localUpdates.draftMessages.delete(context);
        expect(attachTyped(form(group), LEDGER_CANISTER_CHAT, "1", "bob")).toBe("invalid");
        expect(attached()).toBeUndefined();
    });
});
