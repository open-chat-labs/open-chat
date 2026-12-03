import {
    applyTranslation,
    BRIDGE_PLATFORM_NAMES,
    bridgedAuthorName,
    bridgedFrom,
    bridgedUserKey,
    formatDuration,
    latestMessageExpired,
    linkedAuthor,
    messageFlagsRestricted,
    ROLE_NONE,
    type BridgedUserSummary,
    type ChatSummary,
    type Message,
    type MessageContent,
    type MessageFormatter,
    type UserLookup,
} from "@client";
import { escapeMarkdown } from "@src/core/markdownRender";

export type PreviewText = {
    /** The app's translator ($_). */
    formatter: MessageFormatter;
    /** The signed-in user's id: their own messages are "You". */
    me: string;
    /** A sender's name as the row shows it (buildDisplayName, unbolded). */
    displayName: (userId: string, kind: "user" | "me" | "webhook") => string;
    /** Messages the reader has had translated (translationsStore). */
    translations: { get(messageId: bigint): string | undefined };
    /** A message's content as text (client.getContentAsText with the formatter). */
    contentText: (content: MessageContent) => string;
    /** The profiles of the accounts bridge bots relay messages from (bridgedUsersStore), by key. */
    bridgedUsers: { get(key: string): BridgedUserSummary | undefined };
    /** The users the app knows (allUsersStore), to find who has linked an account. */
    users: Pick<UserLookup, "get">;
    /**
     * The preview goes through Markdown (the new trees' chat lists): the author's name is escaped
     * (`escapeMarkdown`) so it shows as it is, not as formatting. The old trees' rows leave it out.
     */
    markdown?: boolean;
    /**
     * Whether a user is still being fetched (the chat list's `userLoading`): a latest message from
     * one leaves out its author's name rather than show "Unknown user" (`latestMessagePreviewParts`).
     */
    userLoading?: (userId: string) => boolean;
};

/**
 * A preview with its author apart: whether the author's name is left out of `text` because they're
 * still loading, for the row to show a placeholder in its place.
 */
export type PreviewParts = { text: string; authorLoading: boolean };

/** What naming a message's author needs (see `messageAuthorName`). */
export type AuthorNames = Pick<
    PreviewText,
    "formatter" | "me" | "displayName" | "bridgedUsers" | "users"
>;

/**
 * Who a message is shown as from: you, a webhook, or the user, or for a message a bridge bot
 * relayed, the OpenChat user who linked the account, else the account and its platform, eg.
 * "Nelly (Telegram)".
 */
export function messageAuthorName(
    { sender, senderContext }: Pick<Message, "sender" | "senderContext">,
    { formatter, me, displayName, bridgedUsers, users }: AuthorNames,
): string {
    const from = bridgedFrom(senderContext);
    if (from !== undefined) {
        const summary = bridgedUsers.get(bridgedUserKey(from)!);
        const linked = linkedAuthor(summary, users);
        if (linked !== undefined) {
            return displayName(linked.userId, linked.userId === me ? "me" : "user");
        }
        const platform = BRIDGE_PLATFORM_NAMES[from.kind];
        const name = bridgedAuthorName(summary);
        return name !== undefined
            ? formatter("bridgedUserWithPlatform", { values: { name, platform } })
            : formatter("bridgedUserUnknown", { values: { platform } });
    }
    const userType = senderContext?.kind === "webhook" ? "webhook" : sender === me ? "me" : "user";
    return displayName(sender, userType);
}

/**
 * Whose a message is shown as (their colour, their profile): its sender's, or for one a bridge bot
 * relayed, the OpenChat user's who linked the account, where someone has (as `messageAuthorName`).
 */
export function messageAuthorId(
    { sender, senderContext }: Pick<Message, "sender" | "senderContext">,
    { bridgedUsers, users }: Pick<AuthorNames, "bridgedUsers" | "users">,
): string {
    const from = bridgedFrom(senderContext);
    if (from === undefined) return sender;
    return linkedAuthor(bridgedUsers.get(bridgedUserKey(from)!), users)?.userId ?? sender;
}

/**
 * A message's text as a preview shows it: restricted content as such (moderation), else the
 * reader's translation if they have one, else its content.
 */
export function messageText(
    {
        messageId,
        content,
        moderationFlags,
    }: Pick<Message, "messageId" | "content" | "moderationFlags">,
    { translations, contentText }: Pick<PreviewText, "translations" | "contentText">,
): string {
    const translation = translations.get(messageId);
    return contentText(
        messageFlagsRestricted(moderationFlags)
            ? { kind: "restricted_content" }
            : translation !== undefined
              ? applyTranslation(content, translation)
              : content,
    );
}

/**
 * A chat's latest message as its row shows it, the same in every tree: in a group or channel,
 * after its author (see `messageAuthorName`);
 * a change to disappearing messages as a notice;
 * restricted content as such; a translation if the reader has one; nothing for an external
 * channel, or for a message that has disappeared.
 */
export function latestMessagePreview(
    chat: ChatSummary,
    names: PreviewText,
    now = Date.now(),
): string {
    return latestMessagePreviewParts(chat, names, now).text;
}

/**
 * `latestMessagePreview`, except that a message from a user still loading (`userLoading`) leaves
 * its author out, saying so (`authorLoading`).
 */
export function latestMessagePreviewParts(
    chat: ChatSummary,
    names: PreviewText,
    now = Date.now(),
): PreviewParts {
    const text = (text: string): PreviewParts => ({ text, authorLoading: false });
    const { formatter } = names;
    const external = chat.kind === "channel" && chat.externalUrl !== undefined;
    if (chat.latestMessageIndex === undefined || external) return text("");

    if (
        (chat.latestMessage !== undefined &&
            chat.eventsTtlLastUpdated > chat.latestMessage.timestamp) ||
        (chat.latestMessage === undefined &&
            chat.eventsTTL !== undefined &&
            chat.membership.role !== ROLE_NONE)
    ) {
        return text(
            chat.eventsTTL !== undefined
                ? formatter("disappearingMessages.timeUpdated", {
                      values: { duration: formatDuration(Number(chat.eventsTTL)) },
                  })
                : formatter("disappearingMessages.disabled"),
        );
    }

    if (chat.latestMessage === undefined || latestMessageExpired(chat, now)) return text("");

    const message = chat.latestMessage.event;
    const content = messageText(message, names);

    if (chat.kind === "direct_chat") return text(content);

    if (authorLoading(message, names)) return { text: content, authorLoading: true };

    const author = messageAuthorName(message, names);
    return text(`${names.markdown ? escapeMarkdown(author) : author}: ${content}`);
}

/**
 * Whether a message's author is a user still loading: one shown by their own name (not you, a
 * webhook or a bridged account; see `messageAuthorName`) who isn't in the user store yet.
 */
function authorLoading(
    { sender, senderContext }: Pick<Message, "sender" | "senderContext">,
    { me, userLoading }: Pick<PreviewText, "me" | "userLoading">,
): boolean {
    return (
        userLoading !== undefined &&
        bridgedFrom(senderContext) === undefined &&
        senderContext?.kind !== "webhook" &&
        sender !== me &&
        userLoading(sender)
    );
}
