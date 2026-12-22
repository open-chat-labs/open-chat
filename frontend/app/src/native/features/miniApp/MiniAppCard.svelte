<!-- A bot's game (`mini_app_content`), drawn in the conversation through MessageGroup's
     `customContent` (#11201): the web card's on the same shared logic (logic/miniApp) and frame
     (core/miniApp), as wide as a phone's column. The bot's words, the game's app, who's playing,
     whose turn it is or how it ended, and Join / Leave. Back leaves the app's full screen first.
     TODO(design): no MiniApp card in the design; the web card's layout. -->
<script lang="ts">
    import {
        allUsersStore,
        botState,
        currentUserIdStore,
        miniAppCardsStore,
        miniAppCardView,
        miniAppGame,
        miniAppGameKey,
        miniAppImageUrl,
        ownUserAvatarUrl,
        type MessageContext,
        type MiniAppAction,
        type MiniAppContent,
        type OpenChat,
    } from "@client";
    import Avatar from "@openchat/ui/src/lib/components/Avatar.svelte";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import MiniAppFrame from "@src/core/miniApp/MiniAppFrame.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { senderColor } from "@src/logic/conversation/messageRow";
    import { MiniAppActions } from "@src/logic/miniApp/miniAppActions.svelte";
    import { MiniAppFullScreen, MiniAppPresence } from "@src/logic/miniApp/miniAppFrame.svelte";
    import { hostedMiniApp } from "@src/logic/miniApp/miniAppHost.svelte";
    import { buildDisplayName } from "@src/utils/user";
    import { getContext, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { useOverlay, type Overlays } from "../../shell/overlays.svelte";

    const client = getContext<OpenChat>("client");

    interface Props {
        content: MiniAppContent;
        messageContext: MessageContext;
        messageId: bigint;
        // the bot which posted it
        senderId: string;
        blockLevelMarkdown: boolean;
        overlays: Overlays;
    }

    let { content, messageContext, messageId, senderId, blockLevelMarkdown, overlays }: Props =
        $props();

    // fixed for the card's life (the conversation keys it by its message)
    const game = untrack(() => miniAppGame(messageContext, messageId));
    const actions = game === undefined ? undefined : new MiniAppActions(client, game);

    let bot = $derived(botState.externalBots.get(senderId));
    // the app's artwork, from the bot's definition, shown whenever there's no app to show
    let imageUrl = $derived(
        bot === undefined ? undefined : miniAppImageUrl(bot.definition, content.app, bot.endpoint),
    );
    let live = $derived(
        game === undefined ? undefined : $miniAppCardsStore.get(miniAppGameKey(game)),
    );
    let view = $derived(miniAppCardView(content, live, $currentUserIdStore));
    let usersKey = $derived(view.users.join());
    let hosted = $derived(hostedMiniApp(bot, game, content, window.location.origin));

    // The frame's in the card for its whole life, so the card has its size before the app loads, and
    // keeps it while the app's away. The app runs in it while the card's on screen, which opens the
    // game. Otherwise the frame shows the app's artwork.
    const presence = new MiniAppPresence();
    const fullScreen = new MiniAppFullScreen();
    let card: HTMLElement | undefined = $state();
    $effect(() => {
        // Only the card itself is read here: watching it again would drop the app for a moment
        const el = card;
        if (!el) return;
        return untrack(() => presence.observe(el));
    });
    $effect(() => presence.hold(fullScreen.on));
    useOverlay(
        untrack(() => overlays),
        () => fullScreen.on,
        () => fullScreen.exit(),
    );

    // The service shows the card live once it's on screen
    $effect(() => {
        if (presence.shown && game !== undefined) {
            client.followMiniApp(game);
        }
    });

    $effect(() => {
        if (usersKey !== "") {
            untrack(() => client.getMissingUsers(view.users));
        }
    });

    function name(userId: string): string {
        return buildDisplayName(
            $allUsersStore,
            userId,
            userId === $currentUserIdStore ? "me" : "user",
            false,
        );
    }

    function onAction(action: MiniAppAction) {
        if (action === "join") {
            void actions?.join();
        } else {
            void actions?.leave();
        }
    }
</script>

<!-- full screen, a press on the app's bar isn't the message's swipe or long press -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section
    class="mini-app-card"
    bind:this={card}
    onpointerdown={(ev) => fullScreen.on && ev.stopPropagation()}
    style={`--app-w: ${content.appSize.width}; --app-h: ${content.appSize.height};`}>
    <div class="text"><Markdown inline={!blockLevelMarkdown} text={content.text} /></div>
    {#if hosted !== undefined && actions !== undefined}
        <MiniAppFrame
            app={hosted}
            {actions}
            {fullScreen}
            active={presence.shown}
            {view}
            {imageUrl} />
    {/if}
    {#if view.players.length > 0 || (live !== undefined && view.status === "open")}
        <div class="players">
            {#if view.status !== "finished"}
                <p class="count">
                    {content.maxPlayers !== undefined
                        ? $_("bots.miniApp.playingOf", {
                              values: { count: view.players.length, max: content.maxPlayers },
                          })
                        : $_("bots.miniApp.playing", { values: { count: view.players.length } })}
                </p>
            {/if}
            {#each view.players as player (player)}
                <span class="player" class:to-move={view.waitingFor.includes(player)}>
                    <Avatar
                        size={20}
                        color={senderColor(player)}
                        url={ownUserAvatarUrl($allUsersStore.get(player))}
                    />
                    <span>{name(player)}</span>
                </span>
            {/each}
        </div>
    {/if}
    {#if view.status === "finished" || view.yourTurn || view.waitingFor.length > 0 || (view.watching ?? 0) > 0}
        <div class="state">
            {#if view.status === "finished"}
                <span class="strong">
                    {#if view.result !== undefined}
                        <Markdown text={view.result} suppressLinks />
                    {:else}
                        {$_("bots.miniApp.finished")}
                    {/if}
                </span>
            {:else if view.yourTurn}
                <span class="strong">{$_("bots.miniApp.yourTurn")}</span>
            {:else if view.waitingFor.length > 0}
                <span>
                    {$_("bots.miniApp.waitingFor", {
                        values: { names: view.waitingFor.map(name).join(", ") },
                    })}
                </span>
            {/if}
            {#if view.watching !== undefined && view.watching > 0}
                <span class="watching">
                    {$_("bots.miniApp.watching", { values: { count: view.watching } })}
                </span>
            {/if}
        </div>
    {/if}
    {#if view.actions.length > 0}
        <div class="actions">
            {#each view.actions as action (action)}
                <Button
                    label={$_(`bots.miniApp.${action}`)}
                    variant={action === "leave" ? "secondary" : "primary"}
                    busy={actions?.busy === action}
                    disabled={actions?.busy !== undefined}
                    onClick={() => onAction(action)} />
            {/each}
        </div>
    {/if}
    {#if actions?.error !== undefined}
        <p class="error">{interpolateNewUi($_, actions.error)}</p>
    {/if}
</section>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    // no taller than most of the screen at the app's aspect ratio (the old card's sizing), so its
    // rows wrap to the app rather than widen it
    .mini-app-card {
        display: flex;
        flex-direction: column;
        gap: var(--space-10);
        width: min(350px, calc(75dvh * var(--app-w) / var(--app-h)));
        max-width: 100%;
        box-sizing: border-box;
        padding: var(--space-12) var(--space-14);
        border-radius: 16px;
        background: var(--surface-1);
        box-shadow: inset 0 0 0 1px var(--line-1);
        font: var(--weight-regular) text-size(14px) / 1.45 var(--font-sans);
        color: var(--ink);
        overflow-wrap: anywhere;
    }

    .players {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-6) var(--space-12);
    }

    .count {
        width: 100%;
        margin: 0;
        font-size: text-size(13px);
        color: var(--ink-3);
    }

    .player {
        display: inline-flex;
        align-items: center;
        gap: var(--space-6);

        &.to-move {
            font-weight: var(--weight-semibold);
        }
    }

    .state {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-12);
    }

    .strong {
        font-weight: var(--weight-semibold);
    }

    .watching {
        color: var(--ink-3);
    }

    .actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-8);
    }

    .error {
        margin: 0;
        font-size: text-size(13px);
        color: var(--status-danger);
    }
</style>
