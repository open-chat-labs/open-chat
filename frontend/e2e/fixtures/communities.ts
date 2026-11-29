import { expect } from "@playwright/test";
import type { User } from "./users";

/**
 * Creates a public community owned by `owner`, a Diamond member, through the owner's client, with
 * one channel, "general": the setup for specs about something else. Its fields are the app's new
 * community's (app/src/stores/community.ts, createCandidateCommunity).
 */
export async function createCommunity(owner: User, name: string): Promise<string> {
    const outcome = await owner.page.evaluate(async (name) => {
        const client = window.__ocTest!.client;
        const ADMIN = 3;
        const OWNER = 4;
        const community = {
            kind: "community",
            id: { kind: "community", communityId: "" },
            name,
            description: `${name}, made by the e2e suite`,
            memberCount: 1,
            avatar: {},
            banner: {},
            gateConfig: { gate: { kind: "no_gate" }, expiry: undefined },
            public: true,
            permissions: {
                changeRoles: ADMIN,
                updateDetails: ADMIN,
                inviteUsers: ADMIN,
                removeMembers: ADMIN,
                createPublicChannel: ADMIN,
                createPrivateChannel: ADMIN,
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
            primaryLanguage: "en",
            metrics: {},
            userGroups: new Map(),
            localUserIndex: "",
            isInvited: false,
            verified: false,
            moderationFlags: 0,
        };
        return client.createCommunity(
            { community, rules: { text: "", enabled: false } },
            ["general"],
            [],
        );
    }, name);
    expect(outcome.kind, JSON.stringify(outcome)).toBe("created");
    return outcome.id!.communityId;
}
