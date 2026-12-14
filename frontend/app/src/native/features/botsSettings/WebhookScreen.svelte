<!-- A group's or channel's webhook (N7: Bots and webhooks' Add webhook, or a webhook's row): its
     name, checked as the web's dialog checks it (checkWebhookName), registered or renamed through
     saveWebhook; once it exists, its URL (it holds the secret, which only the chat hands out) to
     copy, Regenerate URL and Delete webhook, each after a confirmation. A new one stays on this
     screen as an existing one, to show its URL, as the web's dialog does. Its avatar is kept as it
     is: the plan has no picture for choosing one here. -->
<script lang="ts">
    import {
        selectedChatWebhooksStore,
        WEBHOOK_NAME_MAX_LENGTH,
        WEBHOOK_NAME_MIN_LENGTH,
        type OpenChat,
    } from "@client";
    import { copyText } from "@openchat/ui/src/lib/clipboard";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import ListSectionLabel from "@openchat/ui/src/lib/components/ListSectionLabel.svelte";
    import NativeAlert from "@openchat/ui/src/native/NativeAlert.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import { toastStore } from "@src/stores/toast";
    import { i18nKey } from "@src/i18n/i18n";
    import { getContext, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import type { NativeScreen } from "../../router/locations";
    import type { ScreenProps } from "../app/screens";
    import { checkWebhookName, regenerateWebhookUrl, webhookUrls } from "./bots.adapter";

    let { screen, context }: ScreenProps<Extract<NativeScreen, { kind: "webhook" }>> = $props();

    const client = getContext<OpenChat>("client");
    const chatId = untrack(() => screen.chatId);

    // the webhook's id: none until a new one is registered
    let hookId = $state(untrack(() => screen.webhookId));
    const original = $derived(
        hookId === undefined ? undefined : $selectedChatWebhooksStore.get(hookId),
    );
    let name = $state(untrack(() => (hookId === undefined ? "" : (original?.name ?? ""))));
    const others = $derived(
        [...$selectedChatWebhooksStore.values()].filter((w) => w.id !== hookId).map((w) => w.name),
    );
    const check = $derived(
        checkWebhookName(name, others, WEBHOOK_NAME_MIN_LENGTH, WEBHOOK_NAME_MAX_LENGTH),
    );
    const changed = $derived(original === undefined || name !== original.name);

    // shared with the list under this screen (webhookUrls), so a regenerated URL replaces the old
    // one there too
    const url = $derived(hookId === undefined ? "" : (webhookUrls.get(hookId) ?? ""));
    $effect(() => {
        const id = hookId;
        if (id === undefined) return;
        void client.getWebhook(chatId, id).then((secret) => {
            const fetched =
                secret === undefined ? undefined : client.webhookUrl({ id, secret }, chatId);
            if (fetched) webhookUrls.set(id, fetched);
        });
    });

    let busy = $state(false);
    let confirm = $state<"regenerate" | "delete" | undefined>();

    async function save() {
        if (check !== "ok" || !changed || busy) return;
        busy = true;
        const outcome = await client.saveWebhook(chatId, original, name, original?.avatarUrl);
        busy = false;
        if (outcome.kind === "failed") {
            toastStore.showFailureToast(outcome.message);
        } else if (outcome.kind === "registered") {
            hookId = outcome.webhook.id;
        } else if (outcome.kind === "updated") {
            context.back?.();
        }
    }

    async function regenerate() {
        confirm = undefined;
        const id = hookId;
        if (id === undefined) return;
        busy = true;
        const fresh = await regenerateWebhookUrl(client, chatId, id);
        busy = false;
        if (!fresh) {
            toastStore.showFailureToast(i18nKey("ui.webhookDialog.regenerateFailed"));
            return;
        }
        context.toast($_("ui.webhookDialog.regenerated"));
    }

    async function remove() {
        confirm = undefined;
        const id = hookId;
        if (id === undefined) return;
        busy = true;
        const deleted = await client.deleteWebhook(chatId, id);
        busy = false;
        if (!deleted) {
            toastStore.showFailureToast(i18nKey("webhook.removeFailed"));
            return;
        }
        webhookUrls.delete(id);
        context.toast($_("webhook.deleted"));
        context.back?.();
    }

    async function copy() {
        if (url && (await copyText(url))) context.toast($_("native.botsSettings.urlCopied"));
    }

    const hint = $derived(
        check === "invalid"
            ? "ui.webhookDialog.nameInvalid"
            : check === "taken"
              ? "ui.webhookDialog.nameTaken"
              : "ui.webhookDialog.nameHint",
    );
</script>

<div class="page">
    <NativePageHeader
        title={hookId === undefined
            ? $_("ui.webhookDialog.registerTitle")
            : (original?.name ?? name)}
        onBack={context.back}
    />

    <div class="body">
        <div class="field-group">
            <div class="label"><ListSectionLabel label={$_("webhook.nameLabel")} /></div>
            <label class="field" class:warn={check === "invalid" || check === "taken"}>
                <input
                    bind:value={name}
                    placeholder={$_("ui.webhookDialog.namePlaceholder")}
                    aria-label={$_("webhook.nameLabel")}
                    disabled={busy}
                    maxlength={WEBHOOK_NAME_MAX_LENGTH}
                    autocomplete="off"
                    autocapitalize="off"
                    spellcheck="false"
                    enterkeyhint="done"
                    onkeydown={(e) => e.key === "Enter" && save()}
                />
            </label>
            <span class="note" class:warn={check === "invalid" || check === "taken"}>
                {$_(hint)}
                {#if hookId !== undefined}{$_("ui.webhookDialog.renameHint")}{/if}
            </span>
        </div>

        {#if hookId !== undefined}
            <div class="field-group">
                <div class="label"><ListSectionLabel label={$_("webhook.urlLabel")} /></div>
                <div class="url-row">
                    <span class="url">{url || "…"}</span>
                    <button
                        type="button"
                        class="copy"
                        aria-label={$_("ui.webhookDialog.copyUrl")}
                        disabled={!url}
                        onclick={copy}
                    >
                        <span class="copy-icon" aria-hidden="true"></span>
                    </button>
                </div>
                <span class="note">{$_("native.botsSettings.keepPrivate")}</span>
            </div>

            <div class="actions">
                <Button
                    label={$_("ui.webhookDialog.regenerateCta")}
                    variant="secondary"
                    size="lg"
                    fullWidth
                    disabled={busy}
                    onClick={() => (confirm = "regenerate")}
                />
                <Button
                    label={$_("ui.webhookDialog.delete")}
                    variant="danger"
                    size="lg"
                    fullWidth
                    disabled={busy}
                    onClick={() => (confirm = "delete")}
                />
            </div>
        {/if}
    </div>

    {#if changed}
        <div class="footer">
            <Button
                label={$_(
                    hookId === undefined
                        ? "ui.webhookDialog.registerCta"
                        : "ui.webhookDialog.updateCta",
                )}
                size="lg"
                fullWidth
                {busy}
                disabled={busy || check !== "ok"}
                onClick={save}
            />
        </div>
    {/if}
</div>

<NativeAlert
    open={confirm === "regenerate"}
    title={$_("ui.webhookDialog.regenerateTitle")}
    message={$_("ui.webhookDialog.regenNote")}
    confirmLabel={$_("ui.webhookDialog.regenerateCta")}
    danger
    onConfirm={regenerate}
    onClose={() => (confirm = undefined)}
/>

<NativeAlert
    open={confirm === "delete"}
    title={$_("ui.webhookDialog.deleteTitle")}
    message={$_("ui.webhookDialog.deleteBody", { values: { name: original?.name ?? name } })}
    confirmLabel={$_("ui.webhookDialog.deleteCta")}
    danger
    onConfirm={remove}
    onClose={() => (confirm = undefined)}
/>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .page {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: none;
        display: flex;
        flex-direction: column;
        gap: 20px;
        padding: 8px var(--space-16) var(--space-16);
    }

    .field-group {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .label {
        padding-inline-start: 4px;
    }

    .field {
        display: flex;
        align-items: center;
        height: 52px;
        padding: 0 var(--space-16);
        border-radius: 14px;
        background: var(--overlay-1);

        &.warn {
            box-shadow: inset 0 0 0 1.5px var(--status-warning);
        }

        &:focus-within:not(.warn) {
            box-shadow: inset 0 0 0 1.5px var(--accent);
        }

        input {
            all: unset;
            flex: 1;
            min-width: 0;
            font: var(--weight-regular) text-size(16px) / 1.3 var(--font-sans);
            color: var(--ink);

            &::placeholder {
                color: var(--ink-4);
            }
        }
    }

    .note {
        padding: 0 4px;
        font: var(--weight-regular) text-size(12.5px) / 1.45 var(--font-sans);
        color: var(--ink-4);
        text-wrap: pretty;

        &.warn {
            color: var(--status-warning);
        }
    }

    .url-row {
        display: flex;
        align-items: center;
        gap: 4px;
        min-height: 52px;
        padding: 6px 4px 6px var(--space-16);
        border-radius: 14px;
        background: var(--overlay-1);
    }

    .url {
        flex: 1;
        min-width: 0;
        font: var(--weight-regular) text-size(13px) / 1.4 var(--font-mono);
        color: var(--ink-2);
        word-break: break-all;
    }

    .copy {
        all: unset;
        flex: none;
        width: 44px;
        height: 44px;
        @include flex-center;
        cursor: pointer;

        &:disabled {
            opacity: 0.4;
            cursor: default;
        }
    }

    .copy-icon {
        @include icon(copy, 18px, var(--ink-3));
    }

    .actions {
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .footer {
        flex: none;
        padding: 12px var(--space-16) var(--bar-end);
    }
</style>
