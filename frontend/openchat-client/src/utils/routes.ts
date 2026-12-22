import {
    parseBigInt,
    toBigInt32,
    type ChatListScope,
    type ChatType,
    type CommunityIdentifier,
    type DirectChatIdentifier,
    type GroupChatIdentifier,
    type NullScope,
    type RouteParams,
} from "@shared";

const noScope: NullScope = { kind: "none" };

function qs(ctx: PageJS.Context): URLSearchParams {
    return new URLSearchParams(ctx.querystring);
}

// /admin/:section? (the new web UI's console sections; the old consoles have /admin only)
export function adminRoute(ctx: PageJS.Context): RouteParams {
    const section: string | undefined = ctx.params?.section;
    return {
        kind: "admin_route",
        scope: noScope,
        ...(section === undefined || section === "" ? {} : { section }),
    };
}
export function profileSummaryRoute(_ctx: PageJS.Context): RouteParams {
    return {
        kind: "profile_summary_route",
        scope: noScope,
    };
}

export function welcomeRoute(_ctx: PageJS.Context): RouteParams {
    return {
        kind: "welcome_route",
        scope: noScope,
    };
}

const TOKEN_ACTIONS = ["send", "receive", "swap"] as const;

// /wallet/:segment? where the segment is a view (send, receive …) or a token's ledger id
export function walletRoute(ctx: PageJS.Context): RouteParams {
    const segment: string | undefined = ctx.params.segment;
    if (segment === undefined || segment === "") {
        return { kind: "wallet_route", scope: noScope, view: "all" };
    }
    if (segment === "recipients") {
        return { kind: "wallet_route", scope: noScope, view: "recipients" };
    }
    const action = TOKEN_ACTIONS.find((a) => a === segment);
    if (action !== undefined) {
        return {
            kind: "wallet_route",
            scope: noScope,
            view: action,
            ledger: qs(ctx).get("token") ?? undefined,
        };
    }
    return { kind: "wallet_route", scope: noScope, view: "token", ledger: segment };
}

export function notificationsRoute(_ctx: PageJS.Context): RouteParams {
    return {
        kind: "notifications_route",
        scope: noScope,
    };
}

export function communitesRoute(_ctx: PageJS.Context): RouteParams {
    return {
        kind: "communities_route",
        scope: noScope,
    };
}

/**
 * A path's query as it came. page.js has already decoded its own `querystring`, so an & or a + in a
 * value, a shared link's say, would be read as the query's own.
 */
export function rawQuery(path: string | undefined): URLSearchParams {
    return new URLSearchParams((path ?? "").split("?").slice(1).join("?"));
}

export function shareRoute(ctx: PageJS.Context): RouteParams {
    const $qs = rawQuery(ctx.path);
    return {
        kind: "share_route",
        title: $qs.get("title") ?? "",
        text: $qs.get("text") ?? "",
        url: $qs.get("url") ?? "",
        scope: noScope,
    };
}

export function blogRoute(ctx: PageJS.Context): RouteParams {
    return {
        kind: "blog_route",
        slug: ctx.params["slug"],
        scope: noScope,
    };
}

export function chatListRoute(scope: ChatListScope) {
    return (_ctx: PageJS.Context): RouteParams => {
        return {
            kind: "chat_list_route",
            scope,
        };
    };
}

export function globalDirectChatSelectedRoute(scope: ChatListScope) {
    return (ctx: PageJS.Context): RouteParams => {
        return chatSelectedRoute(ctx, "direct_chat", scope);
    };
}

export function globalGroupChatSelectedRoute(scope: ChatListScope) {
    return (ctx: PageJS.Context): RouteParams => {
        return chatSelectedRoute(ctx, "group_chat", scope);
    };
}

function createCommunityIdentifier(id: string): CommunityIdentifier {
    return { kind: "community", communityId: id };
}

export function selectedCommunityRoute(ctx: PageJS.Context): RouteParams {
    return {
        kind: "selected_community_route",
        communityId: { kind: "community", communityId: ctx.params["communityId"] },
        scope: { kind: "community", id: createCommunityIdentifier(ctx.params["communityId"]) },
    };
}

export function routeForScope(scope: ChatListScope): string {
    switch (scope.kind) {
        case "community":
            return `/community/${scope.id.communityId}`;
        case "chats":
            return "/chats";
        case "favourite":
            return "/favourite";
        default:
            return "/";
    }
}

export function selectedChannelRoute(fav: boolean) {
    return (ctx: PageJS.Context): RouteParams => {
        // A channel id that isn't an integer (e.g. a domain pasted into the URL) would make
        // BigInt throw during routing, so show the community instead
        const channelId = parseBigInt(ctx.params["channelId"]);
        if (channelId === undefined) {
            return selectedCommunityRoute(ctx);
        }
        const $qs = qs(ctx);
        return {
            kind: "selected_channel_route",
            chatId: {
                kind: "channel",
                communityId: ctx.params["communityId"],
                channelId: Number(toBigInt32(channelId)),
            },
            communityId: { kind: "community", communityId: ctx.params["communityId"] },
            messageIndex: ctx.params["messageIndex"]
                ? Number(ctx.params["messageIndex"])
                : undefined,
            threadMessageIndex: ctx.params["threadMessageIndex"]
                ? Number(ctx.params["threadMessageIndex"])
                : undefined,
            open: $qs.get("open") === "true",
            scope: fav
                ? {
                      kind: "favourite",
                  }
                : { kind: "community", id: createCommunityIdentifier(ctx.params["communityId"]) },
        };
    };
}

function chatSelectedRoute(
    ctx: PageJS.Context,
    chatType: "direct_chat" | "group_chat",
    scope: ChatListScope,
): RouteParams {
    const $qs = qs(ctx);

    const chatId = ctx.params["chatId"] || undefined;

    if (chatId === undefined) {
        return {
            kind: "home_route",
            scope,
        };
    }

    const identifier =
        chatType === "direct_chat"
            ? ({ kind: "direct_chat", userId: chatId } as DirectChatIdentifier)
            : ({ kind: "group_chat", groupId: chatId } as GroupChatIdentifier);

    return {
        kind: "global_chat_selected_route",
        chatId: identifier,
        chatType,
        messageIndex: ctx.params["messageIndex"] ? Number(ctx.params["messageIndex"]) : undefined,
        threadMessageIndex: ctx.params["threadMessageIndex"]
            ? Number(ctx.params["threadMessageIndex"])
            : undefined,
        open: $qs.get("open") === "true",
        scope,
    };
}

export function chatTypeToPath(chatType: ChatType): string {
    return chatType === "direct_chat" ? "user" : "group";
}
