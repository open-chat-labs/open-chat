import {
    allUsersStore,
    selectedChatMembersStore,
    selectedCommunityMembersStore,
    type OpenChat,
    type UserSummary,
} from "@client";
import { MemberFinder, mentionsFor } from "@src/logic/composer/composer";
import { reactiveValue } from "@src/utils/reactiveValue";

// what the client's lookup reads: these change as members not held are found
const held = [
    reactiveValue(selectedChatMembersStore),
    reactiveValue(selectedCommunityMembersStore),
    reactiveValue(allUsersStore),
];

/**
 * Who a bot command's user arguments can be, by what's typed for each: the chat's members that are
 * held, and, where a chat holds only some of them, the others, looked for as it's typed (as the old
 * trees do).
 */
export class UserArgSearch {
    // what's typed, by the argument's index
    #typed = $state<Record<number, string>>({});
    readonly #finder: MemberFinder;

    constructor(
        private readonly client: Pick<
            OpenChat,
            "getUserLookupForMentions" | "findMembersToMention"
        >,
    ) {
        this.#finder = new MemberFinder((prefix) => void client.findMembersToMention(prefix));
    }

    /** What's typed for an argument. */
    typed(index: number): string {
        return this.#typed[index] ?? "";
    }

    type(index: number, text: string): void {
        this.#typed[index] = text;
        this.#finder.typed(this.#name(index));
    }

    /** Who matches what's typed for an argument; no one until something is. */
    found(index: number, me: string): UserSummary[] {
        const name = this.#name(index);
        if (name === "") return [];
        held.forEach((value) => value());
        return mentionsFor(this.client, name, me, true).flatMap((c) =>
            c.kind === "user_group" || c.kind === "everyone" ? [] : [c],
        );
    }

    dispose(): void {
        this.#finder.cancel();
    }

    // an "@" typed first is dropped, as the old desktop field does
    #name(index: number): string {
        return this.typed(index).trim().replace(/^@/, "");
    }
}
