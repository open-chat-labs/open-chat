import {
    anonymousUser,
    cryptoBalanceStore,
    currentUserStore,
    emptyBotInstance,
    i18nKey,
    LEDGER_CANISTER_CHAT,
    pinNumberFailureStore,
    type GroupMatch,
    type MakeProposalOutcome,
    type MultiUserChat,
    type NervousSystemDetails,
    type OpenChat,
} from "@client";
import { IDL } from "@icp-sdk/core/candid";
import { Principal } from "@icp-sdk/core/principal";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
    ProposalForm,
    proposalsInDoubt,
    RESUBMIT_PAUSE_MS,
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

const groupMatch = {
    kind: "group_match",
    chatId: { kind: "group_chat", groupId: "rrkah-fqaaa-aaaaa-aaaaq-cai" },
    name: "Group",
} as GroupMatch;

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

const TOKEN_LEDGER = "ryjl3-tyaaa-aaaaa-aaaba-cai";
const USER = "dfdal-2uaaa-aaaaa-qaama-cai";

function fillToken(f: ProposalForm) {
    f.tokenLedgerCanisterId = TOKEN_LEDGER;
    f.tokenInfoUrl = "https://token.com/info";
    f.tokenTransactionUrlFormat = "https://token.com/{transaction_index}";
}

function fillAchievement(f: ProposalForm) {
    f.achievementName = "Achievement";
    f.achievementUrl = "https://myapp.xyz/register";
    f.awardingAchievementCanisterId = TOKEN_LEDGER;
    f.chitRewardText = "6000";
    f.maxAwardsText = "300";
}

// The function a proposal runs, and the fields it is given that aren't left out
function sent(makeProposal: ReturnType<typeof fakeClient>["makeProposal"]) {
    const action = makeProposal.mock.lastCall?.[1].action;
    if (action?.kind !== "execute_generic_nervous_system_function") throw new Error("not sent");
    const { Principal, Text, Nat32, Nat64, Opt, Record } = IDL;
    const types: Record<string, IDL.Type> = {
        "7000": Record({
            ledger_canister_id: Principal,
            payer: Opt(Principal),
            info_url: Text,
            transaction_url_format: Text,
        }),
        "7001": Record({
            ledger_canister_id: Principal,
            name: Opt(Text),
            symbol: Opt(Text),
            info_url: Opt(Text),
            transaction_url_format: Opt(Text),
        }),
        "1012": Record({
            submitted_by: Principal,
            name: Text,
            url: Text,
            logo: Text,
            canister_id: Principal,
            chit_reward: Nat32,
            max_awards: Nat32,
            expires: Nat64,
        }),
    };
    const functionId = action.functionId.toString();
    const [args] = IDL.decode([types[functionId]], action.payload);
    return { functionId, args: JSON.parse(JSON.stringify(args, asText)) };
}

const asText = (_: string, v: unknown) => (typeof v === "bigint" ? v.toString() : v);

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
        f.verification?.select(groupMatch);

        expect(f.valid).toBe(true);
        expect((await f.submit()).kind).toBe("submitted");
        expect(makeProposal).toHaveBeenCalledTimes(1);
    });

    // #11199 invariant 12: publishing or removing a bot runs that function, and gives it the bot's id and
    // nothing else. With no bot chosen for that type, nothing is approved or submitted.
    test.each([
        ["publish_bot", 1015n],
        ["remove_bot", 1014n],
    ] as const)("a proposal to %s carries exactly the bot chosen", async (type, functionId) => {
        const { client, makeProposal } = fakeClient();
        const f = form(client);
        f.type = type === "publish_bot" ? "remove_bot" : "publish_bot";
        f.next();
        f.selectedBot = { ...emptyBotInstance(USER), id: "aaaaa-aa" };
        f.type = type;
        expect(f.valid).toBe(false);
        expect((await f.submit()).kind).toBe("invalid");
        expect(makeProposal).not.toHaveBeenCalled();

        f.selectedBot = { ...emptyBotInstance(USER), id: TOKEN_LEDGER };
        expect((await f.submit()).kind).toBe("submitted");
        expect(makeProposal.mock.lastCall?.slice(1)).toEqual([
            {
                title: "Title",
                url: undefined,
                summary: "Summary",
                action: {
                    kind: "execute_generic_nervous_system_function",
                    functionId,
                    payload: new Uint8Array(
                        IDL.encode(
                            [IDL.Record({ bot_id: IDL.Principal })],
                            [{ bot_id: Principal.fromText(TOKEN_LEDGER) }],
                        ),
                    ),
                },
            },
            undefined,
        ]);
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
        fillToken(f);

        expect(f.step).toBe("action");
        // it says so, and the PIN is asked for all of it
        expect(f.paymentMessage?.params).toEqual({ cost: "500.001", chat: "CHAT" });
        expect(f.approved).toBe("504.004");
        expect(f.valid).toBe(false);
        expect((await f.submit()).kind).toBe("invalid");
        expect(makeProposal).not.toHaveBeenCalled();
    });

    // #11389 invariant 1: the total shown, and the balance needed, covers every transfer and approval
    // fee. Submitting takes the 4 CHAT fee and three transfer fees. A listing is 500 CHAT, burnt for no
    // fee, and an approval's fee. An achievement is its CHAT, the fee to transfer it and an approval's.
    test("a wallet needs the total shown, every approval's fee included, and no more", () => {
        const needs = (type: ProposalForm["type"], total: bigint, shown: string) => {
            const f = form(fakeClient().client);
            f.type = type;
            f.next();
            fillToken(f);
            fillAchievement(f);
            expect(f.approved).toBe(shown);
            cryptoBalanceStore.setBalance(LEDGER_CANISTER_CHAT, total);
            expect(f.valid).toBe(true);
            cryptoBalanceStore.setBalance(LEDGER_CANISTER_CHAT, total - 1n);
            expect(f.valid).toBe(false);
            return f;
        };
        needs("motion", 400_300_000n, "4.003");
        needs("add_token", 50_400_400_000n, "504.004");
        const f = needs("register_external_achievement", 36_400_500_000n, "364.005");
        expect(f.paymentMessage?.params).toEqual({ cost: "360.002", chat: "CHAT" });
    });

    // Invariant: the payment a proposal's execution takes reaches the client, so it gets approved
    test("a token listing and an achievement pass their execution payment on, an update doesn't", async () => {
        // The payloads name the user as the payer
        currentUserStore.set({ ...anonymousUser(), userId: USER });
        const { client, makeProposal } = fakeClient();
        const f = form(client);
        f.next();

        f.type = "add_token";
        fillToken(f);
        await f.submit();
        f.type = "update_token";
        fillToken(f);
        await f.submit();
        f.type = "register_external_achievement";
        fillAchievement(f);
        await f.submit();

        expect(makeProposal.mock.calls.map((call) => call[2])).toEqual([
            { kind: "token_listing" },
            undefined,
            { kind: "achievement", chitReward: 6000, maxAwards: 300 },
        ]);
    });

    // #11199 invariant 6
    test("a token's or an achievement's proposal carries exactly what was typed", async () => {
        vi.useFakeTimers({ now: 1_000 });
        currentUserStore.set({ ...anonymousUser(), userId: USER });
        const { client, makeProposal } = fakeClient();
        const f = form(client);
        f.next();
        const ledger = { __principal__: TOKEN_LEDGER };

        f.type = "add_token";
        fillToken(f);
        await f.submit();
        expect(sent(makeProposal)).toEqual({
            functionId: "7000",
            args: {
                ledger_canister_id: ledger,
                payer: [{ __principal__: USER }],
                info_url: "https://token.com/info",
                transaction_url_format: "https://token.com/{transaction_index}",
            },
        });

        // what's left empty stays as the token has it
        f.type = "update_token";
        f.tokenLedgerCanisterId = TOKEN_LEDGER;
        f.tokenInfoUrl = "https://token.com/new";
        await f.submit();
        expect(sent(makeProposal)).toEqual({
            functionId: "7001",
            args: {
                ledger_canister_id: ledger,
                name: [],
                symbol: [],
                info_url: ["https://token.com/new"],
                transaction_url_format: [],
            },
        });

        f.type = "register_external_achievement";
        fillAchievement(f);
        f.achievementExpiry = 604_800_000n;
        f.achievementLogo = "data:image/png;base64,AA==";
        await f.submit();
        expect(sent(makeProposal)).toEqual({
            functionId: "1012",
            args: {
                submitted_by: { __principal__: USER },
                name: "Achievement",
                url: "https://myapp.xyz/register",
                logo: "data:image/png;base64,AA==",
                canister_id: ledger,
                chit_reward: 6000,
                max_awards: 300,
                expires: "604801000",
            },
        });
    });

    // #11199 invariant 7
    test("a field that can't be used keeps the proposal from being submitted", async () => {
        currentUserStore.set({ ...anonymousUser(), userId: USER });
        const { client, makeProposal } = fakeClient();
        const refused = async (type: ProposalForm["type"], spoil: (f: ProposalForm) => void) => {
            const f = form(client);
            // so that it isn't the wallet that keeps it back
            cryptoBalanceStore.setBalance(LEDGER_CANISTER_CHAT, 10n ** 18n);
            f.type = type;
            f.next();
            fillToken(f);
            fillAchievement(f);
            expect(f.primaryEnabled).toBe(true);
            spoil(f);
            expect(f.primaryEnabled).toBe(false);
            expect((await f.submit()).kind).toBe("invalid");
        };
        await refused("add_token", (f) => (f.tokenLedgerCanisterId = "not-a-canister"));
        await refused("add_token", (f) => (f.tokenInfoUrl = ""));
        await refused("update_token", (f) => (f.tokenInfoUrl = f.tokenTransactionUrlFormat = ""));
        const achievement = "register_external_achievement";
        await refused(achievement, (f) => (f.awardingAchievementCanisterId = "not-a-canister"));
        await refused(achievement, (f) => (f.chitRewardText = "5000.5"));
        await refused(achievement, (f) => (f.maxAwardsText = "199"));
        // #11199 invariant 11: it could expire before the vote on it ends
        await refused(achievement, (f) => (f.achievementExpiry = 604_799_999n));
        // together more CHIT than the user index's 32 bits hold
        await refused(achievement, (f) => (f.maxAwardsText = "715828"));
        expect(makeProposal).not.toHaveBeenCalled();
    });

    // #11199 invariant 8
    test("changing the type starts its fields empty, and keeps the title and summary", () => {
        const f = form(fakeClient().client);
        f.type = "add_token";
        f.next();
        fillToken(f);
        f.type = "update_token";
        expect([f.tokenLedgerCanisterId, f.tokenInfoUrl, f.valid]).toEqual(["", "", false]);

        f.type = "transfer_sns_funds";
        f.transfer.recipientOwner = TOKEN_LEDGER;
        f.transfer.amountText = "5";
        expect(f.valid).toBe(true);
        f.type = "motion";
        f.type = "transfer_sns_funds";
        expect([f.transfer.recipientOwner, f.transfer.amountText, f.valid]).toEqual([
            "",
            "",
            false,
        ]);

        f.type = "set_group_verification";
        f.verification?.select(groupMatch);
        expect(f.valid).toBe(true);
        f.type = "revoke_group_verification";
        expect([f.verification?.selected, f.valid]).toEqual([undefined, false]);
        expect([f.title, f.summary]).toEqual(["Title", "Summary"]);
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
        f.verification?.select(groupMatch);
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
