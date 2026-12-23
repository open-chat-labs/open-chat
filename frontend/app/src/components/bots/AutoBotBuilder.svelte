<script lang="ts">
    import {
        allUsersStore,
        botOwnerCandidates,
        currentUserIdStore,
        iconSize,
        serverDirectChatsStore,
        type BotDefinition,
        type CommandDefinition,
    } from "@client";
    import Reload from "svelte-material-icons/Reload.svelte";
    import { i18nKey } from "../../i18n/i18n";
    import { toastStore } from "../../stores/toast";
    import type { BotBuilder } from "@src/logic/bots/botBuilder.svelte";
    import EditableAvatar from "../EditableAvatar.svelte";
    import ErrorMessage from "../ErrorMessage.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import SingleUserSelector from "../home/SingleUserSelector.svelte";
    import HoverIcon from "../HoverIcon.svelte";
    import Legend from "../Legend.svelte";
    import Tabs, { type Tab } from "../Tabs.svelte";
    import Translatable from "@shared_components/Translatable.svelte";
    import BotCommands from "./BotCommands.svelte";
    import BotPermissionViewer from "./BotPermissionViewer.svelte";
    import CommandViewer from "./CommandViewer.svelte";
    import InstallationLocationSelector from "./InstallationLocationSelector.svelte";
    import ValidatingInput from "./ValidatingInput.svelte";

    interface Props {
        form: BotBuilder;
    }

    let { form }: Props = $props();
    let mode = $derived(form.mode);
    let errors = $derived(form.errors);
    let selectedCommand = $state<CommandDefinition | undefined>(undefined);
    let selectedCommandIndex = $state<number | undefined>(undefined);
    const debug = $state(false);
    let showNext = $derived(
        selectedCommandIndex !== undefined &&
            selectedCommandIndex < form.bot.definition.commands.length - 1,
    );
    let showPrev = $derived(selectedCommandIndex !== undefined && selectedCommandIndex > 0);
    let ownerCandidates = $derived(
        botOwnerCandidates($serverDirectChatsStore, $allUsersStore, $currentUserIdStore),
    );

    function traverseCommand(add: number) {
        if (selectedCommandIndex === undefined) return;

        selectedCommandIndex += add;
        selectedCommand = form.bot.definition.commands[selectedCommandIndex];
        if (selectedCommand === undefined) {
            selectedCommandIndex = undefined;
        }
    }

    function nextCommand() {
        traverseCommand(1);
    }

    function previousCommand() {
        traverseCommand(-1);
    }

    function botAvatarSelected(detail: { url: string; data: Uint8Array }) {
        form.avatarUrl = detail.url;
    }

    function onSubmit(e: Event) {
        e.preventDefault();
    }

    function onSelectCommand(cmd: CommandDefinition, index: number) {
        selectedCommand = cmd;
        selectedCommandIndex = index;
    }

    async function loadDefinition() {
        const failure = await form.loadDefinition();
        if (failure !== undefined) toastStore.showFailureToast(failure);
    }

    function getTabs(definition: BotDefinition): Tab[] {
        const tabs: Tab[] = [];
        if (definition.commands.length > 0) {
            tabs.push({ title: i18nKey("bots.builder.commandsLabel"), snippet: commands });
        }
        if (definition.autonomousConfig !== undefined) {
            tabs.push({
                title: i18nKey("bots.builder.autonomousPermissionsLabel"),
                snippet: autonomousPermissions,
            });
        }
        return tabs;
    }
</script>

{#snippet configtabs()}
    {@const tabs = getTabs(form.bot.definition)}
    {#if tabs.length === 1}
        <Legend label={tabs[0].title}></Legend>
        {@render tabs[0].snippet()}
    {:else}
        <Tabs {tabs}></Tabs>
    {/if}
{/snippet}

{#snippet commands()}
    {#if form.bot.definition.commands.length > 0}
        <BotCommands {errors} commands={form.bot.definition.commands} onClick={onSelectCommand} />
    {:else}
        <div class="smallprint">
            <Translatable resourceKey={i18nKey("bots.builder.noCommands")}></Translatable>
        </div>
    {/if}
{/snippet}

{#snippet autonomousPermissions()}
    {#if form.bot.definition.autonomousConfig !== undefined}
        <BotPermissionViewer
            nested
            permissions={form.bot.definition.autonomousConfig.permissions} />
    {:else}
        <div class="smallprint">
            <Translatable resourceKey={i18nKey("bots.builder.noAutonomousConfig")}></Translatable>
        </div>
    {/if}
{/snippet}

{#if selectedCommand !== undefined && selectedCommandIndex !== undefined}
    <CommandViewer
        onClose={() => (selectedCommand = undefined)}
        errorPath={`command_${selectedCommandIndex}`}
        onNext={showNext ? nextCommand : undefined}
        onPrevious={showPrev ? previousCommand : undefined}
        {errors}
        command={selectedCommand}></CommandViewer>
{/if}

<form onsubmit={onSubmit} class="bot">
    <Legend label={i18nKey("bots.builder.iconLabel")} />
    <div class="photo">
        <EditableAvatar
            overlayIcon
            size={"medium"}
            image={form.bot.avatarUrl}
            onImageSelected={botAvatarSelected} />
    </div>

    {#if mode === "register"}
        <InstallationLocationSelector bind:location={form.testLocation} />
    {/if}

    <Legend
        required={mode === "register"}
        label={i18nKey("bots.builder.principalLabel")}
        rules={i18nKey("bots.builder.principalRules")}></Legend>
    <ValidatingInput
        autofocus
        minlength={3}
        maxlength={100}
        invalid={errors.has("bot_principal")}
        placeholder={mode === "update"
            ? i18nKey("bots.builder.editPrincipalPlaceholder")
            : i18nKey("bots.builder.principalPlaceholder")}
        error={errors.get("bot_principal")}
        bind:value={form.principal}>
    </ValidatingInput>

    {#if mode === "update"}
        <Legend
            required
            label={i18nKey("bots.builder.ownerLabel")}
            rules={i18nKey("bots.builder.ownerRules")}></Legend>
        <SingleUserSelector
            invalid={errors.has("bot_owner")}
            error={errors.get("bot_owner")}
            border={false}
            direction={"up"}
            mentionSelf
            users={ownerCandidates}
            onUserSelected={(user) => (form.ownerId = user.userId)}
            onUserRemoved={() => (form.ownerId = "")}
            selectedReceiver={$allUsersStore.get(form.bot.ownerId)}
            placeholder={"bots.builder.ownerLabel"}
            autofocus={false} />
    {/if}

    {#if mode === "register"}
        <Legend
            required
            label={i18nKey("bots.builder.nameLabel")}
            rules={i18nKey("bots.builder.nameRules")}></Legend>
        <ValidatingInput
            minlength={3}
            maxlength={25}
            invalid={errors.has("bot_name")}
            placeholder={i18nKey("bots.builder.namePlaceholder")}
            error={errors.get("bot_name")}
            bind:value={form.name}>
        </ValidatingInput>
    {/if}

    <Legend
        label={i18nKey("bots.builder.endpointLabel")}
        required
        rules={i18nKey("bots.builder.endpointRules")}></Legend>
    <div class="endpoint" class:endpoint-error={errors.has("bot_endpoint")}>
        <div class="endpoint-input">
            <ValidatingInput
                minlength={3}
                maxlength={200}
                invalid={errors.has("bot_endpoint")}
                error={errors.get("bot_endpoint")}
                onEnter={loadDefinition}
                placeholder={i18nKey("https://my_openchat_bot")}
                bind:value={form.endpoint} />
        </div>
        <div class="icon">
            {#if !errors.has("bot_endpoint")}
                <HoverIcon title={"load definition"} onclick={loadDefinition}>
                    <Reload
                        size={$iconSize}
                        color={form.definitionStatus === "loaded" ? "var(--icon-txt)" : "var(--accent)"}></Reload>
                </HoverIcon>
            {/if}
        </div>
    </div>

    {#if form.definitionStatus === "loaded"}
        <Legend label={i18nKey("bots.builder.descLabel")}></Legend>
        <div class="desc">
            <Markdown inline={false} text={form.bot.definition.description} />
        </div>

        {@render configtabs()}

        <div class="error">
            {#if errors.has("duplicate_commands")}
                <ErrorMessage>
                    <Translatable resourceKey={errors.get("duplicate_commands")[0]}></Translatable
                    ></ErrorMessage>
            {/if}
            {#if errors.has("no_commands")}
                <ErrorMessage>
                    <Translatable resourceKey={errors.get("no_commands")[0]}></Translatable
                    ></ErrorMessage>
            {/if}
        </div>
    {/if}

    {#if debug}
        <pre class="debug">
            {JSON.stringify(form.bot, null, 4)}
        </pre>
        <pre>{form.valid}</pre>
    {/if}
</form>

<style lang="scss">
    .debug {
        @include font(book, normal, fs-80);
    }
    .photo {
        max-width: toRem(100);
        margin-bottom: $sp3;
    }

    .error {
        :global(.error) {
            margin-top: $sp3;
        }
    }

    .endpoint {
        display: flex;
        align-items: center;
        gap: $sp3;
        margin-bottom: $sp3;

        &.endpoint-error {
            margin-bottom: 22px;
        }

        :global(.input-wrapper) {
            margin-bottom: 0;
        }

        .endpoint-input {
            flex: 3;
        }

        .icon {
            flex: 0 0 40px;
        }
    }

    .smallprint {
        @include font(light, normal, fs-80);
        color: var(--txt-light);
    }

    .desc {
        @include input();
        max-height: 180px;
        overflow: auto;
        margin-bottom: $sp3;
    }
</style>
