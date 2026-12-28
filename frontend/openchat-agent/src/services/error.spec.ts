import {
    HttpErrorCode,
    ProtocolError,
    RejectError,
    ReplicaRejectCode,
    type RequestId,
    UncertifiedRejectErrorCode,
    type Identity,
} from "@icp-sdk/core/agent";
import {
    CanisterMethodNotFoundError,
    CanisterUnavailableError,
    DestinationInvalidError,
    HttpError,
    InstructionLimitExceededError,
    InvalidDelegationError,
    isCanisterGoneError,
    requiresLogout,
    SessionExpiryError,
} from "@shared";
import { Principal } from "@icp-sdk/core/principal";
import { toCanisterResponseError } from "./error";

// An expired session is the default - only the delegation tests need a live one
const identity = {} as Identity;
const requestId = new Uint8Array([1]) as unknown as RequestId;

function reject(rejectCode: ReplicaRejectCode, message: string, errorCode?: string): Error {
    return RejectError.fromCode(
        new UncertifiedRejectErrorCode(requestId, rejectCode, message, errorCode, undefined),
    );
}

describe("toCanisterResponseError", () => {
    // An anonymous identity has no delegation, so its "expiry" is 0 and every ProtocolError used
    // to classify as an expired session. Now that a session-expiry error logs the user out, that
    // would reload a logged-out visitor on every 503 or clock-skew 400 and loop.
    test("a protocol error for an anonymous identity is not an expired session", () => {
        const anonymous = { getPrincipal: () => Principal.anonymous() } as unknown as Identity;
        const error = toCanisterResponseError(
            ProtocolError.fromCode(new HttpErrorCode(503, "Service Unavailable", [], "")),
            anonymous,
        );
        expect(error).not.toBeInstanceOf(SessionExpiryError);
        expect(error).toBeInstanceOf(HttpError);
    });

    // A query to a deleted group/community canister is rejected with `DestinationInvalid`. It must
    // be mapped to `DestinationInvalidError` so that the retry loop is short-circuited - retrying
    // can never succeed, and 7 retries with exponential backoff blocks the chat from loading.
    test("a rejection from a canister which doesn't exist is not retryable", () => {
        const error = toCanisterResponseError(
            reject(
                ReplicaRejectCode.DestinationInvalid,
                "Canister 4vbct-tqaaa-aaaar-bljfa-cai not found",
                "IC0301",
            ),
            identity,
        );

        expect(error).toBeInstanceOf(DestinationInvalidError);
    });

    test("other rejections remain retryable", () => {
        for (const rejectCode of [
            ReplicaRejectCode.SysFatal,
            ReplicaRejectCode.SysTransient,
            ReplicaRejectCode.CanisterReject,
            ReplicaRejectCode.CanisterError,
        ]) {
            const error = toCanisterResponseError(reject(rejectCode, "rejected"), identity);

            expect(error).toBeInstanceOf(HttpError);
            expect(error).not.toBeInstanceOf(DestinationInvalidError);
        }
    });

    // A frozen or uninstalled canister can't serve the call and won't recover during this request,
    // but its reject code is shared with failures which are worth retrying - so without keying on
    // the IC error code these fall through to the retry loop and stall the caller for ~13s.
    test("a frozen or uninstalled canister is not retryable", () => {
        // Reject codes as the replica actually sends them for these cases
        const frozen = reject(ReplicaRejectCode.SysTransient, "Canister x is frozen.", "IC0207");
        const noWasm = reject(
            ReplicaRejectCode.CanisterError,
            "...contains no Wasm module.",
            "IC0537",
        );

        expect(toCanisterResponseError(frozen, identity)).toBeInstanceOf(CanisterUnavailableError);
        expect(toCanisterResponseError(noWasm, identity)).toBeInstanceOf(CanisterUnavailableError);
    });

    // A canister which hasn't yet been upgraded to a version with a new method rejects calls to it,
    // and will go on doing so for the rest of the request
    test("a canister without the method is not retryable", () => {
        const error = toCanisterResponseError(
            reject(
                ReplicaRejectCode.CanisterError,
                "Canister x has no query method 'search_members'",
                "IC0536",
            ),
            identity,
        );

        expect(error).toBeInstanceOf(CanisterMethodNotFoundError);
        expect(error).not.toBeInstanceOf(DestinationInvalidError);
    });

    // Retrying runs the call over much the same state, so it would only run out again
    test("a call which runs out of instructions is not retryable", () => {
        const error = toCanisterResponseError(
            reject(
                ReplicaRejectCode.CanisterError,
                "Canister x exceeded the limit of 5000000000 instructions for single message execution.",
                "IC0522",
            ),
            identity,
        );

        expect(error).toBeInstanceOf(InstructionLimitExceededError);
        expect((error as HttpError).code).toBe(500);
    });

    // It may come back once topped up or reinstalled, so it must not be reported as a canister
    // which no longer exists - that drives things like the "group moved" lookup
    test("an unavailable canister is not reported as a destination which doesn't exist", () => {
        const frozen = reject(ReplicaRejectCode.SysTransient, "Canister x is frozen.", "IC0207");

        expect(toCanisterResponseError(frozen, identity)).not.toBeInstanceOf(
            DestinationInvalidError,
        );
    });

    test("other failures sharing those reject codes remain retryable", () => {
        const trapped = reject(ReplicaRejectCode.CanisterError, "trapped", "IC0502");
        const transient = reject(ReplicaRejectCode.SysTransient, "try again");

        for (const error of [trapped, transient]) {
            const mapped = toCanisterResponseError(error, identity);

            expect(mapped).toBeInstanceOf(HttpError);
            expect(mapped).not.toBeInstanceOf(CanisterUnavailableError);
        }
    });

    // Downstream code (eg. the dead-ledger check) only sees the mapped error, so the IC error code
    // has to survive the mapping rather than being re-parsed out of the message
    test("the IC error code of a rejection is carried onto the mapped error", () => {
        const error = toCanisterResponseError(
            reject(ReplicaRejectCode.SysTransient, "Canister x is frozen.", "IC0207"),
            identity,
        );

        expect((error as HttpError).rejectErrorCode).toBe("IC0207");
    });

    test("a failure which carries no IC error code leaves it undefined", () => {
        const error = toCanisterResponseError(new Error("something else went wrong"), identity);

        expect((error as HttpError).rejectErrorCode).toBeUndefined();
    });

    describe("invalid delegation", () => {
        // A session which has not expired, so the session-expiry branch doesn't swallow the case
        const liveSession = {
            getDelegation: () => ({
                delegations: [
                    { delegation: { expiration: BigInt(Date.now() + 60_000) * BigInt(1_000_000) } },
                ],
            }),
        } as unknown as Identity;

        function httpFailure(bodyText: string): Error {
            return ProtocolError.fromCode(new HttpErrorCode(400, "Bad Request", [], bodyText));
        }

        test("is recognised from the response body", () => {
            const error = toCanisterResponseError(
                httpFailure("Invalid delegation: signature could not be verified"),
                liveSession,
            );

            expect(error).toBeInstanceOf(InvalidDelegationError);
        });

        test("one that has run out is recognised too", () => {
            const error = toCanisterResponseError(
                httpFailure(
                    "Invalid delegation expiry: Specified sender delegation has expired:\nProvided expiry:    2026-12-28 12:00:00 UTC\nLocal replica time: 2026-12-28 12:01:00 UTC",
                ),
                liveSession,
            );

            expect(error).toBeInstanceOf(InvalidDelegationError);
        });

        // Internet Identity's delegations last minutes and are renewed from a session. A device
        // whose clock runs slow goes on signing with one after it has run out, and signing the
        // user out for that would do so every few minutes.
        describe("for an identity renewed from a session", () => {
            function renewing(sessionGone = false) {
                return {
                    sessionExpiresAtMs: Date.now() + 86_400_000,
                    sessionGone,
                    delegationRefused: vi.fn(),
                };
            }

            test("a refused delegation is replaced, and the request can be made again", () => {
                const identity = renewing();

                const error = toCanisterResponseError(
                    httpFailure(
                        "Invalid delegation expiry: Specified sender delegation has expired",
                    ),
                    identity as unknown as Identity,
                );

                expect(identity.delegationRefused).toHaveBeenCalledOnce();
                expect(error).toBeInstanceOf(HttpError);
                expect(requiresLogout(error)).toBe(false);
            });

            test("an unrelated failure leaves its delegation alone", () => {
                const identity = renewing();

                const error = toCanisterResponseError(
                    httpFailure("Malformed request"),
                    identity as unknown as Identity,
                );

                expect(identity.delegationRefused).not.toHaveBeenCalled();
                expect(requiresLogout(error)).toBe(false);
            });

            test("a session that has run out signs out", () => {
                const identity = { ...renewing(), sessionExpiresAtMs: Date.now() - 1000 };

                const error = toCanisterResponseError(
                    httpFailure("Invalid delegation expiry"),
                    identity as unknown as Identity,
                );

                expect(error).toBeInstanceOf(SessionExpiryError);
            });

            test("a session that is over signs out, whatever the request failed with", () => {
                const error = toCanisterResponseError(
                    new Error("The session behind this identity no longer exists"),
                    renewing(true) as unknown as Identity,
                );

                expect(error).toBeInstanceOf(SessionExpiryError);
                expect(requiresLogout(error)).toBe(true);
            });
        });

        test("is not inferred from an unrelated 400", () => {
            const error = toCanisterResponseError(httpFailure("Malformed request"), liveSession);

            expect(error).toBeInstanceOf(HttpError);
            expect(error).not.toBeInstanceOf(InvalidDelegationError);
        });
    });
});

// A deleted group's or community's canister is left uninstalled, but may once have been deleted
describe("isCanisterGoneError", () => {
    test("a canister which has been deleted or uninstalled is gone", () => {
        const deleted = reject(
            ReplicaRejectCode.DestinationInvalid,
            "Canister x not found",
            "IC0301",
        );
        const noWasm = reject(
            ReplicaRejectCode.CanisterError,
            "...contains no Wasm module.",
            "IC0537",
        );

        expect(isCanisterGoneError(toCanisterResponseError(deleted, identity))).toBe(true);
        expect(isCanisterGoneError(toCanisterResponseError(noWasm, identity))).toBe(true);
    });

    // A frozen canister comes back once it is topped up, and a stopped one once it is started
    test("a canister which is frozen or stopped is not gone", () => {
        const frozen = reject(ReplicaRejectCode.SysTransient, "Canister x is frozen.", "IC0207");
        const stopped = reject(ReplicaRejectCode.CanisterError, "Canister x is stopped", "IC0508");

        expect(isCanisterGoneError(toCanisterResponseError(frozen, identity))).toBe(false);
        expect(isCanisterGoneError(toCanisterResponseError(stopped, identity))).toBe(false);
    });
});
