<!-- One of the app's dialogs (dialogs.ts): its screen, loaded the first time it opens and kept (a
     spinner only if that takes a moment: DialogHost loads them ahead, once the app is idle), an
     error with a retry if it doesn't load, or a placeholder for a dialog that isn't built yet. One
     another has handed off to (Diamond from the profile, Suspend user from someone's card:
     DialogStack.handOff) keeps the backdrop that one showed: only the dialog animates in. A dialog
     whose screen opens on a loading state of its own (dialogFrame) shows that state's frame
     (DialogFrame) in the spinner's place while its code loads, and the screen takes the frame's
     place without entering again, carrying on its skeletons' wait (#10705). -->
<script lang="ts" generics="D extends AppDialog">
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import EmptyState from "@openchat/ui/src/lib/components/EmptyState.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import DialogFrame from "./DialogFrame.svelte";
    import { dialogFrame } from "./dialogFrame";
    import { CARRY_MS, skeletonWaitStyle } from "./skeletonWait";
    import { modal } from "@openchat/ui/src/lib/behaviours/modal";
    import { untrack, type Component } from "svelte";
    import { _ } from "svelte-i18n";
    import { dialogs, type AppDialog, type DialogProps } from "./dialogs";
    import Placeholder from "./Placeholder.svelte";
    import { regionSummary, screenLoader } from "./screens";
    import type { HandOffBackdrop } from "../../shell/dialogStack.svelte";

    let {
        dialog,
        onClose,
        dialogs: stack,
        claimInPlace,
    }: DialogProps<D> & {
        // whether another dialog, its backdrop still showing, handed off to this one (once), and
        // which backdrop that is: the dialogs' veil, or a plain dialog's scrim
        claimInPlace?: () => HandOffBackdrop | undefined;
    } = $props();

    // the table is keyed by kind, and the entry for D's kind takes a D
    type Loaded = { default: Component<DialogProps<D>> };
    const load = $derived(dialogs[dialog.kind as D["kind"]] as (() => Promise<Loaded>) | undefined);
    const loader = $derived(load && screenLoader(load));

    // as it opens: the backdrop's fade only ever plays (or doesn't) then. Only when the dialog
    // shows at once (loaded ahead, or a placeholder): a backdrop kept over a blank, still loading
    // screen would vanish, without a fade, if that's closed
    const keepBackdrop = untrack((): HandOffBackdrop | undefined => {
        const kept = claimInPlace?.();
        return loader === undefined || loader.module !== undefined ? kept : undefined;
    });

    $effect(() => {
        const wanted = loader;
        untrack(() => wanted?.want());
    });

    // the frame in the spinner's place (dialogFrame), its shapes waiting from when the dialog
    // opened; the screen that takes its place doesn't enter again (from-frame) and carries on that
    // wait for a moment (its own loading state's shapes show as the frame's were: skeletonWait)
    const frame = untrack(() => dialogFrame(dialog.kind));
    const opened = performance.now();
    let framed = $state(false);
    let carry = $state("");
    const showFrame = $derived(
        frame !== undefined &&
            loader !== undefined &&
            loader.module === undefined &&
            !loader.failed &&
            loader.slow,
    );
    $effect.pre(() => {
        if (!showFrame) return;
        untrack(() => {
            framed = true;
            carry = skeletonWaitStyle(performance.now() - opened);
        });
    });
    $effect.pre(() => {
        if (loader?.module === undefined || !untrack(() => framed)) return;
        untrack(() => (carry = skeletonWaitStyle(performance.now() - opened)));
        const timer = setTimeout(() => (carry = ""), CARRY_MS);
        return () => clearTimeout(timer);
    });
</script>

<div
    class="screen"
    class:keep-backdrop={keepBackdrop !== undefined}
    class:keep-veil={keepBackdrop === "veil"}
    class:from-frame={framed && loader?.module !== undefined}
    style={carry}>
    {#if loader !== undefined && loader.module === undefined && !loader.failed && !loader.slow}
        <!-- loading, for a moment: nothing shows yet, but a click outside or Esc still closes it -->
        <div class="pending" onclick={onClose} use:modal={onClose} aria-hidden="true"></div>
    {:else if loader?.module}
        <loader.module.default {dialog} {onClose} dialogs={stack} />
    {:else if showFrame && frame !== undefined}
        <DialogFrame kind={frame} {onClose} />
    {:else}
        <!-- development text while there's no dialog: no translation -->
        <DialogShell title={dialog.kind} {onClose}>
            <div class="state">
                {#if !loader}
                    <Placeholder title="dialog: {dialog.kind}" detail={regionSummary(dialog)} />
                {:else if loader.failed}
                    <!-- a browser keeps a failed import() failed, so the retry reloads the page -->
                    <EmptyState
                        preset="error"
                        title={$_("unexpectedError")}
                        body={$_("regionLoadFailed")}
                        actionLabel="ui.common.retry"
                        actionHandler={() => location.reload()} />
                {:else}
                    <Spinner />
                {/if}
            </div>
        </DialogShell>
    {/if}
</div>

<style lang="scss">
    .screen {
        display: contents;
    }

    /* the backdrop is already showing: it stays as it is, and fades when this dialog closes. Only
       the screen's own dialog (its first element), not one it opens over itself later */
    .keep-backdrop > :global(:first-child:not(.closing) > :is(.oc-veil, .scrim):not(.closing)) {
        animation: none;
    }

    /* the same where the screen wraps its dialog in a box that lays nothing out (the swap offer's,
       kept under its confirmation), handed off to from the replace confirm */
    .keep-backdrop
        > :global(:first-child > .layer:first-child:not(.closing) > .scrim:not(.closing)) {
        animation: none;
    }

    /* a frame's lighter scrim (DialogShell) taking over the dialogs' backdrop wears the dialogs' veil,
       so the backdrop doesn't change as it does; one taking over another scrim (the replace
       confirm's) is the same already, and keeps its own */
    .keep-veil > :global(:first-child > .scrim) {
        background: var(--oc-veil, rgba(3, 3, 6, 0.72));
        backdrop-filter: var(--oc-veil-blur, blur(4px));
        -webkit-backdrop-filter: var(--oc-veil-blur, blur(4px));
    }

    /* the screen taking its frame's place: the frame's backdrop and card were showing, so the
       screen's don't enter again (only its own dialog's, not one it opens over itself later) */
    .from-frame
        > :global(:first-child:not(.closing) > :is(.oc-veil, .scrim, .card, .dialog):not(.closing)) {
        animation: none;
    }

    .pending {
        position: fixed;
        inset: 0;
    }

    .state {
        display: grid;
        place-items: center;
        min-height: 200px;
    }
</style>
