// The fields of a proposal to verify a community or group, or to take its verification away, for every
// tree's form, and finding the community or group

import type {
    CommunityMatch,
    ExecuteGenericNervousSystemFunction,
    GroupMatch,
    OpenChat,
} from "@client";
import type { ProposalType } from "@src/utils/proposalTypes";
import {
    createRevokeCommunityVerificationPayload,
    createRevokeGroupVerificationPayload,
    createSetCommunityVerificationPayload,
    createSetGroupVerificationPayload,
} from "@src/utils/sns";

export const MIN_VERIFIED_NAME_LENGTH = 3;
export const MAX_VERIFIED_NAME_LENGTH = 25;
const PAGE_SIZE = 15;

export type VerificationMatch = CommunityMatch | GroupMatch;

export type VerificationProposalType = Extract<
    ProposalType,
    | "set_community_verification"
    | "set_group_verification"
    | "revoke_community_verification"
    | "revoke_group_verification"
>;

export function isVerificationType(
    type: ProposalType | undefined,
): type is VerificationProposalType {
    switch (type) {
        case "set_community_verification":
        case "set_group_verification":
        case "revoke_community_verification":
        case "revoke_group_verification":
            return true;
        default:
            return false;
    }
}

type Found<T> = { matches: T[]; total: number };

// The public communities a search finds, or undefined when it couldn't be asked
export async function findCommunities(
    client: Pick<OpenChat, "exploreCommunities">,
    term: string,
): Promise<Found<CommunityMatch> | undefined> {
    try {
        const response = await client.exploreCommunities(term, 0, PAGE_SIZE, 0, []);
        return response.kind === "success" ? response : undefined;
    } catch (err) {
        console.warn("Finding a community failed", err);
        return undefined;
    }
}

// The public groups a search finds, or undefined when it couldn't be asked
export async function findGroups(
    client: Pick<OpenChat, "searchGroups">,
    term: string,
): Promise<Found<GroupMatch> | undefined> {
    try {
        const response = await client.searchGroups(term, PAGE_SIZE);
        return response.kind === "success" ? response : undefined;
    } catch (err) {
        console.warn("Finding a group failed", err);
        return undefined;
    }
}

export class VerificationForm {
    readonly type: VerificationProposalType;

    #selected = $state.raw<VerificationMatch>();
    // The name it's to be verified under
    name = $state("");

    #nameValid = $derived(
        this.name.length >= MIN_VERIFIED_NAME_LENGTH &&
            this.name.length <= MAX_VERIFIED_NAME_LENGTH,
    );

    constructor(type: VerificationProposalType) {
        this.type = type;
    }

    get level(): "community" | "group" {
        switch (this.type) {
            case "set_community_verification":
            case "revoke_community_verification":
                return "community";
            case "set_group_verification":
            case "revoke_group_verification":
                return "group";
        }
    }

    // Verifying it, which takes a name, rather than taking its verification away
    get setting(): boolean {
        return this.type === "set_community_verification" || this.type === "set_group_verification";
    }

    get selected(): VerificationMatch | undefined {
        return this.#selected;
    }

    get nameValid(): boolean {
        return this.#nameValid;
    }

    get valid(): boolean {
        return this.#selected !== undefined && (!this.setting || this.#nameValid);
    }

    // It keeps the name it has unless another is typed
    select(match: VerificationMatch | undefined) {
        this.#selected = match;
        this.name = match?.name ?? "";
    }

    action(): ExecuteGenericNervousSystemFunction | undefined {
        const match = this.#selected;
        if (match === undefined || !this.valid) return undefined;
        const execute = (functionId: bigint, payload: Uint8Array) => ({
            kind: "execute_generic_nervous_system_function" as const,
            functionId,
            payload,
        });
        if (match.kind === "community_match") {
            const id = match.id.communityId;
            if (this.type === "set_community_verification") {
                return execute(2006n, createSetCommunityVerificationPayload(id, this.name));
            }
            if (this.type === "revoke_community_verification") {
                return execute(2008n, createRevokeCommunityVerificationPayload(id));
            }
        } else {
            const id = match.chatId.groupId;
            if (this.type === "set_group_verification") {
                return execute(2007n, createSetGroupVerificationPayload(id, this.name));
            }
            if (this.type === "revoke_group_verification") {
                return execute(2009n, createRevokeGroupVerificationPayload(id));
            }
        }
        return undefined;
    }
}
