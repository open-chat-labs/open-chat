<script lang="ts">
    import { Body, BodySmall, Column, Form, Input, InputIconButton, Row } from "component-lib";
    import {
        allUsersStore,
        botOwnerCandidates,
        currentUserIdStore,
        publish,
        serverDirectChatsStore,
        type BotDefinition,
        type CommandDefinition,
    } from "@client";
    import { _ } from "svelte-i18n";
    import Reload from "svelte-material-icons/Reload.svelte";
    import { i18nKey, interpolate } from "../../i18n/i18n";
    import { toastStore } from "../../stores/toast";
    import type { BotBuilder } from "@src/logic/bots/botBuilder.svelte";
    import EditableAvatar from "../EditableAvatar.svelte";
    import ErrorMessage from "../ErrorMessage.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import SelectDirectUser from "../SelectDirectUser.svelte";
    import Tabs, { type Tab } from "../Tabs.svelte";
    import Translatable from "@shared_components/Translatable.svelte";
    import BotCommands from "./BotCommands.svelte";
    import BotPermissionViewer from "./BotPermissionViewer.svelte";
    import InstallationLocationSelector from "./InstallationLocationSelector.svelte";

    interface Props {
        form: BotBuilder;
    }

    let { form }: Props = $props();
    let mode = $derived(form.mode);
    let errors = $derived(form.errors);
    const debug = $state(false);
    let ownerCandidates = $derived(
        botOwnerCandidates($serverDirectChatsStore, $allUsersStore, $currentUserIdStore),
    );

    function botAvatarSelected(detail: { url: string; data: Uint8Array }) {
        form.avatarUrl = detail.url;
    }

    function onSubmit(e: Event) {
        e.preventDefault();
    }

    function onSelectCommand(cmd: CommandDefinition) {
        publish("viewBotCommand", cmd);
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
        <Body fontWeight={"bold"}>
            <Translatable resourceKey={tabs[0].title} />
        </Body>
        {@render tabs[0].snippet()}
    {:else}
        <Tabs {tabs}></Tabs>
    {/if}
{/snippet}

{#snippet commands()}
    {#if form.bot.definition.commands.length > 0}
        <BotCommands commands={form.bot.definition.commands} onClick={onSelectCommand} />
    {:else}
        <BodySmall colour={"textSecondary"}>
            <Translatable resourceKey={i18nKey("bots.builder.noCommands")}></Translatable>
        </BodySmall>
    {/if}
{/snippet}

{#snippet autonomousPermissions()}
    {#if form.bot.definition.autonomousConfig !== undefined}
        <BotPermissionViewer
            nested
            permissions={form.bot.definition.autonomousConfig.permissions} />
    {:else}
        <BodySmall colour={"textSecondary"}>
            <Translatable resourceKey={i18nKey("bots.builder.noAutonomousConfig")}></Translatable>
        </BodySmall>
    {/if}
{/snippet}

<Form {onSubmit}>
    <Column gap={"xl"}>
        <Row mainAxisAlignment={"center"} crossAxisAlignment={"center"}>
            <EditableAvatar
                highlightBorder
                size={"headline"}
                image={form.bot.avatarUrl}
                onImageSelected={botAvatarSelected} />
        </Row>

        {#if mode === "register"}
            <InstallationLocationSelector bind:location={form.testLocation} />
        {/if}

        <Input
            autofocus
            minlength={3}
            maxlength={100}
            placeholder={interpolate(
                $_,
                mode === "update"
                    ? i18nKey("bots.builder.editPrincipalPlaceholder")
                    : i18nKey("bots.builder.principalPlaceholder"),
            )}
            error={errors.has("bot_principal")}
            bind:value={form.principal}>
            {#snippet subtext()}
                <Row gap={"xs"}>
                    <Translatable resourceKey={i18nKey("bots.builder.principalLabel")} />
                    <span>
                        (<Translatable resourceKey={i18nKey("bots.builder.principalRules")} />)
                    </span>
                </Row>
            {/snippet}
        </Input>

        {#if mode === "update"}
            <SelectDirectUser
                users={ownerCandidates}
                onSelect={(user) => (form.ownerId = user.userId)}
                selected={$allUsersStore.get(form.bot.ownerId)}
                placeholder={interpolate($_, i18nKey("bots.builder.ownerLabel"))}>
                {#snippet subtext()}
                    <Translatable resourceKey={i18nKey("bots.builder.ownerRules")} />
                {/snippet}
            </SelectDirectUser>
        {/if}

        {#if mode === "register"}
            <Input
                minlength={3}
                maxlength={25}
                placeholder={interpolate($_, i18nKey("bots.builder.namePlaceholder"))}
                error={errors.has("bot_name")}
                bind:value={form.name}>
                {#snippet subtext()}
                    <Translatable resourceKey={i18nKey("bots.builder.nameRules")} />
                {/snippet}
            </Input>
        {/if}

        <Input
            autofocus
            minlength={3}
            maxlength={200}
            placeholder={interpolate($_, i18nKey("https://my_openchat_bot"))}
            error={errors.has("bot_endpoint")}
            bind:value={form.endpoint}>
            {#snippet subtext()}
                <Row gap={"xs"}>
                    <Translatable resourceKey={i18nKey("bots.builder.endpointLabel")} />
                    <span>
                        (<Translatable resourceKey={i18nKey("bots.builder.endpointRules")} />)
                    </span>
                </Row>
            {/snippet}

            {#snippet iconButtons()}
                <InputIconButton disabled={errors.has("bot_endpoint")} onClick={loadDefinition}>
                    {#snippet children(color)}
                        <Reload {color}></Reload>
                    {/snippet}
                </InputIconButton>
            {/snippet}
        </Input>

        {#if form.definitionStatus === "loaded"}
            <Column gap={"xl"} padding={["zero", "md"]}>
                <Column>
                    <Body fontWeight={"bold"}>
                        <Translatable resourceKey={i18nKey("bots.builder.descLabel")} />
                    </Body>
                    <BodySmall colour={"textSecondary"}>
                        <Markdown inline={false} text={form.bot.definition.description} />
                    </BodySmall>
                </Column>

                {@render configtabs()}
            </Column>

            <div class="error">
                {#if errors.has("duplicate_commands")}
                    <ErrorMessage>
                        <Translatable resourceKey={errors.get("duplicate_commands")[0]}
                        ></Translatable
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
    </Column>
</Form>

<style lang="scss">
    .debug {
        @include font(book, normal, fs-80);
    }

    .error {
        :global(.error) {
            margin-top: $sp3;
        }
    }
</style>
