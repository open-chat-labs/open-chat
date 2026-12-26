// All the state and logic for making a proposal to an SNS, so that the components in both trees can be
// as purely presentational as possible. It returns outcomes; each tree shows them.

import {
    cryptoBalanceStore,
    currentUserIdStore,
    currentUserStore,
    executionFundsRequired,
    formatTokens,
    pinNumberFailureStore,
    PROPOSAL_EXECUTION_WINDOW,
    proposalFundsRequired,
    routeForChatIdentifier,
    type CandidateProposalAction,
    type MakeProposalOutcome,
    type MultiUserChat,
    type NervousSystemDetails,
    type OpenChat,
    type ProposalExecutionPayment,
    type ResourceKey,
} from "@client";
import { isPrincipalValid, isUrl, random32, type ExternalBot } from "@shared";
import { i18nKey } from "@src/i18n/i18n";
import { FIELDLESS_PROPOSAL_TYPES, type ProposalType } from "@src/utils/proposalTypes";
import { reactiveValue } from "@src/utils/reactiveValue";
import {
    createAddTokenPayload,
    createPublishExternalBotPayload,
    createRegisterExternalAchievementPayload,
    createUpdateTokenPayload,
} from "@src/utils/sns";
import { TransferSnsFundsForm } from "./transferSnsFunds.svelte";
import { isVerificationType, VerificationForm } from "./verification.svelte";

export const MIN_TITLE_LENGTH = 3;
export const MAX_TITLE_LENGTH = 120;
export const MAX_URL_LENGTH = 2000;
export const MIN_SUMMARY_LENGTH = 3;
export const MAX_SUMMARY_LENGTH = 10000;
export const MIN_ACHIEVEMENT_NAME_LENGTH = 3;
export const MAX_ACHIEVEMENT_NAME_LENGTH = 45;
export const MAX_ACHIEVEMENT_URL_LENGTH = 100;
export const MAX_ACHIEVEMENT_LOGO_LENGTH = 50000;
export const MIN_CHIT_REWARD = 5000;
export const MAX_CHIT_REWARD = 99_999;
export const MIN_AWARDS = 200;
// The user index multiplies the reward by the awards as 32 bit numbers
export const MAX_CHIT_BUDGET = 2 ** 32 - 1;
export const MAX_TOKEN_INFO_URL_LENGTH = 100;
export const MAX_TRANSACTION_URL_FORMAT_LENGTH = 200;
export const CANISTER_ID_LENGTH = 27;
// A press this soon after the warning about paying twice is part of the press that brought it up
export const RESUBMIT_PAUSE_MS = 1000;
const ONE_MONTH = 1000 * 60 * 60 * 24 * 30;

// A whole number typed out in digits, or NaN
function wholeNumber(text: string): number {
    return /^\d+$/.test(text.trim()) ? Number(text) : NaN;
}

const balances = reactiveValue(cryptoBalanceStore);

/**
 * The step the form is at: `loading` while the balance is first checked, `deposit` while the user
 * can't afford the proposal, `details` for the title and summary, and `action` for the fields of the
 * proposal's type.
 */
export type ProposalStep = "loading" | "deposit" | "details" | "action";

// A form for a proposal type with fields of its own, which builds that type's action
export type ProposalSubForm = { convertAction(): CandidateProposalAction | undefined };

// The governance canisters a proposal may have been made and paid for without this page knowing: a
// submission still on its way, or one whose outcome was never known. Kept here so that closing the
// form and opening it again still warns before paying again. Nothing renders it
export const proposalsInDoubt = new Set<string>();

export class ProposalForm {
    #client: OpenChat;
    #chat: MultiUserChat;
    #nervousSystem: NervousSystemDetails;

    #type = $state<ProposalType>();
    title = $state("");
    url = $state("");
    summary = $state("");
    achievementName = $state("");
    achievementUrl = $state("");
    achievementLogo = $state("");
    awardingAchievementCanisterId = $state("");
    chitRewardText = $state(String(MIN_CHIT_REWARD));
    maxAwardsText = $state(String(MIN_AWARDS));
    achievementExpiry = $state(BigInt(ONE_MONTH));
    achievementExpiryValid = $state(true);
    tokenLedgerCanisterId = $state("");
    tokenInfoUrl = $state("");
    tokenTransactionUrlFormat = $state("");
    selectedBot = $state<ExternalBot>();
    #transfer = $state.raw() as TransferSnsFundsForm;
    #verification = $state.raw<VerificationForm>();
    // The form for the fields of the proposal's type, when it has its own, and whether it is valid
    subForm = $state.raw<ProposalSubForm>();
    subFormValid = $state(false);

    #step = $state<ProposalStep>("loading");
    #busy = $state(true);
    #refreshingBalance = $state(false);
    #balanceRefreshFailed = $state(false);
    #error = $state<ResourceKey>();
    // An earlier submission may have been made and paid for (`ask`), so submitting again first warns
    // that it may pay twice (`warned`)
    #resubmit = $state<{ kind: "allowed" } | { kind: "ask" } | { kind: "warned"; at: number }>({
        kind: "allowed",
    });

    #token = $derived.by(() => this.#nervousSystem.token);
    #balance = $derived.by(() => balances().get(this.#token.ledger) ?? 0n);
    #fundsRequired = $derived.by(() => proposalFundsRequired(this.#nervousSystem));
    #chitReward = $derived(wholeNumber(this.chitRewardText));
    #maxAwards = $derived(wholeNumber(this.maxAwardsText));
    // Nothing until the reward and awards are ones it can be worked out from
    #executionPayment = $derived.by<ProposalExecutionPayment | undefined>(() => {
        switch (this.type) {
            case "add_token":
                return { kind: "token_listing" };
            case "register_external_achievement":
                return this.chitRewardValid && this.maxAwardsValid
                    ? {
                          kind: "achievement",
                          chitReward: this.#chitReward,
                          maxAwards: this.#maxAwards,
                      }
                    : undefined;
        }
    });
    #insufficientFunds = $derived(this.#balance < this.#fundsRequired);
    #fundsNeeded = $derived.by(
        () =>
            this.#fundsRequired +
            executionFundsRequired(this.#executionPayment, this.#token.transferFee),
    );
    #insufficientFundsForPayment = $derived(this.#balance < this.#fundsNeeded);
    #titleValid = $derived(
        this.title.length >= MIN_TITLE_LENGTH && this.title.length <= MAX_TITLE_LENGTH,
    );
    #urlValid = $derived(this.url.length <= MAX_URL_LENGTH);
    #summaryValid = $derived(
        this.summary.length >= MIN_SUMMARY_LENGTH && this.summary.length <= MAX_SUMMARY_LENGTH,
    );
    #achievementNameValid = $derived(
        this.achievementName.length >= MIN_ACHIEVEMENT_NAME_LENGTH &&
            this.achievementName.length <= MAX_ACHIEVEMENT_NAME_LENGTH,
    );
    #logoValid = $derived(
        this.achievementLogo.length === 0 ||
            (this.achievementLogo.length <= MAX_ACHIEVEMENT_LOGO_LENGTH &&
                isUrl(this.achievementLogo)),
    );
    #tokenFieldsValid = $derived(
        isPrincipalValid(this.tokenLedgerCanisterId) &&
            this.tokenInfoUrl.length <= MAX_TOKEN_INFO_URL_LENGTH &&
            this.tokenTransactionUrlFormat.length <= MAX_TRANSACTION_URL_FORMAT_LENGTH,
    );
    #actionValid = $derived.by(() => {
        switch (this.type) {
            case undefined:
                return false;
            case "motion":
            case "advance_sns_target_version":
                return true;
            case "publish_bot":
                return this.selectedBot !== undefined;
            case "transfer_sns_funds":
                return this.#transfer.valid;
            case "remove_bot":
                return this.subFormValid;
            case "set_community_verification":
            case "set_group_verification":
            case "revoke_community_verification":
            case "revoke_group_verification":
                return this.#verification?.valid ?? false;
            case "register_external_achievement":
                return (
                    this.#achievementNameValid &&
                    this.chitRewardValid &&
                    this.maxAwardsValid &&
                    this.achievementExpiryValid &&
                    // else it could expire before the vote on it ends, its CHAT already spent
                    this.achievementExpiry >= PROPOSAL_EXECUTION_WINDOW &&
                    this.#logoValid &&
                    this.achievementUrl.length > 0 &&
                    this.achievementUrl.length <= MAX_ACHIEVEMENT_URL_LENGTH &&
                    isPrincipalValid(this.awardingAchievementCanisterId)
                );
            case "add_token":
                return (
                    this.#tokenFieldsValid &&
                    this.tokenInfoUrl.length > 0 &&
                    this.tokenTransactionUrlFormat.length > 0
                );
            case "update_token":
                // one left empty isn't changed, so there has to be something that is
                return (
                    this.#tokenFieldsValid &&
                    (this.tokenInfoUrl.length > 0 || this.tokenTransactionUrlFormat.length > 0)
                );
        }
    });
    #valid = $derived(
        !this.#insufficientFunds &&
            !this.#insufficientFundsForPayment &&
            this.#titleValid &&
            this.#urlValid &&
            this.#summaryValid &&
            this.#actionValid,
    );
    // Motions and target version advances have no fields of their own, so are submitted from the
    // details step
    #canSubmit = $derived(
        this.#step === "action" ||
            (this.#step === "details" &&
                this.type !== undefined &&
                FIELDLESS_PROPOSAL_TYPES.includes(this.type)),
    );

    constructor(client: OpenChat, chat: MultiUserChat, nervousSystem: NervousSystemDetails) {
        this.#client = client;
        this.#chat = chat;
        this.#nervousSystem = nervousSystem;
        this.#transfer = new TransferSnsFundsForm(nervousSystem.token);
        if (proposalsInDoubt.has(nervousSystem.governanceCanisterId)) {
            this.#resubmit = { kind: "ask" };
        }
    }

    get type(): ProposalType | undefined {
        return this.#type;
    }

    // Each type starts with its fields empty, so nothing written for one goes into another's proposal
    set type(type: ProposalType | undefined) {
        if (type === this.#type) return;
        this.#type = type;
        this.#transfer = new TransferSnsFundsForm(this.#token);
        this.#verification = isVerificationType(type) ? new VerificationForm(type) : undefined;
        this.achievementName = "";
        this.achievementUrl = "";
        this.achievementLogo = "";
        this.awardingAchievementCanisterId = "";
        this.chitRewardText = String(MIN_CHIT_REWARD);
        this.maxAwardsText = String(MIN_AWARDS);
        this.achievementExpiry = BigInt(ONE_MONTH);
        this.achievementExpiryValid = true;
        this.tokenLedgerCanisterId = "";
        this.tokenInfoUrl = "";
        this.tokenTransactionUrlFormat = "";
        this.selectedBot = undefined;
    }

    // The fields of a transfer of SNS funds
    get transfer(): TransferSnsFundsForm {
        return this.#transfer;
    }

    // The fields of a verification, when that's the type
    get verification(): VerificationForm | undefined {
        return this.#verification;
    }

    get step(): ProposalStep {
        return this.#step;
    }

    get busy(): boolean {
        return this.#busy;
    }

    // The proposal is on its way: its outcome has to be seen, so nothing closes the form
    get submitting(): boolean {
        return this.#busy && this.#step !== "loading";
    }

    get refreshingBalance(): boolean {
        return this.#refreshingBalance;
    }

    get error(): ResourceKey | undefined {
        return this.#error;
    }

    get balance(): bigint {
        return this.#balance;
    }

    get ledger(): string {
        return this.#token.ledger;
    }

    // What submitting the proposal takes from the wallet, as a number of tokens
    get cost(): string {
        return formatTokens(this.#fundsRequired, this.#token.decimals);
    }

    // Tells the user what making a proposal costs
    get costMessage(): ResourceKey {
        return i18nKey("proposal.maker.message", { cost: this.cost, token: this.#token.symbol });
    }

    // Why the balance couldn't be checked, if it couldn't
    get balanceError(): ResourceKey | undefined {
        return this.#balanceRefreshFailed
            ? i18nKey("unableToRefreshAccountBalance", { token: this.#token.symbol })
            : undefined;
    }

    // One or the other, where there is one line for both
    get depositMessage(): ResourceKey {
        return this.balanceError ?? this.costMessage;
    }

    get depositError(): boolean {
        return this.#balanceRefreshFailed || this.#step === "loading" || this.#step === "deposit";
    }

    get valid(): boolean {
        return this.#valid;
    }

    get canSubmit(): boolean {
        return this.#canSubmit;
    }

    // Nothing else can be done until the balance is checked again
    get needsRefresh(): boolean {
        return this.#step === "deposit" || (this.#step === "loading" && this.#balanceRefreshFailed);
    }

    // The main button: refreshes the balance, goes on to the type's fields, or submits
    get primaryLabel(): ResourceKey {
        if (this.needsRefresh) return i18nKey("refresh");
        if (this.#canSubmit && this.#resubmit.kind === "warned") {
            return i18nKey("proposal.maker.submitAgain");
        }
        return i18nKey(this.#canSubmit ? "submit" : "group.next");
    }

    get primaryEnabled(): boolean {
        if (this.#busy) return false;
        if (this.needsRefresh) return !this.#refreshingBalance;
        return this.type !== undefined && (!this.#canSubmit || this.#valid);
    }

    get titleValid(): boolean {
        return this.#titleValid;
    }

    get urlValid(): boolean {
        return this.#urlValid;
    }

    get summaryValid(): boolean {
        return this.#summaryValid;
    }

    get achievementNameValid(): boolean {
        return this.#achievementNameValid;
    }

    get logoValid(): boolean {
        return this.#logoValid;
    }

    get chitRewardValid(): boolean {
        return this.#chitReward >= MIN_CHIT_REWARD && this.#chitReward <= MAX_CHIT_REWARD;
    }

    get maxAwardsValid(): boolean {
        return this.#maxAwards >= MIN_AWARDS && this.#maxAwards <= this.maxAwardsLimit;
    }

    // The most awards there can be of the reward given
    get maxAwardsLimit(): number {
        return Math.floor(
            MAX_CHIT_BUDGET / (this.chitRewardValid ? this.#chitReward : MIN_CHIT_REWARD),
        );
    }

    // The wallet, once checked, doesn't hold what submitting the proposal takes
    get insufficientFunds(): boolean {
        return this.#step !== "loading" && this.#insufficientFunds;
    }

    // Everything the user approves on submitting the proposal, the payment its execution takes
    // included, as a number of tokens
    get approved(): string {
        return formatTokens(this.#fundsNeeded, this.#token.decimals);
    }

    // At the step for the type's fields, what the proposal's execution takes once it passes, on top of
    // the fee for submitting it
    get paymentMessage(): ResourceKey | undefined {
        const payment = this.#executionPayment;
        if (this.#step !== "action" || payment === undefined) return undefined;
        const { decimals, symbol, transferFee } = this.#token;
        return i18nKey(
            payment.kind === "token_listing"
                ? "proposal.maker.addTokenChatCost"
                : "proposal.maker.achievementChatCost",
            {
                cost: formatTokens(executionFundsRequired(payment, transferFee), decimals),
                chat: symbol,
            },
        );
    }

    get insufficientFundsForPayment(): boolean {
        return this.#insufficientFundsForPayment;
    }

    get canGoBack(): boolean {
        return this.#step === "action" || (this.#step === "details" && this.#insufficientFunds);
    }

    get isVerification(): boolean {
        return this.#verification !== undefined;
    }

    // The label and placeholder for the summary, which is the evidence or the reason for some types
    get summaryLabels(): [ResourceKey, ResourceKey] {
        if (this.isVerification) {
            return [i18nKey("verified.evidenceLabel"), i18nKey("verified.evidencePlaceholder")];
        }
        if (this.type === "remove_bot") {
            return [
                i18nKey("bots.manage.removeReason"),
                i18nKey("bots.manage.removeReasonPlaceholder"),
            ];
        }
        return [i18nKey("proposal.maker.summary"), i18nKey("proposal.maker.enterSummary")];
    }

    // The summary as it will appear on the proposal, with the line the ProposalsBot adds
    get summaryPreview(): string {
        const chatPath = routeForChatIdentifier(
            this.#chat.kind === "group_chat" ? "chats" : "community",
            this.#chat.id,
        );
        const userId = currentUserIdStore.value;
        return `${this.summary}

> Submitted by [@${currentUserStore.value.username}](https://oc.app/user/${userId}) on [OpenChat](https://oc.app${chatPath})`;
    }

    // Checks the wallet's balance. A failure is kept in `balanceError`
    async refreshBalance(): Promise<void> {
        this.balanceRefreshStarted();
        const balance = await this.#client.refreshAccountBalance(this.ledger);
        if (balance === undefined) {
            this.balanceRefreshFailed();
        } else {
            this.balanceRefreshed();
        }
    }

    balanceRefreshStarted() {
        this.#refreshingBalance = true;
    }

    balanceRefreshed() {
        this.#refreshingBalance = false;
        this.#balanceRefreshFailed = false;
        if (this.#step === "loading") {
            this.#step = this.#insufficientFunds ? "deposit" : "details";
            this.#busy = false;
        } else if (this.#step === "deposit" && !this.#insufficientFunds) {
            this.#step = "details";
        }
    }

    balanceRefreshFailed() {
        this.#refreshingBalance = false;
        this.#balanceRefreshFailed = true;
        // so it can be tried again
        if (this.#step === "loading") this.#busy = false;
    }

    // Moves on from the details to the fields of the proposal's type
    next() {
        if (this.#step !== "details") return;
        this.#step = "action";
        // Submit shows where Next was, so a double click mustn't confirm paying again
        if (this.#resubmit.kind === "warned") this.#resubmit = { kind: "ask" };
    }

    back() {
        if (this.#step === "action") {
            this.#step = "details";
        } else if (this.#step === "details" && this.#insufficientFunds) {
            this.#step = "deposit";
        }
    }

    /**
     * Makes the proposal. `invalid` means the form isn't complete, or a proposal is already on its
     * way, so nothing was sent. A failure's message is also kept in `error`, and the form as it was.
     *
     * Once an outcome was `unconfirmed`, the next call only warns in `error` that submitting again may
     * pay twice (`invalid`, as nothing was sent), and the one after that submits. Until a proposal is
     * known to be made, that holds for each attempt: a later one failing says nothing of the first.
     */
    async submit(): Promise<MakeProposalOutcome | { kind: "invalid" }> {
        const action = this.#valid && !this.#busy ? this.#action() : undefined;
        if (action === undefined) return { kind: "invalid" };

        if (this.#resubmit.kind === "ask") {
            this.#resubmit = { kind: "warned", at: Date.now() };
            this.#error = i18nKey("proposal.maker.submitAgainWarning", {
                cost: this.cost,
                token: this.#token.symbol,
            });
            // a PIN refused on the last attempt would show in place of the warning
            pinNumberFailureStore.set(undefined);
            return { kind: "invalid" };
        }
        if (this.#resubmit.kind === "warned") {
            if (Date.now() - this.#resubmit.at < RESUBMIT_PAUSE_MS) return { kind: "invalid" };
            this.#resubmit = { kind: "ask" };
        }

        const governanceCanisterId = this.#nervousSystem.governanceCanisterId;
        const earlierInDoubt = this.#resubmit.kind === "ask";
        proposalsInDoubt.add(governanceCanisterId);
        this.#busy = true;
        this.#error = undefined;
        try {
            const outcome = await this.#client.makeProposal(
                governanceCanisterId,
                {
                    title: this.title,
                    url: this.url === "" ? undefined : this.url,
                    summary: this.summary,
                    action,
                },
                this.#executionPayment,
            );
            if (outcome.kind === "unconfirmed") {
                this.#resubmit = { kind: "ask" };
            } else if (outcome.kind === "submitted" || !earlierInDoubt) {
                proposalsInDoubt.delete(governanceCanisterId);
            }
            if (outcome.kind === "failed" || outcome.kind === "unconfirmed") {
                this.#error = outcome.message;
            }
            return outcome;
        } finally {
            this.#busy = false;
        }
    }

    #action(): CandidateProposalAction | undefined {
        switch (this.type) {
            case undefined:
                return undefined;
            case "motion":
            case "advance_sns_target_version":
                return { kind: this.type };
            case "transfer_sns_funds":
                return this.#transfer.action();
            case "remove_bot":
                return this.subForm?.convertAction();
            case "set_community_verification":
            case "set_group_verification":
            case "revoke_community_verification":
            case "revoke_group_verification":
                return this.#verification?.action();
            case "add_token":
                return {
                    kind: "execute_generic_nervous_system_function",
                    functionId: 7000n,
                    payload: createAddTokenPayload(
                        this.tokenLedgerCanisterId,
                        currentUserIdStore.value,
                        this.tokenInfoUrl,
                        this.tokenTransactionUrlFormat,
                        undefined,
                    ),
                };
            case "update_token":
                return {
                    kind: "execute_generic_nervous_system_function",
                    functionId: 7001n,
                    payload: createUpdateTokenPayload(
                        this.tokenLedgerCanisterId,
                        undefined,
                        undefined,
                        this.tokenInfoUrl,
                        this.tokenTransactionUrlFormat,
                        undefined,
                    ),
                };
            case "register_external_achievement":
                return {
                    kind: "execute_generic_nervous_system_function",
                    functionId: 1012n,
                    payload: createRegisterExternalAchievementPayload(
                        random32(),
                        currentUserIdStore.value,
                        this.achievementName,
                        this.achievementUrl,
                        this.achievementLogo,
                        this.awardingAchievementCanisterId,
                        this.#chitReward,
                        BigInt(Date.now()) + this.achievementExpiry,
                        this.#maxAwards,
                    ),
                };
            case "publish_bot":
                if (this.selectedBot === undefined) return undefined;
                return {
                    kind: "execute_generic_nervous_system_function",
                    functionId: 1015n,
                    payload: createPublishExternalBotPayload(this.selectedBot),
                };
        }
    }
}
