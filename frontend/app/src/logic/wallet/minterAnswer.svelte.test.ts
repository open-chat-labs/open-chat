import { afterEach, describe, expect, test, vi } from "vitest";
import { MinterAnswer } from "./minterAnswer.svelte";

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("a minter's answer while Send is open", () => {
    test("a failure is asked again later, but not once it's stopped", async () => {
        vi.useFakeTimers();
        vi.spyOn(console, "warn").mockImplementation(() => {});
        const ask = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue("fees");
        const answer = new MinterAnswer<string>(ask, 1_000);
        answer.start();
        await vi.advanceTimersByTimeAsync(1_000);
        expect(answer.current).toBe("fees");

        ask.mockRejectedValueOnce(new Error("down"));
        answer.start();
        await vi.advanceTimersByTimeAsync(0);
        answer.stop();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(ask).toHaveBeenCalledTimes(3);
        expect(answer.current).toBeUndefined();
    });

    test("an answer to an earlier start doesn't count", async () => {
        const answers: ((value: string) => void)[] = [];
        const answer = new MinterAnswer<string>(() => new Promise((r) => answers.push(r)));
        answer.start();
        answer.stop();
        answer.start();
        answers[0]("old");
        await Promise.resolve();
        expect(answer.current).toBeUndefined();
        answers[1]("new");
        await vi.waitFor(() => expect(answer.current).toBe("new"));
    });
});
