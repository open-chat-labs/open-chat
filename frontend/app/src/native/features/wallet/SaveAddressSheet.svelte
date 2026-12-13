<!-- Save address (Send's receipt): names the address just sent to, and saves it to the address book
     exactly as it was sent to (logic/wallet/addressBook, the web's). A name that's taken says so
     under the field, as a save that failed does, and Save tries again.
     TODO(design): no design for it; the name sheet's look (CommunityNameSheet). -->
<script lang="ts">
    import { namedAccountsStore, type OpenChat, type ResourceKey } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import { i18nKey, interpolateNewUi } from "@src/i18n/i18n";
    import {
        addRecipient,
        checkRecipientName,
        RECIPIENT_NAME_MAX,
    } from "@src/logic/wallet/addressBook";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import { softKeyboard } from "../../aboveKeyboard.svelte";

    type Props = {
        open: boolean;
        /** The address, as it was sent to. */
        address: string;
        onSaved: () => void;
        onClose: () => void;
    };

    let { open, address, onSaved, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");

    let name = $state("");
    let saving = $state(false);
    let failure = $state<ResourceKey>();

    // not against this address's own name: once it's saved, the sheet is still sliding out
    const check = $derived(checkRecipientName(name, $namedAccountsStore, address));
    const error = $derived(check.kind === "taken" ? i18nKey("addressBook.nameTaken") : failure);

    async function save() {
        if (saving || check.kind !== "valid") return;
        saving = true;
        failure = undefined;
        const outcome = await addRecipient(client, { name, address }, $namedAccountsStore);
        saving = false;
        if (outcome.kind === "saved") onSaved();
        else failure = outcome.reason;
    }
</script>

<BottomSheet
    {open}
    {onClose}
    title={$_("native.walletFlows.saveAddress")}
    keyboard={softKeyboard.covering}>
    <form
        class="form"
        onsubmit={(e) => {
            e.preventDefault();
            void save();
        }}>
        <span class="address">{address}</span>
        <label class="field" class:warn={error !== undefined}>
            <input
                value={name}
                oninput={(e) => {
                    name = e.currentTarget.value;
                    failure = undefined;
                }}
                placeholder={$_("addressBook.namePlaceholder")}
                aria-label={$_("addressBook.name")}
                maxlength={RECIPIENT_NAME_MAX}
                autocomplete="off"
                enterkeyhint="done" />
        </label>
        {#if error !== undefined}
            <span class="note warn" role="alert">{interpolateNewUi($_, error)}</span>
        {/if}
        <Button
            label={$_("save")}
            size="lg"
            fullWidth
            busy={saving}
            disabled={check.kind !== "valid"}
            onClick={() => void save()} />
    </form>
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .form {
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        padding: var(--space-4) var(--space-16) var(--space-16);
    }

    .address {
        padding: 0 4px;
        font: var(--weight-medium) text-size(12.5px) / 1.45 var(--font-mono);
        color: var(--ink-3);
        overflow-wrap: anywhere;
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
    }

    input {
        flex: 1;
        min-width: 0;
        height: 100%;
        padding: 0;
        border: 0;
        outline: 0;
        background: transparent;
        color: var(--ink);
        font: var(--weight-semibold) text-size(16px) / 1 var(--font-sans);

        &::placeholder {
            color: var(--ink-4);
        }
    }

    .note {
        padding: 0 4px;
        margin-top: calc(var(--space-4) * -1);
        font: var(--weight-medium) text-size(12.5px) / 1.35 var(--font-sans);
        color: var(--ink-4);

        &.warn {
            color: var(--status-warning);
        }
    }
</style>
