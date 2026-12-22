import {
    anonymousUser,
    cryptoBalanceStore,
    currentUserStore,
    i18nKey,
    LEDGER_CANISTER_CHAT,
    pinNumberFailureStore,
    type MakeProposalOutcome,
    type MultiUserChat,
    type NervousSystemDetails,
    type OpenChat,
} from "@client";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
    ProposalForm,
    proposalsInDoubt,
    RESUBMIT_PAUSE_MS,
    type ProposalSubForm,
} from "@src/logic/proposal/proposalForm.svelte";

const nervousSystem = {
    governanceCanisterId: "governance",
    proposalRejectionFee: 400_000_000n,
    token: { ledger: LEDGER_CANISTER_CHAT, symbol: "CHAT", transferFee: 100_000n, decimals: 8 },
} as unknown as NervousSystemDetails;

const chat = {
    kind: "group_chat",
    id: { kind: "group_chat", groupId: "rrkah-fqaaa-aaaaa-aaaaq-cai" },
} as unknown as MultiUserChat;

const revoke: ProposalSubForm = {
    convertAction: () => ({
        kind: "execute_generic_nervous_system_function",
        functionId: 1017n,
        payload: new Uint8Array([1]),
    }),
};

function fakeClient() {
    const makeProposal = vi.fn<OpenChat["makeProposal"]>(async () => ({ kind: "submitted" }));
    // the wallet's balance as the ledger has it, or undefined when it can't be reached
    const refreshAccountBalance = vi.fn<OpenChat["refreshAccountBalance"]>(async () => undefined);
    return {
        client: { makeProposal, refreshAccountBalance } as unknown as OpenChat,
        makeProposal,
        refreshAccountBalance,
    };
}

// A form with enough in the wallet, at the step for the fields of the proposal's type
function form(client: OpenChat): ProposalForm {
    cryptoBalanceStore.setBalance(LEDGER_CANISTER_CHAT, 100_000_000_000n);
    const form = new ProposalForm(client, chat, nervousSystem);
    form.balanceRefreshed();
    form.title = "Title";
    form.summary = "Summary";
    return form;
}

describe("making a proposal", () => {
    afterEach(() => {
        vi.useRealTimers();
        proposalsInDoubt.clear();
        pinNumberFailureStore.set(undefined);
        cryptoBalanceStore.setBalance(LEDGER_CANISTER_CHAT, 0n);
        currentUserStore.set(anonymousUser());
    });

    // Invariant: every proposal type offered can be submitted once its form is valid. Revoking a
    // verification never could in either tree.
    test("a proposal to revoke a verification can be submitted", async () => {
        const { client, makeProposal } = fakeClient();
        const f = form(client);
        f.type = "revoke_group_verification";
        f.next();
        f.subForm = revoke;
        f.subFormValid = true;

        expect(f.valid).toBe(true);
        expect((await f.submit()).kind).toBe("submitted");
        expect(makeProposal).toHaveBeenCalledTimes(1);
    });

    // Invariant: nothing is approved or submitted for a proposal whose action can't be built. Removing
    // a bot approved the fee and then submitted nothing, since neither tree bound its form.
    test("a proposal whose form gives no action approves and submits nothing", async () => {
        const { client, makeProposal } = fakeClient();
        const f = form(client);
        f.type = "remove_bot";
        f.next();
        f.subFormValid = true;

        expect((await f.submit()).kind).toBe("invalid");
        expect(makeProposal).not.toHaveBeenCalled();
    });

    // Invariant: a proposal can't be submitted unless the wallet also holds the payment its execution
    // takes, as well as the fee
    test("a token listing needs the listing fee in the wallet as well as the proposal fee", async () => {
        const { client, makeProposal } = fakeClient();
        cryptoBalanceStore.setBalance(LEDGER_CANISTER_CHAT, 1_000_000_000n);
        const f = new ProposalForm(client, chat, nervousSystem);
        f.balanceRefreshed();
        f.title = "Title";
        f.summary = "Summary";
        f.type = "add_token";
        f.next();
        f.tokenLedgerCanisterId = "ryjl3-tyaaa-aaaaa-aaaba-cai";
        f.tokenTransactionUrlFormat = "https://token.com/{transaction_index}";

        expect(f.step).toBe("action");
        expect(f.valid).toBe(false);
        expect((await f.submit()).kind).toBe("invalid");
        expect(makeProposal).not.toHaveBeenCalled();
    });

    // Invariant: the payment a proposal's execution takes reaches the client, so it gets approved
    test("a token listing and an achievement pass their execution payment on, an update doesn't", async () => {
        // The payloads name the user as the payer
        currentUserStore.set({ ...anonymousUser(), userId: "dfdal-2uaaa-aaaaa-qaama-cai" });
        const { client, makeProposal } = fakeClient();
        const f = form(client);
        f.next();
        f.tokenLedgerCanisterId = "ryjl3-tyaaa-aaaaa-aaaba-cai";
        f.tokenTransactionUrlFormat = "https://token.com/{transaction_index}";

        f.type = "add_token";
        await f.submit();
        f.type = "update_token";
        await f.submit();
        f.type = "register_external_achievement";
        f.achievementName = "Achievement";
        f.achievementUrl = "https://myapp.xyz/register";
        f.awardingAchievementCanisterId = "ryjl3-tyaaa-aaaaa-aaaba-cai";
        f.chitRewardText = "6000";
        f.maxAwardsText = "300";
        await f.submit();

        expect(makeProposal.mock.calls.map((call) => call[2])).toEqual([
            { kind: "token_listing" },
            undefined,
            { kind: "achievement", chitReward: 6000, maxAwards: 300 },
        ]);
    });

    // #11199 invariant 2: the cost shown before a proposal is sent is all that submitting it takes:
    // the 4 CHAT fee, the two transfer fees the ProposalsBot is approved for, and the approval's own
    test("shows what submitting costs at every step, a failed balance check included", () => {
        const { client } = fakeClient();
        const f = form(client);
        const cost = { cost: "4.003", token: "CHAT" };
        expect(f.costMessage.params).toEqual(cost);
        f.balanceRefreshFailed();
        expect(f.balanceError?.key).toBe("unableToRefreshAccountBalance");
        expect(f.costMessage.params).toEqual(cost);
    });

    // #11199 invariant 3: submitting is offered only once the wallet has been checked and holds the
    // whole cost
    test("submitting isn't offered until the wallet is known to hold the whole cost", async () => {
        const { client, makeProposal, refreshAccountBalance } = fakeClient();
        const f = new ProposalForm(client, chat, nervousSystem);
        f.type = "motion";
        f.title = "Title";
        f.summary = "Summary";
        const holding = (balance: bigint) => {
            refreshAccountBalance.mockImplementation(async (ledger) => {
                cryptoBalanceStore.setBalance(ledger, balance);
                return balance;
            });
            return f.refreshBalance();
        };

        // unreachable: it can only be checked again
        cryptoBalanceStore.setBalance(LEDGER_CANISTER_CHAT, 400_300_000n);
        await f.refreshBalance();
        expect([f.canSubmit, f.primaryLabel.key, f.primaryEnabled]).toEqual([
            false,
            "refresh",
            true,
        ]);

        await holding(400_299_999n);
        expect([f.step, f.canSubmit, f.primaryLabel.key]).toEqual(["deposit", false, "refresh"]);
        expect((await f.submit()).kind).toBe("invalid");
        expect(makeProposal).not.toHaveBeenCalled();

        await holding(400_300_000n);
        expect([f.step, f.canSubmit, f.primaryLabel.key, f.primaryEnabled]).toEqual([
            "details",
            true,
            "submit",
            true,
        ]);
        // spent elsewhere since
        cryptoBalanceStore.setBalance(LEDGER_CANISTER_CHAT, 400_299_999n);
        expect(f.primaryEnabled).toBe(false);
    });

    // #11199 invariant 4: one proposal is paid for at a time, however often Submit is pressed
    test("a proposal on its way isn't sent again", async () => {
        const { client, makeProposal } = fakeClient();
        const f = form(client);
        f.type = "motion";
        const first = f.submit();
        expect(f.submitting).toBe(true);
        expect((await f.submit()).kind).toBe("invalid");
        await first;
        expect(makeProposal).toHaveBeenCalledTimes(1);
    });

    // #11199 invariants 2 and 5: a failure says why, and leaves the proposal as it was written, to
    // send again
    test("a failed proposal says why and can be sent again as it was", async () => {
        const { client, makeProposal } = fakeClient();
        const f = form(client);
        f.type = "motion";
        const message = i18nKey("proposal.maker.approvalError");
        makeProposal.mockResolvedValueOnce({ kind: "failed", message });

        expect((await f.submit()).kind).toBe("failed");
        expect(f.error).toEqual(message);
        expect([f.submitting, f.primaryEnabled, f.canSubmit]).toEqual([false, true, true]);

        expect((await f.submit()).kind).toBe("submitted");
        expect(f.error).toBeUndefined();
        expect(makeProposal.mock.calls[1]).toEqual(makeProposal.mock.calls[0]);
    });

    // #11294 invariant 4: a proposal that may have been made is paid for again only once the user has
    // been warned and says so, and a later attempt that fails doesn't settle the first
    test("a proposal that may have been made isn't sent again until the user confirms it", async () => {
        vi.useFakeTimers();
        const { client, makeProposal } = fakeClient();
        const f = form(client);
        f.type = "motion";
        const message = i18nKey("proposal.maker.unconfirmed");
        makeProposal.mockResolvedValueOnce({ kind: "unconfirmed", message });
        await f.submit();
        expect(f.error).toEqual(message);

        const pressToWarn = async () => {
            const sent = makeProposal.mock.calls.length;
            expect((await f.submit()).kind).toBe("invalid");
            expect(f.error?.key).toBe("proposal.maker.submitAgainWarning");
            expect(f.error?.params).toEqual({ cost: "4.003", token: "CHAT" });
            expect(f.primaryLabel.key).toBe("proposal.maker.submitAgain");
            // the second click of a double click
            expect((await f.submit()).kind).toBe("invalid");
            expect(makeProposal).toHaveBeenCalledTimes(sent);
            vi.advanceTimersByTime(RESUBMIT_PAUSE_MS);
        };

        await pressToWarn();
        makeProposal.mockResolvedValueOnce({ kind: "cancelled" });
        expect((await f.submit()).kind).toBe("cancelled");
        expect(makeProposal).toHaveBeenCalledTimes(2);

        // a PIN refused on the last attempt doesn't show in place of the warning
        pinNumberFailureStore.set({ kind: "pin_required" });
        await pressToWarn();
        expect(pinNumberFailureStore.value).toBeUndefined();
        expect((await f.submit()).kind).toBe("submitted");
        expect(makeProposal).toHaveBeenCalledTimes(3);
    });

    test("closing the form and opening it again doesn't lose that a proposal may have been made (#11294 invariant 4)", async () => {
        const { client, makeProposal } = fakeClient();
        const opened = () => {
            const f = form(client);
            f.type = "motion";
            return f;
        };
        // the first is still on its way when its form is closed
        let settle: (outcome: MakeProposalOutcome) => void = () => {};
        makeProposal.mockReturnValueOnce(new Promise((resolve) => (settle = resolve)));
        const first = opened().submit();
        expect((await opened().submit()).kind).toBe("invalid");
        settle({ kind: "unconfirmed", message: i18nKey("proposal.maker.unconfirmed") });
        await first;
        expect((await opened().submit()).kind).toBe("invalid");
        expect(makeProposal).toHaveBeenCalledTimes(1);
    });

    test("a proposal known to have failed leaves nothing to warn of when the form is opened again", async () => {
        const { client, makeProposal } = fakeClient();
        makeProposal.mockResolvedValueOnce({ kind: "failed", message: i18nKey("failed") });
        for (const outcome of ["failed", "submitted"]) {
            const f = form(client);
            f.type = "motion";
            expect((await f.submit()).kind).toBe(outcome);
        }
    });

    test("going on to the type's fields after the warning asks again, so a double click on Next pays nothing (#11294 invariant 4)", async () => {
        vi.useFakeTimers();
        const { client, makeProposal } = fakeClient();
        const f = form(client);
        f.type = "revoke_group_verification";
        f.subForm = revoke;
        f.subFormValid = true;
        f.next();
        makeProposal.mockResolvedValueOnce({
            kind: "unconfirmed",
            message: i18nKey("proposal.maker.unconfirmed"),
        });
        await f.submit();
        await f.submit();
        f.back();
        vi.advanceTimersByTime(RESUBMIT_PAUSE_MS);
        f.next();
        expect((await f.submit()).kind).toBe("invalid");
        expect(makeProposal).toHaveBeenCalledTimes(1);
    });
});
