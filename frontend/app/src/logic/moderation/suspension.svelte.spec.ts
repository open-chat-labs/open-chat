import type { SuspensionDetails } from "@client";
import { describe, expect, test } from "vitest";
import { SuspendedAtStart, SuspensionReview, suspensionNotice } from "./suspension.svelte";

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => (resolve = r));
    return { promise, resolve };
}

const ends = new Date("2026-12-24T10:00:00Z");

function details(kind: "unsuspend_action" | "delete_action"): SuspensionDetails {
    return {
        reason: "Spam",
        action: { kind, timestamp: BigInt(ends.getTime()) },
        suspendedBy: "moderator",
    };
}

describe("the suspension notice", () => {
    // #10716 invariant 1: a suspended user can see the reason and end of their suspension
    test("shows the reason and when the suspension ends", () => {
        const notice = suspensionNotice(details("unsuspend_action"));
        expect(notice.reason).toBe("Spam");
        expect(notice.endsAt).toEqual(ends);
        expect(notice.appeal.key).toBe("suspendedNotice.appealUnsuspended");
        expect(notice.appeal.params).toEqual({
            email: "safety@openchatlabs.org",
            date: ends.toLocaleString(),
        });
    });

    test("says the account is deleted at the end when that's what follows", () => {
        expect(suspensionNotice(details("delete_action")).appeal.key).toBe(
            "suspendedNotice.appealDeleted",
        );
    });
});

// #11206 invariant 5: a suspended user is told as the app starts, once, and nobody else is
test("the notice at the app's start shows to a suspended user until they close it", () => {
    const notice = new SuspendedAtStart();
    expect(notice.shows(false)).toBe(false);
    // the user can load after the app has started
    expect(notice.shows(true)).toBe(true);
    notice.close();
    expect(notice.shows(true)).toBe(false);
});

describe("requesting a human review", () => {
    // #10716 invariant 2: a review request reaches the moderators (contestModerationSanction)
    test("contests the sanction, once, and says it was requested", async () => {
        const call = deferred<boolean>();
        let calls = 0;
        const review = new SuspensionReview({
            contestModerationSanction: () => {
                calls++;
                return call.promise;
            },
        });
        expect(review.state).toBe("idle");
        const requesting = review.request();
        expect(review.state).toBe("requesting");
        // a second press while it runs sends nothing more
        void review.request();
        call.resolve(true);
        await requesting;
        expect(calls).toBe(1);
        expect(review.state).toBe("requested");
        expect(review.outcome?.key).toBe("suspendedContest.requested");
        // nor once it's been requested
        await review.request();
        expect(calls).toBe(1);
    });

    test("says so when it fails, and can be tried again", async () => {
        let answer = false;
        let calls = 0;
        const review = new SuspensionReview({
            contestModerationSanction: async () => {
                calls++;
                return answer;
            },
        });
        await review.request();
        expect(review.state).toBe("failed");
        expect(review.outcome?.key).toBe("suspendedContest.failed");
        answer = true;
        await review.request();
        expect(calls).toBe(2);
        expect(review.state).toBe("requested");
    });
});
