import {
    i18nKey,
    type MakeProposalOutcome,
    type NervousSystemDetails,
    type ProposalExecutionPayment,
    type SubmitProposalResponse,
} from "@shared";

// 500 CHAT, which is burnt, so its transfer takes no fee, plus the fee for approving it
export const TOKEN_LISTING_FEE = 50_000_100_000n;
// 1/5000th of a CHAT
export const CHAT_FEE_PER_CHIT_AWARD = 20_000n;
// The ProposalsBot pulls the proposal's fee as soon as it is submitted, but a token's listing fee or
// an achievement's CHAT is only pulled once the proposal is executed, after a vote of up to 6 days (4,
// extended by up to 2 if the result changes near the end)
export const PROPOSAL_EXECUTION_WINDOW = BigInt(1000 * 60 * 60 * 24 * 7);

// What the ProposalsBot is approved to take when the proposal is submitted
export function proposalFee({ proposalRejectionFee, token }: NervousSystemDetails): bigint {
    return proposalRejectionFee + 2n * token.transferFee;
}

// What the user needs in their wallet to submit a proposal, before any payment its execution takes: what
// the ProposalsBot is approved to take, and the fee for approving it
export function proposalFundsRequired({
    proposalRejectionFee,
    token,
}: NervousSystemDetails): bigint {
    return proposalRejectionFee + 3n * token.transferFee;
}

// What the canister that takes the payment for a proposal's execution is approved to take
export function executionPaymentAmount(
    payment: ProposalExecutionPayment | undefined,
    transferFee: bigint,
): bigint {
    switch (payment?.kind) {
        case undefined:
            return 0n;
        case "token_listing":
            return TOKEN_LISTING_FEE;
        case "achievement":
            return (
                BigInt(payment.chitReward * payment.maxAwards) * CHAT_FEE_PER_CHIT_AWARD +
                transferFee
            );
    }
}

// What the user needs in their wallet for a proposal's execution, on top of what submitting it takes:
// the payment, and the fee for approving it, which TOKEN_LISTING_FEE has in it
export function executionFundsRequired(
    payment: ProposalExecutionPayment | undefined,
    transferFee: bigint,
): bigint {
    const amount = executionPaymentAmount(payment, transferFee);
    return payment?.kind === "achievement" ? amount + transferFee : amount;
}

export function proposalFailed(): MakeProposalOutcome {
    return { kind: "failed", message: i18nKey("proposal.maker.unexpectedError") };
}

// The proposal may or may not have been made, and its fee taken, so the user is told to look for it
export function proposalUnconfirmed(): MakeProposalOutcome {
    return { kind: "unconfirmed", message: i18nKey("proposal.maker.unconfirmed") };
}

// The ProposalsBot's internal errors which mean for certain that the proposal wasn't made: it failed
// before taking the fee, or the SNS refused the proposal and the bot is refunding the fee. After any
// other (its call to the ledger failed, or the SNS gave no answer) the fee may have been taken. The
// bot only gives these as text, so one that isn't recognised counts as unconfirmed.
const NOT_MADE_ERRORS = ["Failed to lookup user", "GovernanceError"];

// The ledger has already taken this very payment, so an earlier run of the same request made it
const DUPLICATE_PAYMENT_ERROR = "Transfer failed. Duplicate";

export function submitProposalResult(resp: SubmitProposalResponse): MakeProposalOutcome {
    switch (resp.kind) {
        case "success":
        case "retrying": // the fee has been taken, and the bot keeps trying until the SNS answers
            return { kind: "submitted" };
        case "internal_error":
            return NOT_MADE_ERRORS.some((e) => resp.error?.startsWith(e))
                ? proposalFailed()
                : proposalUnconfirmed();
        case "transfer_failed":
            return resp.error?.startsWith(DUPLICATE_PAYMENT_ERROR)
                ? proposalUnconfirmed()
                : proposalFailed();
        case "user_suspended":
        case "governance_canister_not_supported":
        case "insufficient_payment":
        case "offline":
            return proposalFailed();
        default:
            return resp satisfies never;
    }
}
