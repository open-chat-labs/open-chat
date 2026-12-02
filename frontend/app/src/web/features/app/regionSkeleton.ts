import type { ChatIdentifier, ChatListScope } from "@client";
import {
    conversationHeaderKind,
    type ConversationHeaderKind,
} from "../conversation/conversationChrome";

/**
 * What a region shows while its screen's code is still loading (#10705): what the screen will
 * show while its data loads, so a cold start (or a slow network) shows the screen's known parts
 * for real and skeletons only for its data, and the screen takes over without anything moving:
 * - `chats`: the chat list for the scope, its header, search and tabs real, its rows skeleton (a
 *   community's header too, its name and picture being data);
 * - `conversation`: the conversation's header loading (the picture's shape from the route), the
 *   message skeleton and the composer;
 * - `activity`: the activity panel itself, loading and inert (its title row and tabs real);
 * - `wallet`: the wallet panel itself, loading and inert (its header, total and actions real);
 * - `thread`: an open thread's panel loading, the reply skeleton and the composer;
 * - `walletMain`: the wallet's All activity or a token's page, WalletMain loading and inert.
 * `undefined`: nothing fits (Explore, the admin console, nothing selected, the right column's
 * other panels …), and the region keeps its delayed spinner.
 */
export type RegionSkeleton =
    | { kind: "chats"; scope: ChatListScope }
    | { kind: "conversation"; header: ConversationHeaderKind; backRoom: boolean }
    | { kind: "activity"; back: boolean }
    | { kind: "wallet" }
    | { kind: "walletMain"; token: string | undefined }
    | { kind: "thread" };

/** The parts of a region (router/regions.ts) the skeleton reads. */
export type RegionShape = {
    kind: string;
    scope?: ChatListScope;
    route?: { chatId?: ChatIdentifier };
    over?: boolean;
    view?: string;
    ledger?: string;
};

export function regionSkeleton(
    column: "left" | "middle" | "right",
    region: RegionShape,
    shell: { narrow: boolean; back?: string },
): RegionSkeleton | undefined {
    switch (column) {
        case "left":
            switch (region.kind) {
                case "chats":
                    return region.scope === undefined
                        ? undefined
                        : { kind: "chats", scope: region.scope };
                case "activity":
                    // opened over another page, it has a back button beside its title
                    return { kind: "activity", back: region.over === true };
                case "wallet":
                    return { kind: "wallet" };
                default:
                    return undefined;
            }
        case "middle":
            // the wallet's All activity or a token's page: WalletMain itself, loading (its
            // header and filters real, its transactions skeleton); its flows (send, receive,
            // swap, recipients) keep the spinner
            if (region.kind === "wallet") {
                if (region.view === "all") return { kind: "walletMain", token: undefined };
                if (region.view === "token" && region.ledger !== undefined) {
                    return { kind: "walletMain", token: region.ledger };
                }
                return undefined;
            }
            return region.kind === "conversation"
                ? {
                      kind: "conversation",
                      header: conversationHeaderKind(region.route?.chatId?.kind),
                      // the region's toolbar draws Back over the header's start on a narrow
                      // screen: the header leaves it room, so Back stays visible and clickable
                      backRoom: shell.narrow && shell.back !== undefined,
                  }
                : undefined;
        case "right":
            // an open thread: ThreadPanel loading, as ThreadScreen shows it while its data loads.
            // GroupPanelScreen opens on the quick panel (cover, picture, name, about), and the
            // members kinds open Manage and put the column back: no skeleton has those shapes
            // yet, so the column keeps its delayed spinner for them
            return region.kind === "thread" ? { kind: "thread" } : undefined;
    }
}

/**
 * Whether a region's skeleton has its own way back, so the region's toolbar (a narrow screen's
 * Back, MiddleToolbar) isn't drawn over it: the wallet's page has its header's Back on a token's
 * page, as its screen does (two arrows showed). The wallet's middle has no panel toggle either.
 */
export function skeletonDrawsOwnBack(skeleton: RegionSkeleton | undefined): boolean {
    return skeleton?.kind === "walletMain";
}
