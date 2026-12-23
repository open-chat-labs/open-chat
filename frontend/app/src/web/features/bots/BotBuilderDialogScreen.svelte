<!-- A bot developer's own bots (#10984): registering one, updating one or removing one, from the
     built-in /register_bot, /update_bot and /remove_bot, and Register a bot on the settings' Bot
     configuration page. The form is every tree's (BotBuilder, logic/bots): its definition is
     loaded from its endpoint before it can be sent. Updating and removing first ask which bot, of
     those the user owns; removing asks to confirm.
     TODO(design): the design has none of these; DialogShell with the library's fields. -->
<script lang="ts">
    import {
        allUsersStore,
        botOwnerCandidates,
        botState,
        communitiesStore,
        currentUserIdStore,
        emptyExternalBotPermissions,
        serverDirectChatsStore,
        serverGroupChatsStore,
        type ExternalBot,
        type OpenChat,
        type ResourceKey,
    } from "@client";
    import Avatar from "@openchat/ui/src/lib/components/Avatar.svelte";
    import Banner from "@openchat/ui/src/lib/components/Banner.svelte";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import ConfirmDialog from "@openchat/ui/src/lib/components/ConfirmDialog.svelte";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import MemberRow from "@openchat/ui/src/lib/components/MemberRow.svelte";
    import SelectInput from "@openchat/ui/src/lib/components/SelectInput.svelte";
    import TextInput from "@openchat/ui/src/lib/components/TextInput.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import { i18nKey, interpolateNewUi } from "@src/i18n/i18n";
    import { BotBuilder, botTestLocations, ownedBots } from "@src/logic/bots/botBuilder.svelte";
    import { grantedPermissionLabels } from "@src/logic/bots/botPermissions";
    import { swatchFor } from "@src/logic/swatch";
    import { toastStore } from "@src/stores/toast";
    import { AVATAR_SIZE, cropCentred } from "@src/utils/imageCrop";
    import { getContext, onDestroy, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import type { DialogProps, LocalDialog } from "../app/dialogs";
    import { botRow } from "../group/group.adapter";

    let { dialog, onClose }: DialogProps<Extract<LocalDialog, { kind: "bot_builder" }>> = $props();

    const client = getContext<OpenChat>("client");
    const mode = untrack(() => dialog.mode);

    // the form, once there's a bot to fill it in for; none while an owned bot is being picked
    let form = $state.raw(
        mode === "register"
            ? new BotBuilder(client, { kind: "new", ownerId: currentUserIdStore.value })
            : undefined,
    );
    let toRemove = $state.raw<ExternalBot>();
    let removing = $state(false);
    let error = $state<ResourceKey>();
    let closed = false;
    onDestroy(() => {
        closed = true;
        form?.destroy();
    });

    const owned = $derived(ownedBots(botState.externalBots.values(), $currentUserIdStore));
    const title = $derived.by(() => {
        if (mode === "register") return $_("bots.builder.title");
        if (mode === "remove") return $_("bots.update_bot.remove");
        return form === undefined
            ? $_("bots.update_bot.select")
            : $_("bots.update_bot.title", { values: { name: form.name } });
    });

    const testLocations = $derived(
        botTestLocations(client, $communitiesStore.values(), $serverGroupChatsStore.values()),
    );
    const testLocationOptions = $derived([
        { value: "", label: $_("bots.builder.noTestContext") },
        ...testLocations.map((l) => ({
            value: l.id,
            label: `${l.name} (${$_(l.isCommunity ? "level.community" : "level.group")})`,
        })),
    ]);
    let testLocationId = $state("");

    const ownerOptions = $derived(
        botOwnerCandidates($serverDirectChatsStore, $allUsersStore, $currentUserIdStore).map(
            (u) => ({ value: u.userId, label: `@${u.username}` }),
        ),
    );

    // what it may do by itself, in the app's words
    const autonomousPermissions = $derived(
        grantedPermissionLabels(
            {
                command: emptyExternalBotPermissions(),
                autonomous: form?.bot.definition.autonomousConfig?.permissions,
            },
            (scope, name) =>
                $_(
                    scope === "message"
                        ? `permissions.messagePermissions.${name}`
                        : `permissions.${name}`,
                ),
        ),
    );

    // why a field can't be used, once something's been typed in it
    function problem(typed: string, field: string): string {
        const reason = form?.errors.get(field)[0];
        return typed === "" || reason === undefined ? "" : interpolateNewUi($_, reason);
    }

    // nothing closes it while it's on its way: its outcome has to be seen
    const busy = $derived(removing || form?.busy === true);

    function pickBot(bot: ExternalBot) {
        if (mode === "remove") toRemove = bot;
        else form = new BotBuilder(client, bot);
    }

    function pickTestLocation(id: string) {
        testLocationId = id;
        if (form) form.testLocation = testLocations.find((l) => l.id === id)?.location;
    }

    let fileInput = $state<HTMLInputElement>();

    async function avatarPicked(e: Event & { currentTarget: HTMLInputElement }) {
        const input = e.currentTarget;
        const file = input.files?.[0];
        if (file === undefined || form === undefined) return;
        try {
            const cropped = await cropCentred(file, AVATAR_SIZE);
            if (cropped !== undefined) form.avatarUrl = cropped.url;
        } catch (err) {
            console.warn("Couldn't read the bot's picture", err);
        } finally {
            // the same file can be picked again
            input.value = "";
        }
    }

    async function loadDefinition() {
        error = undefined;
        error = await form?.loadDefinition();
    }

    async function submit() {
        error = undefined;
        const outcome = await form?.submit();
        if (outcome?.kind === "saved" && !closed) onClose();
        if (outcome?.kind === "failed") failed(outcome.message);
    }

    async function remove(bot: ExternalBot) {
        removing = true;
        const removed = await client.removeBot(bot.id);
        removing = false;
        if (!removed) {
            toRemove = undefined;
            failed(i18nKey("bots.manage.removeFailed"));
        } else if (!closed) {
            onClose();
        }
    }

    // Back can still take the dialog away
    function failed(message: ResourceKey) {
        if (closed) toastStore.showFailureToast(message);
        else error = message;
    }
</script>

{#if toRemove !== undefined}
    {@const bot = toRemove}
    <ConfirmDialog
        title={$_("bots.update_bot.removeConfirm", { values: { name: bot.name } })}
        body={$_("bots.update_bot.removeWarning")}
        confirmLabel={$_("bots.manage.remove")}
        busy={removing}
        onConfirm={() => void remove(bot)}
        onClose={() => (toRemove = undefined)} />
{:else}
    <DialogShell {title} width={560} height="auto" onClose={busy ? undefined : onClose}>
        <div class="form">
            <div class="fields">
                {#if form === undefined}
                    {#each owned as bot (bot.id)}
                        <MemberRow {...botRow(bot)} showMenu={false} onClick={() => pickBot(bot)} />
                    {:else}
                        <p class="note">{$_("bots.update_bot.nobots")}</p>
                    {/each}
                {:else}
                    {@const builder = form}
                    <div class="avatar">
                        <Avatar
                            size={64}
                            color={swatchFor(builder.bot.id)}
                            url={builder.avatarUrl} />
                        <Button
                            label={$_("bots.builder.iconLabel")}
                            variant="secondary"
                            icon="edit"
                            onClick={() => fileInput?.click()} />
                        <input
                            hidden
                            type="file"
                            accept=".jpg, .jpeg, .png, .gif, .svg"
                            onchange={avatarPicked}
                            bind:this={fileInput} />
                    </div>
                    {#if mode === "register"}
                        <TextInput
                            label={$_("bots.builder.nameLabel")}
                            placeholder={$_("bots.builder.namePlaceholder")}
                            help={$_("bots.builder.nameRules")}
                            value={builder.name}
                            error={problem(builder.name, "bot_name")}
                            onInput={(v) => (builder.name = v.slice(0, 25))} />
                    {/if}
                    <TextInput
                        label={$_("bots.builder.principalLabel")}
                        placeholder={$_(
                            mode === "update"
                                ? "bots.builder.editPrincipalPlaceholder"
                                : "bots.builder.principalPlaceholder",
                        )}
                        help={$_("bots.builder.principalRules")}
                        mono
                        paste
                        value={builder.principal}
                        error={problem(builder.principal, "bot_principal")}
                        onInput={(v) => (builder.principal = v)} />
                    {#if mode === "register"}
                        <SelectInput
                            label={$_("bots.builder.testContext")}
                            help={$_("bots.builder.testContextExplanation")}
                            value={testLocationId}
                            options={testLocationOptions}
                            onChange={pickTestLocation} />
                    {:else}
                        <SelectInput
                            label={$_("bots.builder.ownerLabel")}
                            help={$_("bots.builder.ownerRules")}
                            value={builder.ownerId}
                            options={ownerOptions}
                            onChange={(v) => (builder.ownerId = v)} />
                    {/if}
                    <div class="endpoint">
                        <TextInput
                            label={$_("bots.builder.endpointLabel")}
                            placeholder="https://my_openchat_bot"
                            help={$_("bots.builder.endpointRules")}
                            mono
                            value={builder.endpoint}
                            valid={builder.definitionStatus === "loaded"}
                            error={problem(builder.endpoint, "bot_endpoint")}
                            onInput={(v) => (builder.endpoint = v)} />
                        <Button
                            label={$_("bots.add.loadDefinition")}
                            variant="secondary"
                            icon="refresh"
                            busy={builder.definitionStatus === "loading"}
                            disabled={!builder.canLoadDefinition}
                            onClick={() => void loadDefinition()} />
                    </div>
                    {#if builder.definitionStatus === "loaded"}
                        {@const definition = builder.bot.definition}
                        <div class="definition">
                            <span class="label">{$_("bots.builder.descLabel")}</span>
                            <Markdown inline={false} text={definition.description} />
                            {#if definition.commands.length > 0}
                                <span class="label">{$_("bots.builder.commandsLabel")}</span>
                                {#each definition.commands as command, i}
                                    <div>
                                        <span class="command">/{command.name}</span>
                                        {command.description ?? ""}
                                        {#each builder.commandErrors(i) as reason}
                                            <p class="note bad">{interpolateNewUi($_, reason)}</p>
                                        {/each}
                                    </div>
                                {/each}
                            {/if}
                            {#if autonomousPermissions.length > 0}
                                <span class="label"
                                    >{$_("bots.builder.autonomousPermissionsLabel")}</span>
                                <span>{autonomousPermissions.join(", ")}</span>
                            {/if}
                            {#each ["no_commands", "duplicate_commands"] as path}
                                {#each builder.errors.get(path) as reason}
                                    <p class="note bad">{interpolateNewUi($_, reason)}</p>
                                {/each}
                            {/each}
                        </div>
                    {/if}
                {/if}
            </div>
            {#if error !== undefined}
                <Banner tone="danger" text={interpolateNewUi($_, error)} />
            {/if}
            {#if form !== undefined}
                <div class="actions">
                    <Button
                        label={$_("cancel")}
                        variant="secondary"
                        disabled={busy}
                        onClick={onClose} />
                    <Button
                        label={$_(
                            mode === "update" ? "bots.update_bot.action" : "bots.add.action",
                        )}
                        busy={form.busy}
                        disabled={!form.valid}
                        onClick={() => void submit()} />
                </div>
            {/if}
        </div>
    </DialogShell>
{/if}

<style lang="scss">
    .form {
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
        min-width: 0;
        min-height: 0;
    }

    .fields {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
    }

    .avatar {
        display: flex;
        align-items: center;
        gap: var(--space-16);
    }

    .endpoint {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--space-8);

        :global(> :first-child) {
            align-self: stretch;
        }
    }

    .definition {
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
        padding: var(--space-14) var(--space-16);
        overflow-wrap: anywhere;
        border-radius: var(--radius-lg);
        background: var(--overlay-1);
        font: var(--weight-regular) var(--text-md) / 1.5 var(--font-sans);
        color: var(--ink-2);

        :global(.markdown-wrapper p) {
            margin: 0;
        }
    }

    .label {
        font: var(--weight-semibold) var(--text-md) / 1.2 var(--font-sans);
        color: var(--ink);
    }

    .command {
        font-family: var(--font-mono);
        color: var(--ink);
    }

    .note {
        margin: 0;
        font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
        color: var(--ink-3);

        &.bad {
            color: var(--status-danger);
        }
    }

    .actions {
        display: flex;
        justify-content: flex-end;
        gap: var(--space-8);
    }
</style>
