import {
    i18nKey,
    pinNumberFailureFromError,
    type WithdrawBtcResponse,
    type WithdrawCryptocurrencyResponse,
    type WithdrawOutcome,
    type WithdrawSolResponse,
} from "@shared";

export function withdrawFailed(symbol: string): WithdrawOutcome {
    return { kind: "failed", message: i18nKey("cryptoAccount.sendFailed", { symbol }) };
}

export function withdrawResult(
    resp: WithdrawCryptocurrencyResponse | WithdrawBtcResponse | WithdrawSolResponse,
    symbol: string,
): WithdrawOutcome {
    switch (resp.kind) {
        case "completed":
            return { kind: "sent", blockIndex: resp.blockIndex };
        case "success":
            return { kind: "sent" };
        case "error":
            return pinNumberFailureFromError(resp) !== undefined
                ? { kind: "pin_failed" }
                : withdrawFailed(symbol);
        case "failed":
        case "offline":
            return withdrawFailed(symbol);
        default:
            return resp satisfies never;
    }
}
