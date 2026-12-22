export type OCError = {
    kind: "error";
    code: number;
    message: string | undefined;
};

/**
 * An error approving a payment to be pulled from the wallet. The approval comes before anything is
 * paid, so the payment certainly wasn't made, which the same codes sent by a canister can't say.
 */
export type PaymentNotApproved = OCError & { notApproved: true };

export class UnsupportedValueError extends Error {
    constructor(msg: string, value: never) {
        super(`${msg}: ${value}`);
    }
}

// The IC error codes we make decisions on. These do not map onto distinct reject codes - a frozen
// canister is `SysTransient` and one with no wasm module is `CanisterError`, both of which are
// retryable in general - so the specific code has to be used to tell them apart.
// See https://internetcomputer.org/docs/references/execution-errors
export const ICErrorCode = {
    CanisterOutOfCycles: "IC0207", // the canister is frozen
    CanisterNotFound: "IC0301", // the canister has been deleted
    CanisterInstructionLimitExceeded: "IC0522", // the call ran out of instructions
    CanisterMethodNotFound: "IC0536", // the canister has no such method, eg. it hasn't been upgraded
    CanisterWasmModuleNotFound: "IC0537", // the canister has been uninstalled
} as const;

export class HttpError extends Error {
    // The IC error code of the underlying rejection, eg. "IC0301", where the failure was a
    // rejection which carried one. Populated by `toCanisterResponseError`.
    public rejectErrorCode: string | undefined;

    constructor(
        public code: number,
        error: Error,
    ) {
        super(error.message);
        this.stack = error.stack;
        this.name = "HttpError";
    }
}

export class NoMeetingToJoin extends Error {}

export class AuthError extends HttpError {
    constructor(
        public code: number,
        error: Error,
    ) {
        super(code, error);
        this.name = "AuthError";
    }
}

// Errors lose their prototype when they cross the worker boundary (they are serialised with
// `JSON.stringify`), so on the client side they can only be recognised by `name`. These constants
// keep the names the classes set below and the checks which read them in a single place.
export const SESSION_EXPIRY_ERROR_NAME = "SessionExpiryError";
export const INVALID_DELEGATION_ERROR_NAME = "InvalidDelegationError";

export class SessionExpiryError extends HttpError {
    constructor(
        public code: number,
        error: Error,
    ) {
        super(code, error);
        this.name = SESSION_EXPIRY_ERROR_NAME;
    }
}

export class DestinationInvalidError extends HttpError {
    constructor(error: Error) {
        super(404, error);
        this.name = "DestinationInvalidError";
    }
}

// The canister exists but cannot serve the call right now - it is frozen (out of cycles) or has no
// wasm module (uninstalled). Unlike `DestinationInvalidError` this does not mean the canister is
// gone: it may recover once it is topped up or reinstalled. But it cannot recover within the
// lifetime of a single request, so retrying here only stalls the caller.
export class CanisterUnavailableError extends HttpError {
    constructor(error: Error) {
        super(503, error);
        this.name = "CanisterUnavailableError";
    }
}

// Whether the call failed because the canister is gone for good. A deleted group's or community's
// canister is left uninstalled rather than deleted, but either means the same here.
export function isCanisterGoneError(error: unknown): boolean {
    return (
        error instanceof DestinationInvalidError ||
        (error instanceof CanisterUnavailableError &&
            error.rejectErrorCode === ICErrorCode.CanisterWasmModuleNotFound)
    );
}

// The canister has no such method, eg. because it hasn't yet been upgraded to a version which has
// it. Retrying won't change that within the lifetime of a request.
export class CanisterMethodNotFoundError extends HttpError {
    constructor(error: Error) {
        super(501, error);
        this.name = "CanisterMethodNotFoundError";
    }
}

// The canister ran out of instructions handling the call. A retry runs it over much the same
// state, so would only run out again.
export class InstructionLimitExceededError extends HttpError {
    constructor(error: Error) {
        super(500, error);
        this.name = "InstructionLimitExceededError";
    }
}

export class ResponseTooLargeError extends HttpError {
    constructor(
        error: Error,
        public size: number,
        public maxSize: number,
    ) {
        super(500, error);
        this.name = "ResponseTooLargeError";
    }
}

export class InvalidDelegationError extends HttpError {
    constructor(error: Error) {
        super(403, error);
        this.name = INVALID_DELEGATION_ERROR_NAME;
    }
}

export class TypeboxValidationError extends Error {
    constructor(error?: Error) {
        super();
        this.name = "TypeboxValidationError";
        this.message = error?.message ?? "";
        this.stack = error?.stack;
    }
}

// We'll use this is the front end tries to do something that the anonymous user should not be able to do
export class AnonymousOperationError extends Error {
    constructor() {
        super();
        this.name = "AnonymousOperationError";
    }
}

export enum ErrorCode {
    Unknown = 0,

    // NotAuthorized
    InitiatorNotFound = 100,
    InitiatorNotAuthorized = 101,
    InitiatorSuspended = 102,
    InitiatorNotInChat = 103,
    InitiatorNotInCommunity = 104,
    InitiatorLapsed = 105,
    InitiatorBlocked = 106,
    BotNotAuthenticated = 107,

    // Invalid
    ChatNotFound = 200,
    MessageNotFound = 201,
    CommunityNotFound = 202,
    ThreadNotFound = 203,
    CanisterNotFound = 204,
    TargetUserNotFound = 205,
    SwapNotFound = 206,
    BotNotFound = 207,
    OwnerNotFound = 208,
    NewOwnerNotFound = 209,
    InvalidRequest = 210,
    InvalidReaction = 211,
    InvalidPrincipal = 212,
    InvalidAvatar = 213,
    InvalidEndpoint = 214,
    InvalidFlags = 215,
    InvalidTerm = 216,
    InvalidLanguage = 217,
    InvalidAccessGate = 218,
    NameTooShort = 219,
    NameTooLong = 220,
    TermTooShort = 221,
    TermTooLong = 222,
    DescriptionTooLong = 223,
    AlreadyRegistered = 224,
    PrincipalAlreadyUsed = 225,
    AlreadyAdded = 226,
    AlreadySet = 227,
    AlreadyAwarded = 228,
    AlreadyLifetimeDiamondMember = 229,
    AlreadyReported = 230,
    OwnerSuspended = 231,
    NewOwnerSuspended = 232,
    ChatFrozen = 233,
    CommunityFrozen = 234,
    InsufficientFunds = 235,
    PinRequired = 236,
    PinIncorrect = 237,
    TooManyFailedPinAttempts = 238,
    UserLimitReached = 239,
    CannotBlockSelf = 240,
    CannotBlockUser = 241,
    CommunityPublic = 242,
    CommunityNotPublic = 243,
    TargetUserNotInCommunity = 244,
    TargetUserNotInChat = 245,
    NotInitialized = 246,
    Expired = 247,
    DelegationTooOld = 248,
    MalformedSignature = 249,
    PriceMismatch = 250,
    NameTaken = 251,
    TooManyCommands = 252,
    NotDiamondMember = 253,
    UnexpectedIndex = 254,
    NoChange = 255,

    CyclesBalanceTooLow = 257,
    AlreadyInProgress = 258,
    InvalidPublicKey = 259,
    InvalidReferralCode = 260,
    ReferralCodeAlreadyClaimed = 261,
    ReferralCodeExpired = 262,
    UsernameTooShort = 263,
    UsernameTooLong = 264,
    InvalidUsername = 265,
    DisplayNameTooShort = 266,
    DisplayNameTooLong = 267,
    InvalidDisplayName = 268,
    NotInvited = 269,
    CurrencyNotSupported = 270,
    InvalidRoleChange = 271,
    CannotRemoveSelf = 272,
    CannotTipSelf = 273,
    NameReserved = 274,
    RulesTooShort = 275,
    RulesTooLong = 276,
    AvatarTooBig = 277,
    RecipientMismatch = 278,
    NewRegistrationsClosed = 279,
    LastOwnerCannotLeave = 280,
    TooManyInvites = 281,
    CommunityRulesNotAccepted = 282,
    ChatRulesNotAccepted = 283,
    InvalidExternalUrl = 284,
    VideoCallAlreadyEnded = 285,
    TargetUserBlocked = 286,
    MessageIdAlreadyExists = 287,
    ReplicaNotUpToDate = 288,
    InvalidMessageContent = 289,
    TransferCannotBeZero = 290,
    NoActiveStreak = 291,
    TextTooLong = 292,
    MessageHardDeleted = 293,
    InvalidMessageType = 294,
    TooManyUsers = 296,
    VideoCallNotFound = 297,
    PrizeNotFound = 298,
    PrizeEnded = 299,
    PrizeFullyClaimed = 300,
    PrizeAlreadyClaimed = 301,
    PrizeLedgerError = 302,
    InvalidName = 303,
    UserGroupNotFound = 304,
    ChatNotPublic = 305,
    PollNotFound = 306,
    PollEnded = 307,
    PollOptionNotFound = 308,
    CannotChangeVote = 309,
    AlreadyImportingIntoAnotherCommunity = 310,
    InvalidSignature = 311,
    TransferFailed = 312,
    GroupAlreadyBeingImported = 313,
    BannerTooBig = 314,
    CannotChangeRoleOfLastOwner = 315,
    CannotMakeBotOwner = 316,
    MessageAlreadyFinalized = 317,
    MaxGroupsCreated = 318,
    MaxCommunitiesCreated = 319,
    Throttled = 320,
    InvalidChannelName = 321,
    ApprovalFailed = 322,
    TransferCannotBeToSelf = 323,
    DateInThePast = 324,
    SwapFailed = 325,
    PinTooShort = 326,
    PinTooLong = 327,
    SwapStatusOpen = 328,
    SwapStatusCancelled = 329,
    SwapStatusExpired = 330,
    SwapStatusReserved = 331,
    SwapStatusAccepted = 332,
    SwapStatusCompleted = 333,
    NoEligibleNeurons = 334,
    ProposalNotFound = 335,
    ProposalNotAcceptingVotes = 336,
    IdentityLinkRequestNotFound = 337,
    InvalidBotActionScope = 338,
    WebhookNotFound = 339,
    InvalidWebhook = 340,
    InvalidOriginatingCanister = 341,
    LinkingCodeNotFound = 342,
    MaxLinkedIdentitiesLimitReached = 343,
    ItemNotFound = 344,
    AmountNotSpecified = 345,
    ProfileBackgroundTooBig = 346,
    LedgerNotFound = 347,
    PrizeUserNotElligible = 348,
    NoEventsToDelete = 349,
    InsufficientAllowance = 350,
    LimitReached = 354,
    UserMovedToNewSubnet = 355,

    // InternalError
    C2CError = 500,

    // Impossible (supposedly)
    Impossible = 600,
}
