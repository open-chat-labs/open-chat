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
 * - `walletMain`: the wallet's All activity or a token's page, WalletMain loading and inert;
 * - `groupPanel`, `dmPanel`: the right column's quick panel for a group or channel, or a DM's
 *   panel, loading (their cover, Close and sections real, the picture, name and about shimmering).
 * `undefined`: nothing fits (Explore, the admin console, nothing selected, the right column's
 * other panels …), and the region keeps its delayed spinner.
 */
export type RegionSkeleton =
    | { kind: "chats"; scope: ChatListScope }
    | { kind: "conversation"; header: ConversationHeaderKind; backRoom: boolean }
    | { kind: "activity"; back: boolean }
    | { kind: "wallet" }
    | { kind: "walletMain"; token: string | undefined }
    | { kind: "thread" }
    | { kind: "groupPanel"; scope: GroupPanelScope; back: boolean }
    | { kind: "dmPanel"; back: boolean };

/** What a group's quick panel is about: GroupPanel's `scope`. */
export type GroupPanelScope = "group" | "channel";

/** The parts of a region (router/regions.ts) the skeleton reads. */
export type RegionShape = {
    kind: string;
    scope?: ChatListScope;
    route?: { chatId?: ChatIdentifier };
    over?: boolean;
    view?: string;
    ledger?: string;
    /** A channel's panel: the channel's own tab, or its community's. */
    tab?: string;
    /** A right-column panel opened over another: a back arrow in place of Close. */
    back?: boolean;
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
            return rightSkeleton(region);
    }
}

// an open thread: ThreadPanel loading, as ThreadScreen shows it while its data loads; a DM's
// panel and a group's or channel's quick panel loading (#10779). The kinds that open Manage and
// put the column back, and the pinned list, keep the delayed spinner
function rightSkeleton(region: RegionShape): RegionSkeleton | undefined {
    if (region.kind === "thread") return { kind: "thread" };
    const back = region.back === true;
    if (region.kind === "direct_chat_details") return { kind: "dmPanel", back };
    const scope = groupPanelScope(region);
    return scope === undefined ? undefined : { kind: "groupPanel", scope, back };
}

/**
 * The quick panel a right-column region opens on, if it's one (GroupPanelScreen): a group's
 * details, or a channel's on its own tab. A channel's community tab, a community's details and
 * the members kinds open Manage and put the column back, and the pinned list is a view of its
 * own: none of those is the quick panel.
 */
export function groupPanelScope(region: RegionShape): GroupPanelScope | undefined {
    if (region.kind === "group_details") return "group";
    if (region.kind === "channel_summary" && region.tab !== "community") return "channel";
    return undefined;
}

/**
 * Whether a region's skeleton has its own way back, so the region's toolbar (a narrow screen's
 * Back, MiddleToolbar) isn't drawn over it: the wallet's page has its header's Back on a token's
 * page, as its screen does (two arrows showed). The wallet's middle has no panel toggle either.
 */
export function skeletonDrawsOwnBack(skeleton: RegionSkeleton | undefined): boolean {
    return skeleton?.kind === "walletMain";
}

/**
 * Whether a region's skeleton gets the right column's Close (RegionScreen's: back to the panel
 * before, or the column closed): a DM's panel and a group's quick panel, whose cover draws Close /
 * back, which is the only way out of a modal column while their code loads. A thread's closes the
 * thread (DetailsColumn gives it that).
 */
export function skeletonClosesPanel(skeleton: RegionSkeleton | undefined): boolean {
    return skeleton?.kind === "dmPanel" || skeleton?.kind === "groupPanel";
}
