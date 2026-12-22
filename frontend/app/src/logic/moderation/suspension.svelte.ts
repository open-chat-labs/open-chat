import { i18nKey, type OpenChat, type ResourceKey, type SuspensionDetails } from "@client";

// where a suspended user can appeal by email, as the old suspension notices said
const SAFETY_EMAIL = "safety@openchatlabs.org";

export type SuspensionNotice = {
    reason: string;
    /** When the suspension ends: the account is unsuspended, or deleted, then. */
    endsAt: Date;
    /** How to appeal, and what happens when it ends. */
    appeal: ResourceKey;
};

/** What a suspended user is told about their suspension, in the old notices' words. */
export function suspensionNotice(details: SuspensionDetails): SuspensionNotice {
    const endsAt = new Date(Number(details.action.timestamp));
    return {
        reason: details.reason,
        endsAt,
        appeal: i18nKey(
            details.action.kind === "delete_action"
                ? "suspendedNotice.appealDeleted"
                : "suspendedNotice.appealUnsuspended",
            { email: SAFETY_EMAIL, date: endsAt.toLocaleString() },
        ),
    };
}

/**
 * The notice a suspended user gets as the app starts, until they close it. It isn't shown again
 * until the app next starts: after that it's opened from the composer. A suspension that comes
 * while the app is open starts the app again (logic/appEvents), so it's told here too.
 */
export class SuspendedAtStart {
    #closed = $state(false);

    /** Whether it shows, for a user who is `suspended` or not (reactive). */
    shows(suspended: boolean): boolean {
        return suspended && !this.#closed;
    }

    close(): void {
        this.#closed = true;
    }
}

export type ReviewRequest = "idle" | "requesting" | "requested" | "failed";

/**
 * A suspended user asking for a human review of the decision: the GDPR Art 22 safeguard. Contesting
 * a sanction applied by automated moderation queues it for priority human review. Pressed again
 * while it runs or once requested, it sends nothing; after a failure it can be tried again.
 */
export class SuspensionReview {
    state = $state<ReviewRequest>("idle");

    constructor(private readonly client: Pick<OpenChat, "contestModerationSanction">) {}

    get canRequest(): boolean {
        return this.state === "idle" || this.state === "failed";
    }

    /** How the request went, once it has. */
    get outcome(): ResourceKey | undefined {
        switch (this.state) {
            case "requested":
                return i18nKey("suspendedContest.requested");
            case "failed":
                return i18nKey("suspendedContest.failed");
            default:
                return undefined;
        }
    }

    async request(): Promise<void> {
        if (!this.canRequest) return;
        this.state = "requesting";
        this.state = (await this.client.contestModerationSanction()) ? "requested" : "failed";
    }
}
