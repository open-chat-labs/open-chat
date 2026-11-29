import { expect } from "@playwright/test";
import { openGroup } from "./routes";
import type { User } from "./users";

async function createGroup(
    owner: User,
    name: string,
    invitees: string[],
    settings: { public?: boolean; permissions?: Record<string, unknown> },
): Promise<string> {
    const outcome = await owner.page.evaluate(
        async ({ name, invitees, settings }) => {
            const client = window.__ocTest!.client;
            const blank = client.createCandidateGroup("group", false);
            const candidate = {
                ...blank,
                name,
                public: settings.public ?? false,
                permissions: { ...(blank.permissions as object), ...settings.permissions },
            };
            return client.createGroup(candidate, invitees);
        },
        { name, invitees, settings },
    );
    expect(outcome.kind, JSON.stringify(outcome)).toBe("created");
    return outcome.chatId!.groupId;
}

/**
 * Creates a private group owned by `owner`, inviting `invitees`, through the owner's client: the
 * setup for specs about something else. Creating a group through the UI is its own spec.
 */
export function createPrivateGroup(
    owner: User,
    name: string,
    invitees: string[],
    permissions: Record<string, unknown> = {},
): Promise<string> {
    return createGroup(owner, name, invitees, { permissions });
}

/** Creates a public group owned by `owner`, a Diamond member, through the owner's client. */
export function createPublicGroup(owner: User, name: string): Promise<string> {
    return createGroup(owner, name, [], { public: true });
}

/**
 * A private group `owner` makes for the two of them, which `member` joins through the app (an
 * invited user's Join). Returns its id.
 */
export async function groupOfTwo(
    owner: User,
    member: User,
    memberId: string,
    name: string,
    permissions: Record<string, unknown> = {},
): Promise<string> {
    const groupId = await createPrivateGroup(owner, name, [memberId], permissions);
    await openGroup(member, groupId);
    await member.page.getByRole("button", { name: /^Join/ }).first().click();
    await expect(member.page.getByRole("textbox", { name: /message/i })).toBeVisible();
    return groupId;
}
