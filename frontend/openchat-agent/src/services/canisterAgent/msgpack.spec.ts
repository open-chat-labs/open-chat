import {
    AnonymousIdentity,
    Certificate,
    type HttpAgent,
    type Identity,
    LookupPathStatus,
    polling,
    type RequestId,
    RequestStatusResponseStatus,
} from "@icp-sdk/core/agent";
import { Principal } from "@icp-sdk/core/principal";
import { Type } from "@sinclair/typebox";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { REDACTED, TypeboxValidationError } from "@shared";
import { CommunitySendMessageResponse, UnitResult, UserSetPinNumberArgs } from "../../typebox";
import { serializeToMsgPack } from "../../utils/msgpack";
import { acceptedRequestPolling, SingleCanisterMsgpackAgent } from "./msgpack";

vi.mock("@icp-sdk/core/agent", async (importOriginal) => {
    const original = await importOriginal<typeof import("@icp-sdk/core/agent")>();
    return { ...original, polling: { ...original.polling, pollForResponse: vi.fn() } };
});

// deserializeResponse is the single point where every msgpack canister reply is decoded
// and validated. It is private static, so reach it through the exported subclass.
const deserializeResponse = (
    SingleCanisterMsgpackAgent as unknown as {
        deserializeResponse: (bytes: Uint8Array, validator: unknown) => unknown;
    }
).deserializeResponse;

function replyBytes(value: unknown): Uint8Array {
    // Mimic a reply that is a view into a larger buffer (non-zero byteOffset).
    const packed = serializeToMsgPack(value);
    const buffer = new Uint8Array(packed.length + 8);
    buffer.set(packed, 8);
    return buffer.subarray(8);
}

describe("MsgpackCanisterAgent.deserializeResponse", () => {
    test("decodes and validates a well-formed reply", () => {
        const out = deserializeResponse(
            replyBytes({ Success: { event_index: 1, message_index: 2, timestamp: 3 } }),
            CommunitySendMessageResponse,
        );
        expect(out).toEqual({
            Success: { event_index: 1, message_index: 2, timestamp: BigInt(3) },
        });
    });

    test("a malformed reply still throws TypeboxValidationError", () => {
        const spy = vi.spyOn(console, "error").mockImplementation(() => {});
        try {
            for (const bad of [
                { Success: { event_index: "one", message_index: 2, timestamp: 3 } },
                { Success: { event_index: 1 } },
                { Bogus: null },
                "Success",
                42,
            ]) {
                expect(() =>
                    deserializeResponse(replyBytes(bad), CommunitySendMessageResponse),
                ).toThrow(TypeboxValidationError);
            }
        } finally {
            spy.mockRestore();
        }
    });
});

describe("MsgpackCanisterAgent.executeMsgpackUpdate", () => {
    const requestId = new Uint8Array([1, 2, 3]) as unknown as RequestId;

    class TestAgent extends SingleCanisterMsgpackAgent {
        constructor(agent: HttpAgent) {
            super({} as Identity, agent, "rrkah-fqaaa-aaaaa-aaaaq-cai", "test");
        }

        send(onRequestAccepted?: () => void): Promise<unknown> {
            return this.update(
                "send_message",
                {},
                (resp) => resp,
                Type.Object({}),
                CommunitySendMessageResponse,
                onRequestAccepted,
            );
        }
    }

    function agentReturning(status: number, body: unknown): HttpAgent {
        return {
            rootKey: new Uint8Array(),
            call: vi.fn().mockResolvedValue({ requestId, response: { status, body } }),
        } as unknown as HttpAgent;
    }

    function certificateWith(entries: Record<string, string>): Certificate {
        return {
            lookup_path: (path: (string | Uint8Array)[]) => {
                const key = path[path.length - 1] as string;
                const value = entries[key];
                return value === undefined
                    ? { status: LookupPathStatus.Absent }
                    : {
                          status: LookupPathStatus.Found,
                          value: Uint8Array.from(new TextEncoder().encode(value)),
                      };
            },
        } as unknown as Certificate;
    }

    beforeEach(() => {
        vi.spyOn(console, "log").mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.mocked(polling.pollForResponse).mockReset();
    });

    // Invariant 1 (#9703): a v4 sync-call response whose certificate has no status for the
    // request resolves through polling instead of throwing.
    test("a v4 certificate with no status for the request falls back to polling", async () => {
        vi.spyOn(Certificate, "create").mockResolvedValue(certificateWith({}));
        vi.mocked(polling.pollForResponse).mockResolvedValue({
            reply: serializeToMsgPack({
                Success: { event_index: 1, message_index: 2, timestamp: 3 },
            }),
        } as Awaited<ReturnType<typeof polling.pollForResponse>>);

        const agent = agentReturning(200, { certificate: new Uint8Array() });
        const out = await new TestAgent(agent).send();

        expect(out).toEqual({
            Success: { event_index: 1, message_index: 2, timestamp: BigInt(3) },
        });
        expect(polling.pollForResponse).toHaveBeenCalledTimes(1);
        // at the SDK's own pace
        expect(vi.mocked(polling.pollForResponse).mock.calls[0][3]).toBeUndefined();
    });

    // A message being sent: the caller hears that the IC has the request, then its answer, which
    // is asked for sooner than the SDK would
    test("a request whose acceptance the caller is told of is polled at its own pace", async () => {
        const told: string[] = [];
        vi.mocked(polling.pollForResponse).mockImplementation(async () => {
            told.push("polled");
            return {
                reply: serializeToMsgPack({
                    Success: { event_index: 1, message_index: 2, timestamp: 3 },
                }),
            } as Awaited<ReturnType<typeof polling.pollForResponse>>;
        });

        const agent = agentReturning(202, undefined);
        const out = await new TestAgent(agent).send(() => told.push("accepted"));

        expect(out).toEqual({
            Success: { event_index: 1, message_index: 2, timestamp: BigInt(3) },
        });
        expect(told).toEqual(["accepted", "polled"]);
        // sent without waiting for the answer, or the acceptance would come with it
        expect(vi.mocked(agent.call).mock.calls[0][1].callSync).toBe(false);
        expect(vi.mocked(polling.pollForResponse).mock.calls[0][3]?.strategy).toBeTypeOf(
            "function",
        );
    });

    // Invariant 2 (#9703): an update response no branch handles throws an error whose message
    // names the HTTP status and the certificate status.
    test("an unhandled v4 status names the HTTP and certificate status", async () => {
        vi.spyOn(Certificate, "create").mockResolvedValue(
            certificateWith({ status: "processing" }),
        );

        const agent = agentReturning(200, { certificate: new Uint8Array() });

        await expect(new TestAgent(agent).send()).rejects.toThrow(
            /HTTP status: 200\. Certificate status: processing/,
        );
        expect(polling.pollForResponse).not.toHaveBeenCalled();
    });

    test("a v4 reply with no reply data names the certificate status", async () => {
        vi.spyOn(Certificate, "create").mockResolvedValue(certificateWith({ status: "replied" }));

        const agent = agentReturning(200, { certificate: new Uint8Array() });

        await expect(new TestAgent(agent).send()).rejects.toThrow(
            /HTTP status: 200\. Certificate status: replied without a reply/,
        );
    });

    test("a 200 with neither a v4 nor a v2 body says so", async () => {
        const agent = agentReturning(200, null);

        await expect(new TestAgent(agent).send()).rejects.toThrow(
            /HTTP status: 200\. Certificate status: no v4 body/,
        );
    });
});

// A user canister client whose every call fails before reaching the IC
class FailingUserAgent extends SingleCanisterMsgpackAgent {
    constructor() {
        const agent = {
            call: () => Promise.reject(new Error("call failed")),
        } as unknown as HttpAgent;
        super(new AnonymousIdentity(), agent, "rrkah-fqaaa-aaaaa-aaaaq-cai", "User");
    }

    setPinNumber(args: unknown): Promise<unknown> {
        return this.update(
            "set_pin_number",
            args as UserSetPinNumberArgs,
            (resp) => resp,
            UserSetPinNumberArgs,
            UnitResult,
        );
    }
}

describe("acceptedRequestPolling", () => {
    const canisterId = Principal.fromText("rrkah-fqaaa-aaaaa-aaaaq-cai");
    const requestId = new Uint8Array([1, 2, 3]) as unknown as RequestId;

    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    // When a strategy asks again, in ms after it was made, where each asking takes `roundTrip`
    async function askTimes(
        strategy: polling.PollStrategy,
        count: number,
        roundTrip = 0,
    ): Promise<number[]> {
        const start = Date.now();
        const times: number[] = [];
        for (let i = 0; i < count; i++) {
            await vi.advanceTimersByTimeAsync(roundTrip);
            const waited = strategy(canisterId, requestId, RequestStatusResponseStatus.Processing);
            await vi.runAllTimersAsync();
            await waited;
            times.push(Date.now() - start);
        }
        return times;
    }

    test("asks every half second for 2 s, then halfway through each of the SDK's waits", async () => {
        const times = await askTimes(acceptedRequestPolling(), 10);

        expect(times.map(Math.round)).toEqual([
            500, 1000, 1500, 2000, 2600, 3200, 3920, 4640, 5504, 6368,
        ]);
    });

    // No answer is seen later than it was: this is what a strategy with gaps of its own, however
    // short, can't promise
    test("asks whenever the SDK's own strategy would, and once more in between", async () => {
        const sdk = await askTimes(polling.defaultStrategy(), 12);
        const ours = await askTimes(acceptedRequestPolling(), 26);

        // the SDK's waits are each cut short by the timer; ours are by the clock
        const asksAt = (time: number) => ours.filter((t) => Math.abs(t - time) <= sdk.length);
        expect(sdk.map((time) => asksAt(time).length)).toEqual(sdk.map(() => 1));
        const between = sdk.map(
            (time, i) =>
                ours.filter((t) => t > (sdk[i - 1] ?? 0) + sdk.length && t < time - sdk.length)
                    .length,
        );
        expect(between).toEqual([3, ...sdk.slice(1).map(() => 1)]);
    });

    // The SDK waits from when it has its answer, so a strategy that did the same but asked more
    // often would fall behind it by the time its extra askings took
    test("the time each asking takes doesn't put the later ones back", async () => {
        const times = await askTimes(acceptedRequestPolling(), 6, 150);

        expect(times).toEqual([500, 1000, 1500, 2000, 2600, 3200]);
    });

    test("asks again at once when an answer took longer than the wait for the next", async () => {
        const times = await askTimes(acceptedRequestPolling(), 3, 700);

        expect(times).toEqual([700, 1400, 2100]);
    });

    test("each request starts from the first wait", async () => {
        const first = acceptedRequestPolling();
        await askTimes(first, 5);

        expect(await askTimes(acceptedRequestPolling(), 1)).toEqual([500]);
    });

    test("gives up after five minutes, as the SDK's own strategy does", async () => {
        const strategy = acceptedRequestPolling();
        await askTimes(strategy, 1);
        vi.setSystemTime(Date.now() + 5 * 60 * 1000);

        const gaveUp = expect(
            strategy(canisterId, requestId, RequestStatusResponseStatus.Processing),
        ).rejects.toThrow(/timed out/);
        await vi.runAllTimersAsync();
        await gaveUp;
    });
});

describe("MsgpackCanisterAgent logging", () => {
    function logged(spy: { mock: { calls: unknown[][] } }): string {
        return spy.mock.calls.map((call) => String(JSON.stringify(call.slice(1)))).join();
    }

    test("a failed update logs its args without the PIN", async () => {
        const spy = vi.spyOn(console, "log").mockImplementation(() => {});
        try {
            await expect(
                new FailingUserAgent().setPinNumber({ new: "5678", verification: { PIN: "1234" } }),
            ).rejects.toThrow();
            expect(spy).toHaveBeenCalledWith(expect.any(Error), {
                new: REDACTED,
                verification: { PIN: REDACTED },
            });
            expect(logged(spy)).not.toMatch(/1234|5678/);
        } finally {
            spy.mockRestore();
        }
    });

    test("args which fail validation are logged without the PIN", async () => {
        const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
        const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
        try {
            // Fails on `verification`, so typebox's own error holds the object with the PIN in it
            await expect(
                new FailingUserAgent().setPinNumber({
                    new: "5678",
                    verification: { PIN: ["1234"] },
                }),
            ).rejects.toThrow(TypeboxValidationError);
            expect(errorSpy).toHaveBeenCalledWith(
                "Typebox validation failed: ",
                { new: REDACTED, verification: { PIN: REDACTED } },
                expect.any(Error),
            );
            expect(logged(errorSpy)).not.toMatch(/1234|5678/);
            expect(logged(logSpy)).not.toMatch(/1234|5678/);
        } finally {
            errorSpy.mockRestore();
            logSpy.mockRestore();
        }
    });
});
