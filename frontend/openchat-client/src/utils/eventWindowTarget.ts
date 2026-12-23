// Where a message window loads, given the message it is asked for and the latest message the
// chat's summary knows of.
//
// A target past that latest message is moved down to it, since the window can't reach further
// than the chat goes. But until the chats have caught up with the server (the first sync pass of
// a session, or the first after the app came back), the summary may be the cached one, and a
// message posted since it was written (a shared link's usual target) is past its latest message
// without being past the chat's. Then the load waits for the catch-up and decides again.
export type EventWindowTarget = { kind: "load"; messageIndex: number } | { kind: "await_catch_up" };

export function eventWindowTarget(
    messageIndex: number,
    latestMessageIndex: number | undefined,
    caughtUp: boolean,
): EventWindowTarget {
    const latest = latestMessageIndex ?? 0;
    if (messageIndex <= latest) return { kind: "load", messageIndex };
    if (!caughtUp) return { kind: "await_catch_up" };
    return { kind: "load", messageIndex: latest };
}

// Whether the chats have caught up with the server since the last time they may have fallen
// behind: a session's first chats pass (`startPass` with `initialLoad`), or the app coming back
// (`owe`), after which the next pass to start catches up. `settle` with the pass `startPass`
// returned ends it, unless another catch-up has begun since, which then has to settle.
// Before any pass the chats count as caught up: there are no cached summaries to doubt yet.
export class CatchUpGate {
    #begun = 0;
    #settled = 0;
    #owed = false;
    #waiters: (() => void)[] = [];
    readonly #onChange: ((caughtUp: boolean) => void) | undefined;

    // `onChange`: told whether the chats are caught up each time that may have changed
    constructor(onChange?: (caughtUp: boolean) => void) {
        this.#onChange = onChange;
    }

    get caughtUp(): boolean {
        return this.#settled === this.#begun;
    }

    // The app came back: what the chats hold may be behind until the next pass settles. Counts
    // as a catch-up begun at once, so that a pass already in flight (which may have read the
    // chats before what it missed) doesn't end it.
    owe(): void {
        this.#owed = true;
        this.#begun++;
        this.#onChange?.(this.caughtUp);
    }

    // A chats pass starts: the pass to settle once it's done, if it catches up (the session's
    // first, or one owed), else undefined
    startPass(initialLoad: boolean): number | undefined {
        if (!initialLoad && !this.#owed) return undefined;
        this.#owed = false;
        const pass = ++this.#begun;
        this.#onChange?.(this.caughtUp);
        return pass;
    }

    settle(pass: number): void {
        if (pass !== this.#begun) return;
        this.#settled = pass;
        this.#onChange?.(this.caughtUp);
        const waiters = this.#waiters;
        this.#waiters = [];
        waiters.forEach((w) => w());
    }

    // Resolves once caught up, or after `timeoutMs` (if given) at the latest, so that a catch-up
    // that never settles can't hold a load up for good
    whenCaughtUp(timeoutMs?: number): Promise<void> {
        if (this.caughtUp) return Promise.resolve();
        return new Promise((resolve) => {
            const waiter = () => {
                clearTimeout(timer);
                resolve();
            };
            const timer =
                timeoutMs === undefined
                    ? undefined
                    : setTimeout(() => {
                          this.#waiters = this.#waiters.filter((w) => w !== waiter);
                          resolve();
                      }, timeoutMs);
            this.#waiters.push(waiter);
        });
    }
}
