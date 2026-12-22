import {
    ROLE_ADMIN,
    ROLE_MEMBER,
    ROLE_MODERATOR,
    ROLE_OWNER,
    type ChatSummary,
    type Member,
    type MemberRole,
} from "@client";
import { expect, test } from "vitest";
import { senderRoleMarks } from "./chatRoles";

const members = (roles: Record<string, MemberRole>) =>
    new Map(Object.entries(roles).map(([userId, role]) => [userId, { userId, role } as Member]));

test("a sender's marks are their roles in the community, then the chat; none for a member or in a DM (#11230 invariant 2)", () => {
    const inChat = members({ alice: ROLE_MODERATOR, bob: ROLE_MEMBER, carol: ROLE_OWNER });
    const inCommunity = members({ alice: ROLE_ADMIN, bob: ROLE_MEMBER });
    const marks = (userId: string, kind: ChatSummary["kind"]) =>
        senderRoleMarks(userId, { kind } as ChatSummary, inChat, inCommunity).map((m) => [
            m.url,
            m.label.key,
        ]);
    expect(marks("alice", "channel")).toEqual([
        ["/assets/roles/community_admin.svg", "profile.card.role.community.admin"],
        ["/assets/roles/chat_moderator.svg", "profile.card.role.channel.moderator"],
    ]);
    expect(marks("carol", "group_chat")).toEqual([
        ["/assets/roles/chat_owner.svg", "profile.card.role.group.owner"],
    ]);
    expect(marks("bob", "channel")).toEqual([]);
    expect(marks("alice", "direct_chat")).toEqual([]);
});
