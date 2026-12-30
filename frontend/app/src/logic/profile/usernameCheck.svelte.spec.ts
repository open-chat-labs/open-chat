import { isUsernameValid, type CheckUsernameResponse } from "@client";
import { UsernameCheck } from "./usernameCheck.svelte";

function client(answer: (name: string) => Promise<CheckUsernameResponse>) {
    return { checkUsername: vi.fn(answer), logError: vi.fn() };
}

describe("a username being typed", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    test("starts as the original, valid when there is one", () => {
        expect(
            new UsernameCheck(
                client(async () => "success"),
                () => "julian",
                { ownName: true },
            ).valid,
        ).toBe(true);
        expect(
            new UsernameCheck(
                client(async () => "success"),
                () => "",
                { ownName: true },
            ).valid,
        ).toBe(false);
    });

    test("is checked once typing pauses, and is valid once the backend says it's free", async () => {
        const c = client(async () => "success");
        const check = new UsernameCheck(c, () => "julian", { ownName: true });
        check.set("julian2");
        expect(check.status).toBe("checking");
        expect(check.valid).toBe(false);
        await vi.runAllTimersAsync();
        expect(c.checkUsername).toHaveBeenCalledWith("julian2", false);
        expect(check.status).toBe("available");
        expect(check.valid).toBe(true);
    });

    test("only the latest check counts", async () => {
        const c = client(async (name) => (name === "julian2" ? "success" : "username_taken"));
        const check = new UsernameCheck(c, () => "julian", { ownName: true });
        check.set("julian1");
        check.set("julian2");
        await vi.runAllTimersAsync();
        expect(c.checkUsername).toHaveBeenCalledTimes(1);
        expect(check.status).toBe("available");
    });

    test("an answer that comes back after the name changed again is dropped", async () => {
        const answers: ((resp: CheckUsernameResponse) => void)[] = [];
        const c = client(() => new Promise((resolve) => answers.push(resolve)));
        const check = new UsernameCheck(c, () => "julian", { ownName: true });
        check.set("julian1");
        await vi.runAllTimersAsync();
        check.set("julian2");
        answers[0]("success");
        await vi.runAllTimersAsync();
        expect(check.status).toBe("checking");
        answers[1]("username_taken");
        await vi.runAllTimersAsync();
        expect(check.status).toBe("taken");
    });

    test("a name that's taken says so", async () => {
        const check = new UsernameCheck(
            client(async () => "username_taken"),
            () => "julian",
            { ownName: true },
        );
        check.set("someone");
        await vi.runAllTimersAsync();
        expect(check.valid).toBe(false);
        expect(check.error).toBe("register.usernameTaken");
    });

    /** #11475 invariants 1 and 2 */
    test("a taken or invalid name says why as it's typed, until the name changes", async () => {
        const answers: Record<string, CheckUsernameResponse> = {
            someone: "username_taken",
            refused: "username_invalid",
        };
        const check = new UsernameCheck(
            client(async (name) => answers[name] ?? "success"),
            () => "julian",
            { ownName: true },
        );
        const reasonFor = async (name: string) => {
            check.set(name);
            expect(check.reason?.key).not.toBe("register.usernameTaken");
            await vi.runAllTimersAsync();
            return check.reason?.key;
        };
        expect(await reasonFor("someone")).toBe("register.usernameTaken");
        expect(await reasonFor("refused")).toBe("register.usernameInvalid");
        expect(await reasonFor("a b c d e")).toBe(check.problem("a b c d e")?.key);
        expect(await reasonFor("someone_else")).toBeUndefined();
    });

    test("a name that isn't one isn't sent", () => {
        const c = client(async () => "success");
        const check = new UsernameCheck(c, () => "julian", { ownName: true });
        check.set("ab");
        expect(check.status).toBe("invalid");
        expect(c.checkUsername).not.toHaveBeenCalled();
    });

    test("the original in another case is allowed at once, even one shorter than the rules now ask", () => {
        const c = client(async () => "username_taken");
        const check = new UsernameCheck(c, () => "abc", { ownName: true });
        check.set("ABC");
        expect(check.status).toBe("available");
        expect(check.valid).toBe(true);
        vi.runAllTimers();
        expect(c.checkUsername).not.toHaveBeenCalled();
    });

    test("at sign-up, the last name tried in another case is checked like any other", async () => {
        // the last try may have been turned down, so it isn't the user's
        const c = client(async () => "username_taken");
        const check = new UsernameCheck(c, () => "alice", { ownName: false });
        check.set("Alice");
        expect(check.status).toBe("checking");
        await vi.runAllTimersAsync();
        expect(c.checkUsername).toHaveBeenCalledWith("Alice", false);
        expect(check.status).toBe("taken");
    });

    test("a name entered whole is checked at once", async () => {
        const c = client(async (name) => (name === "julian2" ? "success" : "username_taken"));
        const check = new UsernameCheck(c, () => "julian", { ownName: true });
        expect(await check.checkNow("julian2")).toBe(true);
        expect(await check.checkNow("someone")).toBe(false);
        expect(check.error).toBe("register.usernameTaken");
        expect(await check.checkNow("ab")).toBe(false);
        expect(c.checkUsername).toHaveBeenCalledTimes(2);
    });

    test("a check that fails says so", async () => {
        const c = client(async () => Promise.reject(new Error("offline")));
        const check = new UsernameCheck(c, () => "julian", { ownName: true });
        check.set("julian2");
        await vi.runAllTimersAsync();
        expect(check.error).toBe("register.errorCheckingUsername");
        expect(c.logError).toHaveBeenCalled();
    });

    test("typed back to the original, it isn't checked", () => {
        const c = client(async () => "success");
        const check = new UsernameCheck(c, () => "julian", { ownName: true });
        check.set("julian2");
        check.set("julian");
        expect(check.status).toBe("unchanged");
        vi.runAllTimers();
        expect(c.checkUsername).not.toHaveBeenCalled();
    });
});

describe("why a name can't be a username", () => {
    const names = [
        "abcd",
        "abcde",
        "a".repeat(20),
        "a".repeat(21),
        "_abcde",
        "abcde_",
        "ab__cd",
        "ab_cd",
        "ab-cd",
        "abçde",
        "Ab12_x",
    ];

    // Invariant 1 (#10824): the profile accepts exactly the usernames isUsernameValid accepts
    test("the profile accepts exactly the usernames isUsernameValid accepts", () => {
        const check = new UsernameCheck(
            client(async () => "success"),
            () => "julian",
            { ownName: true },
        );
        for (const name of names) {
            expect(check.problem(name) === undefined, name).toBe(isUsernameValid(name));
        }
    });

    test("says why, as the backend would", () => {
        const check = new UsernameCheck(
            client(async () => "success"),
            () => "julian",
            { ownName: true },
        );
        expect(check.problem("abcd")?.key).toBe("register.usernameTooShort");
        expect(check.problem("ab__cd")?.key).toBe("register.usernameInvalid");
    });

    test("the user's own name in another case is theirs, even shorter than the rules now ask", () => {
        const own = new UsernameCheck(
            client(async () => "success"),
            () => "Bob",
            { ownName: true },
        );
        expect(own.problem("bob")).toBeUndefined();
        expect(own.problem("bo")).toBeDefined();
    });
});
