import { expect, type Locator } from "@playwright/test";
import { openGroup } from "./routes";
import type { User } from "./users";

async function createGroup(
    owner: User,
    name: string,
    invitees: string[],
    settings: {
        public?: boolean;
        messagesVisibleToNonMembers?: boolean;
        permissions?: Record<string, unknown>;
        gateConfig?: Record<string, unknown>;
        rules?: string;
    },
): Promise<string> {
    const outcome = await owner.page.evaluate(
        async ({ name, invitees, settings }) => {
            const client = window.__ocTest!.client;
            const blank = client.createCandidateGroup("group", false);
            const candidate = {
                ...blank,
                name,
                public: settings.public ?? false,
                messagesVisibleToNonMembers: settings.messagesVisibleToNonMembers ?? false,
                ...(settings.gateConfig ? { gateConfig: settings.gateConfig } : {}),
                permissions: { ...(blank.permissions as object), ...settings.permissions },
                ...(settings.rules === undefined
                    ? {}
                    : { rules: { text: settings.rules, enabled: true, newVersion: false } }),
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

/** Creates a private group owned by `owner` with `rules` switched on, through the owner's client. */
export function createGroupWithRules(owner: User, name: string, rules: string): Promise<string> {
    return createGroup(owner, name, [], { rules });
}

/**
 * Switches the group's `rules` on, through the client of `admin`, one of its admins. `newVersion`
 * asks the members who accepted the rules before to accept these too.
 */
export async function setGroupRules(
    admin: User,
    groupId: string,
    rules: string,
    newVersion = false,
): Promise<void> {
    const outcome = await admin.page.evaluate(
        ({ groupId, rules, newVersion }) => {
            const client = window.__ocTest!.client;
            // only what differs between the two is sent
            const original = {
                ...client.createCandidateGroup("group", false),
                id: { kind: "group_chat", groupId },
            };
            const changed = { text: rules, enabled: true, newVersion };
            return client.updateGroup(original, { ...original, rules: changed });
        },
        { groupId, rules, newVersion },
    );
    expect(outcome.kind, JSON.stringify(outcome)).toBe("success");
}

/** Sets the group's description, through the client of `admin`, one of its admins. */
export async function setGroupDescription(
    admin: User,
    groupId: string,
    description: string,
): Promise<void> {
    const outcome = await admin.page.evaluate(
        ({ groupId, description }) => {
            const client = window.__ocTest!.client;
            // only what differs between the two is sent
            const original = {
                ...client.createCandidateGroup("group", false),
                id: { kind: "group_chat", groupId },
            };
            return client.updateGroup(original, { ...original, description });
        },
        { groupId, description },
    );
    expect(outcome.kind, JSON.stringify(outcome)).toBe("success");
}

/** Renames the group through the client of `admin`, one of its admins. */
export async function renameGroup(admin: User, groupId: string, name: string): Promise<void> {
    const outcome = await admin.page.evaluate(
        ({ groupId, name }) => {
            const client = window.__ocTest!.client;
            // only what differs between the two is sent
            const original = {
                ...client.createCandidateGroup("group", false),
                id: { kind: "group_chat", groupId },
            };
            return client.updateGroup(original, { ...original, name });
        },
        { groupId, name },
    );
    expect(outcome.kind, JSON.stringify(outcome)).toBe("success");
}

/** Has the group's messages disappear after `ms`, through the client of `admin`, one of its admins. */
export async function setGroupDisappearing(admin: User, groupId: string, ms: number) {
    const outcome = await admin.page.evaluate(
        ({ groupId, ms }) => {
            const client = window.__ocTest!.client;
            // only what differs between the two is sent
            const original = {
                ...client.createCandidateGroup("group", false),
                id: { kind: "group_chat", groupId },
            };
            return client.updateGroup(original, { ...original, eventsTTL: BigInt(ms) });
        },
        { groupId, ms },
    );
    expect(outcome.kind, JSON.stringify(outcome)).toBe("success");
}

/**
 * Creates a public group owned by `owner`, a Diamond member, through the owner's client, gated by
 * `gate` if given (see `gates.ts`). Only its members see its messages, unless
 * `messagesVisibleToNonMembers`. The gate is checked again every `recheckDays`, if given. `invitees`
 * (user ids) are invited.
 */
export function createPublicGroup(
    owner: User,
    name: string,
    gate?: Record<string, unknown>,
    messagesVisibleToNonMembers = false,
    recheckDays?: number,
    invitees: string[] = [],
): Promise<string> {
    const expiry =
        recheckDays === undefined ? undefined : BigInt(Math.round(recheckDays * 86_400_000));
    return createGroup(owner, name, invitees, {
        public: true,
        messagesVisibleToNonMembers,
        gateConfig: gate && { gate, expiry },
    });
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

/** Opens the open group's members list and gives `username`'s row in it. */
export async function groupMemberRow(user: User, username: string): Promise<Locator> {
    await openGroupDetails(user);
    if (user.tree === "desktop") {
        const manage = user.page.getByRole("dialog");
        await manage.getByRole("button", { name: "Members" }).click();
        // the row holds its own ⋯ button, so the row itself is the first
        return manage.getByRole("button", { name: new RegExp(username) }).first();
    }
    await user.page.getByRole("button", { name: /^Members/ }).click();
    return user.page.getByRole("button", { name: new RegExp(`@${username}$`) });
}

/** Opens the open group's or channel's details: desktop's Manage dialog, a phone's details screen. */
export async function openGroupDetails(user: User) {
    if (user.tree === "desktop") {
        await user.page.getByRole("main").getByRole("button", { name: "More options" }).click();
        await user.page
            .getByRole("menuitem", { name: /^(Manage (group|channel)|(Group|Channel) details)$/ })
            .click();
    } else {
        await user.page.getByRole("button", { name: /^(Group|Channel) details$/ }).click();
    }
}
