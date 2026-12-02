/**
 * What a region shows while its screen's code is still loading (#10705): the skeleton of the
 * list it's about to show, where it has one, so a cold start (or a slow network) shows the
 * shape of what's coming rather than a spinner, and the screen's own skeleton takes over without
 * a jump. `undefined`: no skeleton fits (Explore, the admin console, nothing selected …), and the
 * region keeps its delayed spinner.
 */
export type RegionSkeleton = "chat" | "message" | "activity" | "token" | "member";

export function regionSkeleton(
    column: "left" | "middle" | "right",
    kind: string,
): RegionSkeleton | undefined {
    switch (column) {
        case "left":
            switch (kind) {
                case "chats":
                    return "chat";
                case "activity":
                    return "activity";
                case "wallet":
                    return "token";
                default:
                    return undefined;
            }
        case "middle":
            return kind === "conversation" ? "message" : undefined;
        case "right":
            // a group's, channel's or community's panel: its members
            return kind === "direct_chat_details" || !/(details|summary|members)$/.test(kind)
                ? undefined
                : "member";
    }
}
