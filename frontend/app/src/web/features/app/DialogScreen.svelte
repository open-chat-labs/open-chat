<!-- One of the app's dialogs (dialogs.ts): its screen, loaded the first time it opens and kept (a
     spinner only if that takes a moment: DialogHost loads them ahead, once the chats are in), an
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
    import { dialogFrame, screenMayLoad } from "./dialogFrame";
    import { frameLibrary, wantFrameLibrary } from "./dialogFrameLoaders";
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
    // a framed CHIT dialog's library dialog first, ahead of its screen (dialogFrameLoaders)
    untrack(() => wantFrameLibrary(dialog.kind));

    // as it opens: the backdrop's fade only ever plays (or doesn't) then. Only when the dialog
    // shows at once (loaded ahead, or a placeholder): a backdrop kept over a blank, still loading
    // screen would vanish, without a fade, if that's closed
    const keepBackdrop = untrack((): HandOffBackdrop | undefined => {
        const kept = claimInPlace?.();
        return loader === undefined || loader.module !== undefined ? kept : undefined;
    });

    // a framed CHIT dialog's screen once its frame's library dialog is in (screenMayLoad)
    const mayLoad = $derived(screenMayLoad(frameLibrary(dialog.kind)));
    $effect(() => {
        const wanted = loader;
        if (!mayLoad) return;
        untrack(() => wanted?.want());
    });

    // The frame in the spinner's place (dialogFrame), its shapes waiting from when the dialog
    // opened. The screen that takes its place, for a moment (CARRY_MS: its first render only, not a
    // dialog that takes its own place later, as the share picker's replace confirm):
    // - carries on the frame's entrance from where it was (from-frame: a negative animation delay
    //   of the time the frame has shown; done already, it doesn't enter again), and the skeletons'
    //   wait (its own loading state's shapes show as the frame's were: skeletonWait);
    // - keeps focus where it was: on the opener while the frame goes (so a DialogShell's return
    //   goes there on close), then on the screen's control the frame's had (Back, close);
    // - and for good, isn't announced again: the frame said "Loading…" (announced).
    const frame = untrack(() => dialogFrame(dialog.kind));
    const FRAME_AFTER_MS = 250;
    const opened = performance.now();
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    let screenEl: HTMLDivElement | undefined = $state();
    type FocusedControl = { name: string | null; index: number };
    // after the frame's DialogShell returns focus (a task after it unmounts), before the screen's
    // DialogShell would move it in (60ms)
    const REFOCUS_MS = 30;
    const controls = (): HTMLElement[] => [
        ...(screenEl?.querySelectorAll<HTMLElement>(
            "a[href], button, input, textarea, select, [tabindex]:not([tabindex='-1'])",
        ) ?? []),
    ];
    let frameShownAt: number | undefined;
    let handingOver = $state(false);
    let announced = $state(false);
    let carry = $state("");
    // after the moment a quick load shows nothing (as LazyModule's `slow`; a screen held back for
    // its frame's library dialog hasn't started loading, so its own `slow` can't tell)
    let frameDue = $state(false);
    $effect(() => {
        if (frame === undefined) return;
        const timer = setTimeout(() => (frameDue = true), FRAME_AFTER_MS);
        return () => clearTimeout(timer);
    });
    const showFrame = $derived(
        frame !== undefined &&
            loader !== undefined &&
            loader.module === undefined &&
            !loader.failed &&
            (loader.slow || frameDue),
    );
    $effect.pre(() => {
        if (!showFrame) return;
        untrack(() => {
            frameShownAt = performance.now();
            carry = skeletonWaitStyle(frameShownAt - opened);
        });
    });
    $effect.pre(() => {
        if (loader?.module === undefined || frameShownAt === undefined) return;
        const now = performance.now();
        // the control the frame had focus on, by its name (Back, named as the screen's; close)
        // or else its place among the dialog's controls, and the opener meanwhile
        const focused = untrack((): FocusedControl | undefined => {
            const active = document.activeElement;
            if (!(active instanceof HTMLElement) || !screenEl?.contains(active)) return undefined;
            return { name: active.getAttribute("aria-label"), index: controls().indexOf(active) };
        });
        if (opener?.isConnected) opener.focus({ preventScroll: true });
        untrack(() => {
            carry = `${skeletonWaitStyle(now - opened)}; --frame-shown-for: ${Math.round(now - (frameShownAt ?? now))}ms`;
            handingOver = true;
            announced = true;
        });
        // the screen's same control, once it's there and after the frame's DialogShell has sent
        // focus back to the opener as it went (a task after it unmounts)
        const refocus =
            focused === undefined
                ? undefined
                : setTimeout(() => {
                      const all = controls();
                      const same =
                          all.find((el) => focused.name !== null && el.getAttribute("aria-label") === focused.name) ??
                          all[focused.index];
                      same?.focus({ preventScroll: true });
                  }, REFOCUS_MS);
        const timer = setTimeout(() => {
            carry = "";
            handingOver = false;
        }, CARRY_MS);
        return () => {
            clearTimeout(timer);
            clearTimeout(refocus);
        };
    });
</script>

<div
    class="screen"
    class:keep-backdrop={keepBackdrop !== undefined}
    class:keep-veil={keepBackdrop === "veil"}
    class:from-frame={handingOver}
    class:announced
    style={carry}
    bind:this={screenEl}>
    {#if loader !== undefined && loader.module === undefined && !loader.failed && !loader.slow && !showFrame}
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

    /* the screen taking its frame's place: its backdrop and card carry on the frame's entrance
       from where it was (done already: they're there at once), only its own dialog's, not one it
       opens over itself */
    .from-frame
        > :global(:first-child:not(.closing) > :is(.oc-veil, .scrim, .card, .dialog):not(.closing)) {
        animation-delay: calc(-1 * var(--frame-shown-for, 0ms));
    }

    /* the frame said "Loading…": the screen's own loading state doesn't say it again */
    .announced :global(.status[role="status"]) {
        display: none;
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
