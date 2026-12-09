import type {
    ChannelIdentifier,
    ChatIdentifier,
    ChatSummary,
    ChitEarnedGate,
    ChitEvent,
    CommandDefinition,
    CommunityIdentifier,
    CommunitySummary,
    DailyResultContent,
    DirectChatIdentifier,
    DirectChatSummary,
    EnhancedReplyContext,
    EphemeralMessageEvent,
    EventWrapper,
    ExternalBot,
    FullWebhookDetails,
    GrantedBotPermissions,
    GroupChatSummary,
    ImageContent,
    Level,
    MemeFighterContent,
    Message,
    MessageContext,
    MultiUserChat,
    MultiUserChatIdentifier,
    NamedAccount,
    NeuronGate,
    Notification,
    PaymentGate,
    PollContent,
    ReadonlySet,
    ResourceKey,
    TokenBalanceGate,
    UpdatedRules,
    UserGroupDetails,
    VideoCallType,
    VideoContent,
} from "..";

export type PubSubEvents = {
    // `answer`: the user answered on the native ring, which already chose this call over any
    // call in progress
    startVideoCall: {
        chatId: ChatIdentifier;
        callType: VideoCallType;
        join: boolean;
        answer?: boolean;
    };
    hangup: undefined;
    askToSpeak: undefined;
    chatWith: DirectChatIdentifier;
    showInviteGroupUsers: boolean;
    replyPrivatelyTo: EnhancedReplyContext;
    showGroupMembers: undefined;
    addGroupMembers: undefined;
    addCommunityMembers: undefined;
    upgrade: undefined;
    verifyHumanity: undefined;
    deleteChat: MultiUserChat;
    deleteCommunityMobile: CommunitySummary;
    deleteDirectChat: {
        kind: "delete_direct_chat";
        chatId: DirectChatIdentifier;
        blockUser: boolean;
    };
    deleteGroup: {
        kind: "delete";
        chatId: MultiUserChatIdentifier;
        level: Level;
        doubleCheck: { challenge: ResourceKey; response: ResourceKey };
        after?: () => void;
    };
    deleteCommunity: {
        kind: "delete_community";
        communityId: CommunityIdentifier;
        doubleCheck: { challenge: ResourceKey; response: ResourceKey };
    };
    communityDetails: CommunitySummary;
    editCommunity: CommunitySummary;
    leaveCommunity: {
        kind: "leave_community";
        communityId: CommunityIdentifier;
    };
    makeProposal: undefined;
    leaveGroup: {
        kind: "leave";
        chatId: MultiUserChatIdentifier;
        level: Level;
    };
    newGroup: undefined;
    wallet: undefined;
    profile: undefined;
    claimDailyChit: undefined;
    dailyPuzzle: { gameId?: string };
    shareDailyResult: DailyResultContent;
    joinGroup: MultiUserChat;
    createCommunity: undefined;
    // The client couldn't bring an archived chat with unread messages out of the archive
    unarchiveChatFailed: undefined;
    forward: Message;
    shareMessage: unknown;
    toggleMuteNotifications: {
        chatId: ChatIdentifier;
        mute: boolean | undefined;
        muteAtEveryone: boolean | undefined;
    };
    newChannel: boolean;
    successfulImport: ChannelIdentifier;
    showProposalFilters: undefined;
    convertGroupToCommunity: GroupChatSummary;
    convertedGroupToCommunity: { name: string; channelId: ChannelIdentifier };
    clearSelection: undefined;
    editGroup: { chat: MultiUserChat; rules: UpdatedRules | undefined };
    updateGroup: undefined;
    videoCallMessageUpdated: { chatId: ChatIdentifier; messageId: bigint };
    chatUpdated: MessageContext;
    sendingMessage: MessageContext;
    // A message refused for the rules, which the user then turned down, went back into this chat's
    // (or thread's) draft: its composer starts again from the draft (#10900)
    draftRestored: MessageContext;
    sentMessage: {
        context: MessageContext;
        event: EventWrapper<Message>;
    };
    userLoggedIn: string;
    reactionSelected: { messageId: bigint; kind: "add" | "remove" };
    userSuspensionChanged: undefined;
    // The chats have caught up after the app started or came back to the foreground
    chatsCaughtUp: undefined;
    // The current user has a new user id, their account having been deleted and a new one created on
    // the same principal
    currentUserIdChanged: undefined;
    sessionExpired: undefined;
    selectedChatInvalid: undefined;
    chitEarned: ChitEvent[];
    sendMessageFailed: boolean;
    summonWitch: undefined;
    registerBot: undefined;
    updateBot: undefined;
    removeBot: undefined;
    registerWebhook: MultiUserChat;
    updateWebhook: { chat: MultiUserChat; hook: FullWebhookDetails };
    regenerateWebhook: { chat: MultiUserChat; hook: FullWebhookDetails };
    // Published before a message window load applies any of its events, so the
    // list can position on the target in the same flush the events render
    loadingMessageWindow: {
        context: MessageContext;
        messageIndex: number;
    };
    loadedMessageWindow: {
        context: MessageContext;
        // undefined: the load ended without a window (failed, or fell back to
        // the latest messages)
        messageIndex: number | undefined;
        initialLoad: boolean;
    };
    loadedNewMessages: MessageContext;
    loadedPreviousMessages: {
        context: MessageContext;
        initialLoad: boolean;
    };
    createPoll: MessageContext;
    pollPublicVotes: { content: PollContent; senderId: string };
    createPrize: MessageContext;
    attachGif: [MessageContext, string];
    tokenTransfer: {
        context: MessageContext;
        ledger?: string;
        amount?: bigint;
    };
    createTestMessages: [MessageContext, number];
    searchChat: string;
    remoteVideoCallStarted: {
        chatId: ChatIdentifier;
        userId: string;
        messageId: bigint;
        currentUserIsParticipant: boolean;
        callType: VideoCallType;
        timestamp: bigint;
    };
    remoteVideoCallEnded: bigint;
    notification: Notification;
    noAccess: undefined;
    restrictedContent: undefined;
    notFound: undefined;
    ephemeralMessage: EphemeralMessageEvent;
    copyUrl: undefined;
    suspendUser: string;
    userProfileChatsAndVideo: undefined;
    appSettings: undefined;
    userInformation: undefined;
    userProfileShare: undefined;
    userProfileAbout: undefined;
    userProfileCacheManagement: undefined;
    userProfileBotConfig: undefined;
    userProfileDeleteAccount: undefined;
    userProfileAppearance: undefined;
    userProfileChitRewards: undefined;
    userProfileCommunitySettings: undefined;
    userProfileLinkedAccounts: undefined;
    userProfileVerify: undefined;
    closeModalPage: undefined;
    closeThread: undefined;
    closeModalStack: undefined;
    navigateTo: { url: string; intent?: "in-app" | "notification" | "auto" };
    updateGroupDetails: undefined;
    updateRules: unknown;
    updateAccessGates: unknown;
    updateGroupPermissions: undefined;
    updateCommunityPermissions: undefined;
    updateNeuronGates: unknown;
    updatePaymentGates: unknown;
    updateTokenBalanceGates: unknown;
    accessGatesLearnMore: undefined;
    updateNeuronGate: {
        data: unknown;
        gate: NeuronGate;
    };
    updatePaymentGate: { data: unknown; gate: PaymentGate };
    updateChitGate: { data: unknown; gate: ChitEarnedGate };
    updateTokenBalanceGate: { data: unknown; gate: TokenBalanceGate };
    updateCommunity: undefined;
    updateCommunityChannels: undefined;
    newMessage: undefined;
    directChatDetails: DirectChatSummary;
    groupChatDetails: MultiUserChat;
    tokenPage: unknown;
    receiveToken: unknown;
    sendToken: unknown;
    swapToken: unknown;
    manageRecipients: undefined;
    addRecipient: { account?: NamedAccount; onComplete: () => void };
    editRecipient: { account: NamedAccount; onComplete: () => void };
    walletSettings: undefined;
    showThreads: undefined;
    openThread: { chat: ChatSummary; msg: EventWrapper<Message> };
    showMembers: {
        collection: MultiUserChat | CommunitySummary;
        view: "members" | "add" | "lapsed" | "blocked";
    };
    showUserGroups: undefined;
    showUserGroup: UserGroupDetails;
    editUserGroup: UserGroupDetails;
    inviteAndShare: { collection: MultiUserChat | CommunitySummary; view: "invite" | "share" };
    showBots: MultiUserChat | CommunitySummary;
    showBot: {
        bot: ExternalBot;
        collection?: ChatSummary | CommunitySummary;
        grantedPermissions?: GrantedBotPermissions;
    };
    installBot: {
        bot: ExternalBot;
        collection: ChatSummary | CommunitySummary;
        installedWithPermissions?: GrantedBotPermissions;
    };
    showPinned: { chat: MultiUserChat; pinned: ReadonlySet<number> };
    showVideoCallParticipants: {
        chatId: MultiUserChatIdentifier;
        messageId: bigint;
        isOwner: boolean;
    };
    evaluateCommunityAccessGate: undefined;
    evaluateGroupAccessGate: undefined;
    streakInsurance: undefined;
    createSwap: { fromLedger: string; ctx: MessageContext };
    viewBotCommand: CommandDefinition;
    architecture: undefined;
    focusImage: ImageContent | MemeFighterContent;
    playVideo: VideoContent;
};
