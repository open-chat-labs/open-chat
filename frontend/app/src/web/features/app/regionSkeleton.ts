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
 * - `list`: a list's skeleton (activity, the wallet's tokens).
 * `undefined`: nothing fits (Explore, the admin console, nothing selected, the right column's
 * panels …), and the region keeps its delayed spinner.
 */
export type RegionSkeleton =
    | { kind: "chats"; scope: ChatListScope }
    | { kind: "conversation"; header: ConversationHeaderKind; backRoom: boolean }
    | { kind: "list"; variant: "activity" | "token" };

/** The parts of a region (router/regions.ts) the skeleton reads. */
export type RegionShape = {
    kind: string;
    scope?: ChatListScope;
    route?: { chatId?: ChatIdentifier };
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
                    return { kind: "list", variant: "activity" };
                case "wallet":
                    return { kind: "list", variant: "token" };
                default:
                    return undefined;
            }
        case "middle":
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
            // GroupPanelScreen opens on the quick panel (cover, picture, name, about), and the
            // members kinds open Manage and put the column back: no list skeleton has either
            // shape, so the column keeps its delayed spinner
            return undefined;
    }
}
