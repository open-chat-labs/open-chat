<!-- A game's app in its card (each new tree's MiniAppCard), the old frame ported plainly on library
     parts: the app itself while the user may open the game, its artwork otherwise, and full screen. The wiring is
     logic/miniApp's (MiniAppHost, MiniAppFullScreen), as in the old trees.
     TODO(design): no MiniApp card in the design; the old frame's layout. -->
<script lang="ts">
    import {
        currentUserIdStore,
        miniAppCardsStore,
        miniAppCardView,
        miniAppGameKey,
        type MiniAppCardView,
        type OpenChat,
    } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import Icon from "@openchat/ui/src/lib/components/Icon.svelte";
    import IconButton from "@openchat/ui/src/lib/components/IconButton.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import type { MiniAppActions } from "@src/logic/miniApp/miniAppActions.svelte";
    import { MiniAppFullScreen } from "@src/logic/miniApp/miniAppFrame.svelte";
    import { MiniAppHost, type HostedMiniApp } from "@src/logic/miniApp/miniAppHost.svelte";
    import { MINI_APP_SANDBOX, miniAppFrameUrl, miniAppImageSrc } from "@src/utils/miniApp";
    import { currentThemeMode } from "@theme/themes";
    import { getContext, tick, untrack } from "svelte";
    import { _, locale } from "svelte-i18n";

    const client = getContext<OpenChat>("client");

    interface Props {
        // the game's fixed for the frame's life: a different game gets a frame of its own. Its card
        // (`app.content`) follows the message.
        app: HostedMiniApp;
        // the card's, so a request from either shows on both
        actions: MiniAppActions;
        // the card's too, which keeps the frame while it's full screen
        fullScreen: MiniAppFullScreen;
        // whether the card's on screen, when the app runs in the frame
        active: boolean;
        // the card as it's shown, live or as stored
        view: MiniAppCardView;
        // the app's artwork, shown whenever there's no app to show
        imageUrl: string | undefined;
    }

    let { app, actions, fullScreen, active, view, imageUrl }: Props = $props();

    let darkMode = $derived($currentThemeMode === "dark");
    const host = untrack(
        () =>
            new MiniAppHost(client, app, {
                userId: $currentUserIdStore,
                darkMode,
                locale: () => $locale ?? "en",
                translate: (key) => interpolateNewUi($_, key),
            }),
    );
    // as a string, which is the same when the bot's refreshed, while its URL is a new object which
    // would frame the app again
    let href = $derived(app.url.href);
    let botName = $derived(app.botName);
    // the size the app's designed for, which gives the frame its aspect ratio
    let size = $derived(app.content.appSize);
    // Joining and leaving are only ever OpenChat's own buttons, never the app's. The card's are
    // hidden in full screen, so the frame has its own there.
    let joinOrLeave = $derived(
        miniAppCardView(
            app.content,
            $miniAppCardsStore.get(miniAppGameKey(app.game)),
            $currentUserIdStore,
        ).actions,
    );
    let finished = $derived(view.status === "finished");
    // The app's shown while the user may open the game, and once it's over if the card records how
    // it ended, which the app shows. Otherwise the frame shows the app's artwork instead. The
    // artwork's also over the app until it has drawn what it's for (`host.revealed`), and while the
    // card's off screen.
    let showApp = $derived(view.showsApp);
    // over the app, or its artwork, once the game's over
    let label = $derived(finished ? (view.result ?? $_("bots.miniApp.finished")) : undefined);
    // the user's taken the label off the finished game's app, to look through it, until the card's
    // shown afresh
    let dismissed = $state(false);
    // an image which couldn't be loaded, so the box is left plain
    let failedImage: string | undefined = $state();

    let dialog: HTMLDialogElement | undefined = $state();
    let iframe: HTMLIFrameElement | undefined = $state();
    let corner: HTMLButtonElement | undefined = $state();
    // Going full screen, and coming back, puts focus in the app, as its keys are the game's: left on
    // OpenChat's buttons they'd press them. Without an app, a keyboard user's focus is put on the
    // exit button once the bar's in, and back on the corner button once the card's back.
    let wasFullScreen = fullScreen.on;
    $effect(() => {
        const on = fullScreen.on;
        if (on === wasFullScreen) return;
        wasFullScreen = on;
        void tick().then(() => {
            if (iframe) {
                iframe.focus();
            } else if (on) {
                dialog?.querySelector<HTMLElement>(".exit [role='button']")?.focus();
            } else {
                corner?.focus();
            }
        });
    });

    $effect(() => {
        const el = dialog;
        if (!el) return;
        return untrack(() => fullScreen.attach(el));
    });
    $effect(() => {
        // null once the frame's removed, when the game's closed
        const frame = iframe;
        if (!frame) return;
        return untrack(() => host.open(frame));
    });
    $effect(() => host.setContent(app.content));
    $effect(() => host.setDarkMode(darkMode));
    // While the app's away, whatever became of its last opening is forgotten, so that it's opened
    // afresh when it's back: eg. an opening which failed while the service was unreachable
    $effect(() => {
        if (!active) {
            untrack(() => host.reset());
            dismissed = false;
        }
    });
    // Nothing to see full screen but the artwork
    $effect(() => {
        if (!showApp) untrack(() => fullScreen.exit());
    });
</script>

<!-- The result, or that the game's over, across the frame's box. Over the app it's a button, which
takes it away so the user can look through the game. -->
{#snippet overlay(dismissible: boolean)}
    {#if dismissible}
        <button
            type="button"
            class="overlay dismissible"
            title={$_("close")}
            onclick={() => (dismissed = true)}>
            <span class="pill">
                <span class="label"><Markdown text={label ?? ""} suppressLinks /></span>
                <span class="close"><Icon icon="close" size={14} /></span>
            </span>
        </button>
    {:else}
        <div class="overlay">
            <span class="label"><Markdown text={label ?? ""} suppressLinks /></span>
        </div>
    {/if}
{/snippet}

<!-- A dialog, open in place, so that full screen can put it in the top layer without reloading the
app (MiniAppFullScreen) -->
<dialog bind:this={dialog} open class="frame" class:full-screen={fullScreen.on}>
    <!-- Full screen has a bar with only the card's buttons and the way back -->
    {#if fullScreen.on}
        <div class="bar">
            {#each joinOrLeave as action (action)}
                <Button
                    label={$_(`bots.miniApp.${action}`)}
                    variant={action === "leave" ? "secondary" : "primary"}
                    busy={actions.busy === action}
                    disabled={actions.busy !== undefined}
                    onClick={() => (action === "join" ? actions.join() : actions.leave())} />
            {/each}
            <span class="exit">
                <IconButton
                    icon="minimize"
                    variant="ghost"
                    label={$_("bots.miniApp.exitFullScreen")}
                    onClick={() => fullScreen.exit()} />
            </span>
        </div>
    {/if}
    {#if fullScreen.on && actions.error !== undefined}
        <p class="action-error">{interpolateNewUi($_, actions.error)}</p>
    {/if}
    <div class="app" style={`--app-w: ${size.width}; --app-h: ${size.height};`}>
        {#if showApp && host.status.kind === "closed"}
            <div class="closed">
                <Icon icon="warning" size={28} color="var(--status-danger)" />
                <span>{interpolateNewUi($_, host.status.message)}</span>
            </div>
        {:else}
            <!-- The artwork, whenever the app isn't shown in its place -->
            {#if !showApp || !active || !host.revealed}
                <div class="cover">
                    {#if imageUrl !== undefined && imageUrl !== failedImage}
                        <!-- In the theme as it is: the same file, so a change only draws it afresh -->
                        <img
                            src={miniAppImageSrc(imageUrl, darkMode)}
                            alt=""
                            onerror={() => (failedImage = imageUrl)} />
                    {/if}
                    {#if !showApp && label !== undefined}
                        {@render overlay(false)}
                    {/if}
                </div>
            {/if}
            <!-- Framed in the theme it's opened in: the app's told of a change after, rather than
                 reloaded -->
            {#if showApp && active}
                <iframe
                    title={botName}
                    bind:this={iframe}
                    class:unrevealed={!host.revealed}
                    src={miniAppFrameUrl(
                        href,
                        untrack(() => darkMode),
                    )}
                    sandbox={MINI_APP_SANDBOX}
                    referrerpolicy="no-referrer"
                    onload={() => host.loaded()}></iframe>
            {/if}
            {#if showApp && label !== undefined && !dismissed}
                {@render overlay(true)}
            {/if}
        {/if}
        {#if MiniAppFullScreen.supported && showApp && !fullScreen.on && (label === undefined || dismissed)}
            <button
                bind:this={corner}
                type="button"
                class="corner"
                title={$_("bots.miniApp.fullScreen")}
                aria-label={$_("bots.miniApp.fullScreen")}
                onclick={() => fullScreen.enter()}>
                <Icon icon="maximize" size={20} />
            </button>
        {/if}
    </div>
</dialog>

<style lang="scss">
    .frame {
        // in place in the card, rather than where a dialog puts itself
        position: static;
        display: flex;
        flex-direction: column;
        width: 100%;
        max-width: none;
        max-height: none;
        margin: 0;
        padding: 0;
        border: none;
        border-radius: var(--radius-md);
        overflow: hidden;
        background-color: var(--surface-2);
        color: var(--ink);

        &:not([open]) {
            display: none;
        }

        &:modal {
            position: fixed;
            inset: 0;
            width: 100vw;
            height: 100dvh;
            border-radius: 0;
            // clear of a phone's status and navigation bars
            box-sizing: border-box;
            padding: var(--safe-top, 0px) 0 var(--safe-bottom, 0px);
            // so a scroll over it doesn't scroll the chat behind it
            overscroll-behavior: contain;
        }

        &::backdrop {
            background-color: var(--scrim);
        }
    }

    .bar {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: var(--space-12);
        padding: var(--space-6) var(--space-12);
        border-bottom: 1px solid var(--line-1);
    }

    .action-error {
        margin: 0;
        padding: var(--space-6) var(--space-12) 0;
        font-size: var(--text-xs);
        color: var(--status-danger);
    }

    .app {
        // at the app's aspect ratio, as wide as the card, which is sized for it (MiniAppCard)
        position: relative;
        width: 100%;
        aspect-ratio: var(--app-w) / var(--app-h);

        .full-screen & {
            flex: auto;
            width: auto;
            height: auto;
            min-height: 0;
            aspect-ratio: auto;
            margin: 0;
        }
    }

    // over the artwork, which shows through until the app's revealed
    iframe {
        position: absolute;
        inset: 0;
        display: block;
        border: none;
        height: 100%;
        width: 100%;

        // Drawn, but unseen over the artwork at 1%, and out of the pointer's way: the browser
        // doesn't draw a frame no one can see (the old frame's note)
        &.unrevealed {
            opacity: 0.01;
            pointer-events: none;
        }
    }

    .closed {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: var(--space-12);
        height: 100%;
        padding: var(--space-12);
        text-align: center;
        font-size: var(--text-sm);
    }

    .cover {
        height: 100%;
        width: 100%;

        img {
            display: block;
            height: 100%;
            width: 100%;
            object-fit: cover;
        }
    }

    // Across the box, with the label in the middle. Readable over any artwork.
    .overlay {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: var(--space-12);
        margin: 0;
        border: none;
        background: none;
        color: inherit;
        font: inherit;
        text-align: center;

        &.dismissible {
            cursor: pointer;

            &:focus-visible {
                outline: 2px solid var(--accent);
                outline-offset: -2px;
            }
        }
    }

    // the label with its close button on its corner, which move together
    .pill {
        position: relative;
        display: inline-block;
        max-width: 100%;
    }

    .label {
        display: inline-block;
        padding: var(--space-6) var(--space-16);
        border-radius: var(--radius-pill);
        background-color: var(--on-media-chip);
        color: var(--on-media-ink);
        font: var(--weight-semibold) var(--text-md) / 1.3 var(--font-sans);
        overflow-wrap: anywhere;
    }

    .close,
    .corner {
        position: absolute;
        display: flex;
        padding: var(--space-4);
        border-radius: var(--radius-circle);
        background-color: var(--on-media-chip);
        color: var(--on-media-ink);
    }

    // on the label's top right corner
    .close {
        top: calc(-1 * var(--space-6));
        right: calc(-1 * var(--space-6));
    }

    // over the app, out of its way in a corner, and out of sight until the pointer's over the frame
    // where there is one
    .corner {
        top: var(--space-8);
        right: var(--space-8);
        padding: var(--space-6);
        border: none;
        cursor: pointer;
        opacity: 0.7;

        @media (hover: hover) {
            opacity: 0;

            .frame:hover & {
                opacity: 0.7;
            }
        }

        &:hover,
        &:focus-visible {
            opacity: 1;
        }
    }
</style>
