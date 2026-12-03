import type { ChannelMatch, OpenChat } from "@client";

// A community's channels the user can see, as the community finds them (the client's
// exploreChannels, its first page, as the old lists' Other channels). The web chat list's "Other
// channels" and Manage's Channels page take the ones the user isn't in from it (otherChannels).

const PAGE_SIZE = 100;

export class FoundChannels {
    #client: Pick<OpenChat, "exploreChannels">;
    // the latest look-up: an older one's answer is dropped
    #asked = 0;

    found = $state<ChannelMatch[]>([]);

    constructor(client: Pick<OpenChat, "exploreChannels">) {
        this.#client = client;
    }

    /** Finds the community's channels; none for no community, or if the look-up fails. */
    async load(communityId: string | undefined): Promise<void> {
        const asked = ++this.#asked;
        this.found = [];
        if (communityId === undefined) return;
        const response = await this.#client.exploreChannels(
            { kind: "community", communityId },
            undefined,
            0,
            PAGE_SIZE,
        );
        if (asked === this.#asked && response.kind === "success") this.found = response.matches;
    }

    /** Drops a look-up still on its way (the screen is going away). */
    dispose(): void {
        this.#asked++;
    }
}
