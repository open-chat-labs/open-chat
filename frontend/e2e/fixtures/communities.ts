import { expect } from "@playwright/test";
import type { User } from "./users";

/**
 * Creates a community owned by `owner`, a Diamond member, through the owner's client, with one
 * public channel, "general": the setup for specs about something else. Its fields are the app's new
 * community's (app/src/stores/community.ts, createCandidateCommunity). `rules` are switched on, and
 * `invitees` (user ids) invited. With `membersMakePrivateChannels`, any member can make one. `gate` holds back who joins.
 */
export async function createCommunity(
    owner: User,
    name: string,
    settings: {
        public?: boolean;
        rules?: string;
        invitees?: string[];
        membersMakePrivateChannels?: boolean;
        gate?: Record<string, unknown>;
        language?: string;
        description?: string;
    } = {},
): Promise<string> {
    const asked = {
        name,
        public: true,
        rules: "",
        invitees: [] as string[],
        membersMakePrivateChannels: false,
        gate: { kind: "no_gate" } as Record<string, unknown>,
        language: "en",
        description: `${name}, made by the e2e suite`,
        ...settings,
    };
    const outcome = await owner.page.evaluate(async (asked) => {
        const {
            name,
            public: open,
            rules,
            invitees,
            membersMakePrivateChannels,
            gate,
            language,
            description,
        } = asked;
        const client = window.__ocTest!.client;
        const MEMBER = 1;
        const ADMIN = 3;
        const OWNER = 4;
        const community = {
            kind: "community",
            id: { kind: "community", communityId: "" },
            name,
            description,
            memberCount: 1,
            avatar: {},
            banner: {},
            gateConfig: { gate, expiry: undefined },
            public: open,
            permissions: {
                changeRoles: ADMIN,
                updateDetails: ADMIN,
                inviteUsers: ADMIN,
                removeMembers: ADMIN,
                createPublicChannel: ADMIN,
                createPrivateChannel: membersMakePrivateChannels ? MEMBER : ADMIN,
                manageUserGroups: ADMIN,
            },
            historyVisible: true,
            frozen: false,
            level: "community",
            lastUpdated: BigInt(0),
            latestEventIndex: 0,
            channels: [],
            membership: {
                role: OWNER,
                joined: BigInt(0),
                archived: false,
                pinned: [],
                index: 0,
                displayName: undefined,
                rulesAccepted: false,
                lapsed: false,
            },
            primaryLanguage: language,
            metrics: {},
            userGroups: new Map(),
            localUserIndex: "",
            isInvited: false,
            verified: false,
            moderationFlags: 0,
        };
        return client.createCommunity(
            { community, rules: { text: rules, enabled: rules !== "" } },
            ["general"],
            invitees,
        );
    }, asked);
    expect(outcome.kind, JSON.stringify(outcome)).toBe("created");
    return outcome.id!.communityId;
}

/** Joins the community from its preview, opened by its URL, agreeing to its rules if it has any. */
export async function joinCommunity(user: User, communityId: string, name: string, rules = false) {
    const { page } = user;
    const agree = () => page.getByRole("button", { name: "Agree and join", exact: true }).click();
    await page.goto(`/community/${communityId}`);
    if (user.tree === "desktop") {
        await page
            .getByRole("region", { name: new RegExp(`^Previewing ${name}`) })
            .getByRole("button", { name: "Join community", exact: true })
            .click();
        if (rules) await agree();
        await expect(page.getByText(`You joined ${name}`).first()).toBeVisible();
    } else {
        await page.getByRole("button", { name: "Join community", exact: true }).click();
        if (rules) await agree();
        await expect(page.getByRole("button", { name: "Join community" })).toHaveCount(0);
    }
}

/**
 * Deletes every channel of `owner`'s community, through the owner's client: someone who isn't a
 * member then has no channel of it to open, as in a community whose channels are all private.
 */
export async function deleteChannels(owner: User, communityId: string): Promise<void> {
    const deleted = await owner.page.evaluate(async (communityId) => {
        const client = window.__ocTest!.client;
        const community = await client.getCommunitySummary({ kind: "community", communityId });
        const channels = community?.channels ?? [];
        const done = await Promise.all(channels.map((c) => client.deleteGroup(c.id, true)));
        return channels.length > 0 && done.every((d) => d);
    }, communityId);
    expect(deleted, "the community's channels were deleted").toBe(true);
}

/**
 * Adds a public channel to `owner`'s community, with any other `settings` of a candidate's,
 * through the owner's client. Returns its channel id.
 */
export async function createChannel(
    owner: User,
    communityId: string,
    name: string,
    settings: Record<string, unknown> = {},
): Promise<number> {
    const outcome = await owner.page.evaluate(
        async ({ communityId, name, settings }) => {
            const client = window.__ocTest!.client;
            const blank = client.createCandidateGroup("group", false)!;
            return client.createGroup(
                {
                    ...blank,
                    id: { kind: "channel", communityId, channelId: 0 },
                    level: "channel" as const,
                    name,
                    public: true,
                    ...settings,
                },
                [],
            );
        },
        { communityId, name, settings },
    );
    expect(outcome.kind, JSON.stringify(outcome)).toBe("created");
    return outcome.chatId!.channelId;
}

/** Changes who the channel lets in, through the client of `owner`, its owner. */
export async function setChannelGate(
    owner: User,
    id: { kind: "channel"; communityId: string; channelId: number },
    gateConfig: Record<string, unknown>,
): Promise<void> {
    const outcome = await owner.page.evaluate(
        ({ id, gateConfig }) => {
            const client = window.__ocTest!.client;
            // only what differs between the two is sent, and these always do
            const original = { ...client.createCandidateGroup("group", false), id };
            return client.updateGroup(
                { ...original, gateConfig: { gate: { kind: "no_gate" }, expiry: undefined } },
                { ...original, gateConfig },
            );
        },
        { id, gateConfig },
    );
    expect(outcome.kind, JSON.stringify(outcome)).toBe("success");
}

/** As `createChannel`, one that shows `externalUrl` in place of messages. */
export function createExternalChannel(
    owner: User,
    communityId: string,
    name: string,
    externalUrl: string,
): Promise<number> {
    return createChannel(owner, communityId, name, { externalUrl });
}
