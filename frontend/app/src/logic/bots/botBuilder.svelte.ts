// Registering a bot, or updating one the user owns, in every tree that has the screens for it: the
// form's fields, what's wrong with them, the definition loaded from the bot's endpoint, and sending
// it. It returns outcomes; each tree shows them.

import {
    emptyBotInstance,
    i18nKey,
    validateBot,
    validBotComponentName,
    validEndpoint,
    MIN_BOT_NAME_LENGTH,
    type BotInstallationLocation,
    type CommunitySummary,
    type ExternalBot,
    type GroupChatSummary,
    type OpenChat,
    type ResourceKey,
    type ValidationErrors,
} from "@client";

const NAME_CHECK_DELAY_MS = 300;

type BuilderClient = Pick<
    OpenChat,
    "checkUsername" | "getBotDefinition" | "registerBot" | "updateRegisteredBot"
>;

export type BotBuilderMode = "register" | "update";

// needed: not asked for since the endpoint last changed
type DefinitionStatus = "needed" | "loading" | "loaded";

type NameCheck =
    | { kind: "unchecked" }
    | { kind: "checking" }
    | { kind: "available" }
    | { kind: "refused"; reason: ResourceKey }
    // the check itself failed: any edit tries it again
    | { kind: "failed" };

export type SubmitOutcome =
    | { kind: "saved" }
    // the form isn't ready, or is already being sent
    | { kind: "not_sent" }
    | { kind: "failed"; message: ResourceKey };

export class BotBuilder {
    #client: BuilderClient;
    #original: ExternalBot;
    #bot = $state() as ExternalBot;
    #nameCheck = $state<NameCheck>({ kind: "unchecked" });
    #nameTimer: ReturnType<typeof setTimeout> | undefined;
    // only the latest check, and the latest load, count
    #nameRun = 0;
    #definitionRun = 0;

    readonly mode: BotBuilderMode;
    #principal = $state("");
    definitionStatus = $state<DefinitionStatus>("needed");
    busy = $state(false);

    errors: ValidationErrors = $derived.by(() => {
        const errors = validateBot(this.#principal, this.#bot, this.mode);
        if (this.#nameCheck.kind === "refused") {
            errors.addErrors("bot_name", this.#nameCheck.reason);
        } else if (this.#nameCheck.kind === "failed") {
            errors.addErrors("bot_name", i18nKey("bots.builder.errors.nameCheckError"));
        }
        return errors;
    });

    valid: boolean = $derived.by(
        () =>
            this.errors.size === 0 &&
            this.definitionStatus === "loaded" &&
            (this.mode === "update" || this.#nameCheck.kind === "available"),
    );

    /** `target` is the bot to update; a user id registers a new one, which that user will own. */
    constructor(client: BuilderClient, target: ExternalBot | { ownerId: string; kind: "new" }) {
        this.#client = client;
        this.mode = target.kind === "new" ? "register" : "update";
        this.#original =
            target.kind === "new" ? emptyBotInstance(target.ownerId) : $state.snapshot(target);
        this.#bot = $state.snapshot(this.#original);
    }

    get bot(): Readonly<ExternalBot> {
        return this.#bot;
    }

    get name(): string {
        return this.#bot.name;
    }

    /** Checked with the backend once typing pauses. */
    set name(value: string) {
        if (value === this.#bot.name) return;
        this.#bot.name = value;
        this.#startNameCheck();
    }

    #startNameCheck(): void {
        const name = this.#bot.name;
        clearTimeout(this.#nameTimer);
        const run = ++this.#nameRun;
        // its own errors say why it can't be used
        if (validBotComponentName(name, MIN_BOT_NAME_LENGTH).length > 0) {
            this.#nameCheck = { kind: "unchecked" };
            return;
        }
        this.#nameCheck = { kind: "checking" };
        this.#nameTimer = setTimeout(() => void this.#checkName(name, run), NAME_CHECK_DELAY_MS);
    }

    #retryNameCheck(): void {
        if (this.#nameCheck.kind === "failed") this.#startNameCheck();
    }

    get principal(): string {
        return this.#principal;
    }

    set principal(value: string) {
        this.#principal = value;
        this.#retryNameCheck();
    }

    get endpoint(): string {
        return this.#bot.endpoint;
    }

    /** A definition belongs to the endpoint it came from: another endpoint needs its own. */
    set endpoint(value: string) {
        if (value === this.#bot.endpoint) return;
        this.#bot.endpoint = value;
        this.#definitionRun++;
        this.definitionStatus = "needed";
        this.#bot.definition = emptyBotInstance("").definition;
        this.#retryNameCheck();
    }

    get ownerId(): string {
        return this.#bot.ownerId;
    }

    set ownerId(userId: string) {
        this.#bot.ownerId = userId;
    }

    get avatarUrl(): string | undefined {
        return this.#bot.avatarUrl;
    }

    set avatarUrl(url: string | undefined) {
        this.#bot.avatarUrl = url;
        this.#retryNameCheck();
    }

    /** Uses a picture once it's been read (`undefined`: it couldn't be); why it can't, if it can't. */
    async readAvatar(
        picture: Promise<{ url: string } | undefined>,
    ): Promise<ResourceKey | undefined> {
        const url = await picture.then(
            (p) => p?.url,
            (err) => {
                console.warn("Couldn't read the bot's picture", err);
                return undefined;
            },
        );
        if (url === undefined) return i18nKey("avatarUpdateFailed");
        this.avatarUrl = url;
        return undefined;
    }

    /** Where a bot being registered can be installed until it's published. */
    get testLocation(): BotInstallationLocation | undefined {
        const status = this.#bot.registrationStatus;
        return status.kind === "private" ? status.location : undefined;
    }

    set testLocation(location: BotInstallationLocation | undefined) {
        this.#bot.registrationStatus = { kind: "private", location };
        this.#retryNameCheck();
    }

    get canLoadDefinition(): boolean {
        return this.definitionStatus !== "loading" && validEndpoint(this.#bot.endpoint);
    }

    /** What's wrong with a command of the definition: the bot has to change it at its endpoint. */
    commandErrors(index: number): ResourceKey[] {
        const path = `command_${index}`;
        const reasons = ["name", "duplicate_params", "conditions"].flatMap((reason) =>
            this.errors.get(`${path}_${reason}`),
        );
        return reasons.length > 0 ? reasons : this.errors.get(path);
    }

    /** Loads the definition from the endpoint; why it couldn't, if it couldn't. */
    async loadDefinition(): Promise<ResourceKey | undefined> {
        if (!this.canLoadDefinition) return undefined;
        this.#retryNameCheck();
        const run = ++this.#definitionRun;
        this.definitionStatus = "loading";
        const resp = await this.#client.getBotDefinition(this.#bot.endpoint);
        // the endpoint has changed since: this is another bot's
        if (run !== this.#definitionRun) return undefined;
        if (resp.kind !== "bot_definition") {
            this.definitionStatus = "needed";
            return i18nKey("bots.builder.errors.definition");
        }
        this.#bot.definition = resp;
        this.definitionStatus = "loaded";
        return undefined;
    }

    async submit(): Promise<SubmitOutcome> {
        if (!this.valid || this.busy) return { kind: "not_sent" };
        this.busy = true;
        try {
            const saved = await (this.mode === "register" ? this.#register() : this.#update());
            if (saved) return { kind: "saved" };
            return {
                kind: "failed",
                message: i18nKey(
                    this.mode === "register"
                        ? "bots.builder.registerFailed"
                        : "bots.update_bot.failed",
                ),
            };
        } finally {
            this.busy = false;
        }
    }

    destroy(): void {
        clearTimeout(this.#nameTimer);
        this.#nameRun++;
        this.#definitionRun++;
    }

    #register(): Promise<boolean> {
        return this.#client.registerBot(this.#principal, $state.snapshot(this.#bot));
    }

    // only what changed, but for the definition, which is always the one just loaded, and the
    // endpoint it came from: the bot's may have changed since the form's copy of it
    #update(): Promise<boolean> {
        const { id, ownerId, avatarUrl, endpoint, definition } = $state.snapshot(this.#bot);
        const original = this.#original;
        return this.#client.updateRegisteredBot(
            id,
            this.#principal === "" ? undefined : this.#principal,
            ownerId === original.ownerId ? undefined : ownerId,
            avatarUrl === original.avatarUrl ? undefined : avatarUrl,
            endpoint,
            definition,
        );
    }

    async #checkName(name: string, run: number): Promise<void> {
        let check: NameCheck;
        try {
            const resp = await this.#client.checkUsername(name, true);
            check =
                resp === "success"
                    ? { kind: "available" }
                    : {
                          kind: "refused",
                          reason: i18nKey(
                              resp === "username_taken"
                                  ? "bots.builder.errors.duplicateName"
                                  : "bots.builder.errors.botNameInvalid",
                          ),
                      };
        } catch {
            check = { kind: "failed" };
        }
        if (run === this.#nameRun) this.#nameCheck = check;
    }
}

/** The bots a user registered: the ones they can update or remove. */
export function ownedBots(bots: Iterable<ExternalBot>, userId: string): ExternalBot[] {
    return [...bots].filter((b) => b.ownerId === userId);
}

export type BotTestLocation = {
    id: string;
    name: string;
    avatarUrl: string;
    isCommunity: boolean;
    location: BotInstallationLocation;
};

/** The communities, then the groups, a new bot can be tested in, each by name. */
export function botTestLocations(
    client: Pick<OpenChat, "communityAvatarUrl" | "groupAvatarUrl">,
    communities: Iterable<CommunitySummary>,
    groups: Iterable<GroupChatSummary>,
): BotTestLocation[] {
    const byName = (a: BotTestLocation, b: BotTestLocation) => a.name.localeCompare(b.name);
    return [
        ...[...communities]
            .map((c) => ({
                id: c.id.communityId,
                name: c.name,
                avatarUrl: client.communityAvatarUrl(c.id.communityId, c.avatar),
                isCommunity: true,
                location: c.id,
            }))
            .sort(byName),
        ...[...groups]
            .map((g) => ({
                id: g.id.groupId,
                name: g.name,
                avatarUrl: client.groupAvatarUrl(g),
                isCommunity: false,
                location: g.id,
            }))
            .sort(byName),
    ];
}
