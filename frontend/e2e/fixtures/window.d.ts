// What the suite uses of the app's OC_E2E hook (app/src/utils/openchatClient.ts): the user's own
// OpenChat client. Only the members the suite calls are declared, in the shapes it relies on.
type GroupId = { kind: "group_chat"; groupId: string };
type DirectChatId = { kind: "direct_chat"; userId: string };
type ChannelId = { kind: "channel"; communityId: string; channelId: number };

declare global {
    interface Window {
        /** The user's referrals in the community open, as gates.spec.ts reads them */
        __e2eReferrals?: string[];
        __ocTest?: {
            client: {
                getCurrentUser(): Promise<{
                    kind: string;
                    userId?: string;
                    cryptoAccount?: string;
                    diamondStatus?: { kind: string; expiresAt?: bigint; subscription?: string };
                }>;
                /** Emails a sign-in link: replaced where a spec needs one, as the local backend can't */
                generateMagicLink: () => Promise<{
                    kind: "success";
                    userKey: Uint8Array;
                    code: string;
                    expiration: bigint;
                }>;
                /** Who the user's own wallet belongs to */
                OcIdentityPrincipal: string;
                setPinNumber(
                    verification: { kind: "no_verification" },
                    newPin: string,
                ): Promise<{ kind: string }>;
                loadSavedCryptoAccounts(): Promise<{ name: string; account: string }[]>;
                saveCryptoAccount(account: {
                    name: string;
                    account: string;
                }): Promise<{ kind: string }>;
                setWalletConfig(config: {
                    kind: "manual_wallet";
                    tokens: Set<string>;
                }): Promise<boolean>;
                getExternalAchievements(): Promise<Record<string, unknown>[]>;
                diamondMembershipFees(): Promise<
                    { token: string; oneMonth: bigint; lifetime: bigint }[]
                >;
                claimDailyChit(): Promise<{ kind: string }>;
                payForDiamondMembership(
                    ledger: string,
                    duration: "one_month" | "lifetime",
                    recurring: boolean,
                    expectedPriceE8s: bigint,
                ): Promise<{ kind: string }>;
                createCandidateGroup(
                    level: "group",
                    embeddedContent: boolean,
                ): Record<string, unknown> & { name: string };
                createGroup(
                    candidate: Record<string, unknown> & { level: "channel" },
                    invitees: string[],
                ): Promise<{ kind: string; chatId?: ChannelId }>;
                createGroup(
                    candidate: Record<string, unknown>,
                    invitees: string[],
                ): Promise<{ kind: string; chatId?: GroupId }>;
                inviteUsers(id: GroupId, userIds: string[]): Promise<boolean>;
                updateGroup(
                    original: Record<string, unknown>,
                    candidate: Record<string, unknown>,
                ): Promise<{ kind: string }>;
                pinMessage(chatId: GroupId, messageIndex: number): Promise<boolean>;
                setSelectedChat(chatId: GroupId, ...rest: unknown[]): Promise<void>;
                archiveChat(chatId: GroupId, narrow: boolean): Promise<boolean>;
                addToFavourites(chatId: GroupId | ChannelId): Promise<boolean>;
                isPreviewing(chatId: GroupId): boolean;
                joinGroup(chat: object): Promise<{ kind: string; reason?: string }>;
                lookupChatSummary(chatId: GroupId | ChannelId):
                    | {
                          name?: string;
                          blobReference?: unknown;
                          membership?: {
                              role: number;
                              readByMeUpTo?: number;
                              latestThreads?: { readUpTo?: number }[];
                          };
                          permissions?: { mentionAllMembers: number };
                          latestMessage?: { event: { messageIndex: number; messageId: bigint } };
                          gateConfig?: {
                              gate: { kind: string; operator?: string; gates?: object[] };
                              expiry?: bigint;
                          };
                      }
                    | undefined;
                tipMessage(
                    context: { chatId: GroupId },
                    message: { messageId: bigint },
                    transfer: Record<string, unknown>,
                ): Promise<{ kind: string }>;
                /** A platform moderator's: whether the flags (ModerationFlags) were set */
                setGroupModerationFlags(groupId: string, flags: number): Promise<boolean>;
                setCommunityModerationFlags(communityId: string, flags: number): Promise<boolean>;
                /** Which restricted content to show (ModerationFlags): gives what's then shown */
                setModerationFlags(flags: number): Promise<number>;
                /** A platform operator's: what a premium item (PremiumItem) costs in CHIT */
                setPremiumItemCost(item: number, chitCost: number): Promise<unknown>;
                reportedMessages(userId: string | undefined): Promise<string>;
                registerWebhook(
                    chatId: GroupId,
                    name: string,
                    avatarUrl: string | undefined,
                ): Promise<{ id: string; secret: string } | undefined>;
                exploreBots(
                    searchTerm: string | undefined,
                    pageIndex: number,
                    pageSize: number,
                    location: GroupId | DirectChatId | undefined,
                    excludeInstalled: boolean,
                ): Promise<{ kind: string; matches?: { id: string; name: string }[] }>;
                installBot(
                    location: GroupId,
                    botId: string,
                    grantedPermissions: {
                        command: Record<string, string[]>;
                        autonomous: undefined;
                    },
                ): Promise<boolean>;
                uninstallBot(id: GroupId, botId: string): Promise<boolean>;
                getBotDefinition(endpoint: string): Promise<{ kind: string }>;
                registerBot(principal: string, bot: Record<string, unknown>): Promise<boolean>;
                removeBot(botId: string): Promise<boolean>;
                refreshAccountBalance(
                    ledger: string,
                    allowCached?: boolean,
                ): Promise<bigint | undefined>;
                createCommunity(
                    candidate: {
                        community: Record<string, unknown>;
                        rules: Record<string, unknown>;
                    },
                    defaultChannels: string[],
                    invitees: string[],
                ): Promise<{ kind: string; id?: { kind: "community"; communityId: string } }>;
                getCommunitySummary(id: { kind: "community"; communityId: string }): Promise<
                    | {
                          channels: { id: ChannelId; name: string; blobReference?: unknown }[];
                          avatar: { blobReference?: { blobId: bigint } };
                          banner: { blobReference?: { blobId: bigint } };
                          primaryLanguage: string;
                          gateConfig?: { gate: Record<string, unknown> };
                      }
                    | undefined
                >;
                setMemberDisplayName(
                    id: { kind: "community"; communityId: string },
                    displayName: string | undefined,
                ): Promise<{ kind: string }>;
                deleteGroup(chatId: ChannelId, narrow: boolean): Promise<boolean>;
                changeRole(
                    chatId: GroupId,
                    userId: string,
                    newRole: number,
                    oldRole: number,
                ): Promise<boolean>;
                removeMember(chatId: GroupId, userId: string): Promise<{ kind: string }>;
                sendContent(
                    context: { chatId: GroupId | DirectChatId },
                    content: Record<string, unknown>,
                ): Promise<{ kind: string }>;
                forwardMessageToChats(
                    chatIds: (GroupId | DirectChatId)[],
                    msg: {
                        content: Record<string, unknown>;
                        blockLevelMarkdown: boolean;
                        ogPreviews: [];
                    },
                    note: string,
                ): Promise<{ kind: string }>;
                setUserAvatar(data: Uint8Array, url: string): Promise<bigint | undefined>;
                setBlockedInDirectChat(userId: string, blocked: boolean): Promise<unknown>;
                createAccountLinkingCode(): Promise<{ value: string } | undefined>;
                getAuthenticationPrincipals(): Promise<unknown[]>;
                /** A platform moderator's: whether the user was suspended */
                suspendUser(userId: string, reason: string): Promise<boolean>;
                openThread(...args: unknown[]): void;
                markAllReadForCurrentScope(): void;
                /** A platform operator's, done once `confirmProtectedAction` is another one's */
                proposeSetInternalModerationChannel(channel: {
                    communityId: string;
                    channelId: number;
                }): Promise<{ actionId: bigint } | undefined>;
                proposeSetVaultReviewers(
                    userIds: string[],
                ): Promise<{ actionId: bigint } | undefined>;
                confirmProtectedAction(actionId: bigint): Promise<{ kind: string }>;
            };
        };
        /** A platform moderator's console hooks (app/src/logic/moderation/consoleHooks.ts) */
        platformModerator?: { deleteFrozenGroup(chatId: string): Promise<void> };
        /** The app's last call to `setSelectedChat`, where a spec records it */
        __ocSelecting?: Promise<void>;
    }
}

export {};
