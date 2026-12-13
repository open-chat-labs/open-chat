<!-- Where the app's dialogs show (dialogs.ts): the one the URL's query opens (?profile, ?chit, ?hof,
     ?diamond), which closing drops from the URL, and the ones the app opened itself, newest on top,
     which a navigation closes first (closeModalStack), as does Back. It also opens them as the old
     Home did: a name clicked in a message (`<profile-link>`) opens that user's card in place of
     the one open (a bot's details for a bot), a cashtag (`<cash-tag>`) its token's or coin's price card in
     place of the one open, and the `profile` and `upgrade` events open the profile and
     Diamond. And it shows the chat's rules when sending needs them accepted first, and what the
     client's app events ask to show (not found, no access …). Someone who has just signed up with
     a recovery email is asked to confirm it. A guest is asked to sign in for a
     linked dialog that needs an account, which opens once they have. -->
<script lang="ts">
    import {
        allUsersStore,
        anonUserStore,
        botState,
        captureRulesAcceptanceStore,
        chatsInitialisedStore,
        identityStateStore,
        OpenChat,
        pinNumberResolverStore,
        querystringStore,
        selectedChatIdStore,
        selectedChatRulesStore,
        selectedChatSummaryStore,
        selectedCommunityRulesStore,
        subscribe,
    } from "@client";
    import type { AppEventDialog } from "@src/logic/appEvents/appEvents";
    import { clickedBot } from "@src/logic/bots/botProfile";
    import { profileCard, profileCardShows } from "@src/logic/profile/profileCard";
    import { navigate } from "@src/utils/navigation";
    import { removeQueryStringParam } from "@src/utils/urls";
    import type { CashtagClickedEvent } from "@webcomponents/cashTag";
    import type { ProfileLinkClickedEvent } from "@webcomponents/profileLink";
    import { getContext, untrack } from "svelte";
    import { askToSignInForThisPage } from "@src/logic/auth/guestPass";
    import { recoveryEmailPrompt } from "@src/logic/auth/recoveryEmail.svelte";
    import { closeOnNavigation, type DialogStack } from "../../shell/dialogStack.svelte";
    import RecoveryEmailDialog from "../auth/RecoveryEmailDialog.svelte";
    import RulesDialog from "../conversation/RulesDialog.svelte";
    import PinPromptHost from "../pin/PinPromptHost.svelte";
    import { declineOnChatChange, declinePrompt, waitingPrompt } from "@src/logic/composer/sendPrompts";
    import SuspendUserDialog from "../user/SuspendUserDialog.svelte";
    import AppEventDialogs from "./AppEventDialogs.svelte";
    import DialogScreen from "./DialogScreen.svelte";
    import { chitTurnedOff, openLinked, urlChanged } from "./linkedDialogs.svelte";
    import { disableChit } from "@src/stores/settings";
    import { PRELOADED_DIALOGS, shouldPreloadChitDialogs } from "./dialogFrame";
    import { screenLoader } from "./screens";
    import {
        builtDialogScreens,
        dialogs,
        linkedDialog,
        linkedDialogNeedsAccount,
        linkedDialogParam,
        shownLinkedDialog,
        type LinkedDialog,
        type LocalDialog,
    } from "./dialogs";

    interface Props {
        stack: DialogStack<LocalDialog>;
        // not on the stack: a navigation doesn't close it, closing it leaves the page
        appDialog: AppEventDialog | undefined;
        onCloseAppDialog: () => void;
    }

    let { stack, appDialog, onCloseAppDialog }: Props = $props();

    const client = getContext<OpenChat>("client");

    // not the CHIT dialog while CHIT is off: it doesn't open, and closes if CHIT is turned off
    const requested = $derived(
        shownLinkedDialog(linkedDialog($querystringStore), $disableChit),
    );
    // nor one for someone with an account while signed out
    const asksSignIn = $derived(
        requested !== undefined && $anonUserStore && linkedDialogNeedsAccount(requested),
    );
    const linked = $derived(asksSignIn ? undefined : requested);

    // a guest who opens one is asked to sign in, over the page, and it opens once they have
    // (AppScreen); its param leaves the URL meanwhile
    $effect(() => {
        if (!asksSignIn || requested === undefined) return;
        const param = linkedDialogParam(requested);
        untrack(() => {
            askToSignInForThisPage(client);
            navigate(removeQueryStringParam(param), "auto");
        });
    });

    // a linked dialog replaced by another kind while it's still showing hands its backdrop over,
    // so only the next dialog animates in: Diamond from the profile (openLinked, which plays no
    // exit), browser or hardware Back from Diamond (gone at once, with no exit). Not once it has
    // played its own exit (closeLinked: its backdrop has faded), whatever opens next. Followed in
    // the store's subscription, as the URL changes, before the screens render; the next screen
    // claims it once, as it opens
    let handedOffTo: LinkedDialog["kind"] | undefined;
    let exited = false;

    $effect(() => {
        let shown: LinkedDialog["kind"] | undefined;
        return querystringStore.subscribe((query) => {
            urlChanged(`${window.location.pathname}${window.location.search}`);
            const kind = linkedDialog(query)?.kind;
            if (kind === shown) return;
            handedOffTo = shown !== undefined && kind !== undefined && !exited ? kind : undefined;
            exited = false;
            shown = kind;
        });
    });

    function claimInPlace(kind: LinkedDialog["kind"]): boolean {
        const inPlace = handedOffTo === kind;
        handedOffTo = undefined;
        return inPlace;
    }

    // once the dialog has played its exit
    function closeLinked(dialog: LinkedDialog) {
        exited = true;
        navigate(removeQueryStringParam(linkedDialogParam(dialog)), "dismiss");
    }

    // what the client is waiting on to send: the rules, then the PIN
    const prompt = $derived(waitingPrompt($captureRulesAcceptanceStore, $pinNumberResolverStore));

    // a navigation doesn't close them, but another chat declines them (logic/composer/sendPrompts)
    $effect(() => {
        const waiting = prompt;
        if (waiting.kind === "none") return;
        return declineOnChatChange(selectedChatIdStore, () => declinePrompt(waiting));
    });

    $effect(() => closeOnNavigation(stack));

    // the recovery email someone who has just signed up typed (recoveryEmailPrompt), asked to be
    // confirmed once the app is up (signed in, the chats loaded: the app isn't taken down for its
    // spinner after that). Kept here until the dialog is closed: confirming it clears the prompt,
    // and the dialog still has to say it's done. Not on the stack, as sign-up's navigation would
    // close it
    let recoveryEmail = $state<string>();
    const appIsUp = $derived($identityStateStore.kind === "logged_in" && $chatsInitialisedStore);
    $effect(() => {
        if (appIsUp && recoveryEmailPrompt.email !== undefined) {
            recoveryEmail = recoveryEmailPrompt.email;
        }
    });

    function closeRecoveryEmail() {
        recoveryEmail = undefined;
        recoveryEmailPrompt.email = undefined;
    }

    // a back arrow to a CHIT dialog is offered only while CHIT is on (linkedDialogs.svelte.ts)
    $effect(() => disableChit.subscribe(chitTurnedOff, undefined));

    // the CHIT dialog's and the claim history's code, ahead of the others (#10705): their screens
    // are big (the CHIT flows, the puzzles), and opening one then shows its frame's loading state
    // (DialogFrame) only for the moment it takes to show the data. Once the first route's screens
    // and data are in, when the browser is idle
    // (shouldPreloadChitDialogs); not for a guest or with CHIT off
    const preloadChit = $derived(
        shouldPreloadChitDialogs({
            guest: $anonUserStore,
            chitOff: $disableChit,
            online: navigator.onLine,
            firstLoadDone: $chatsInitialisedStore,
        }),
    );
    $effect(() => {
        if (!preloadChit) return;
        const preload = () => {
            // one at a time: each kind's loader takes that kind's dialog
            const chit = dialogs[PRELOADED_DIALOGS[0]];
            const claimHistory = dialogs[PRELOADED_DIALOGS[1]];
            if (chit) screenLoader(chit).prefetch();
            if (claimHistory) screenLoader(claimHistory).prefetch();
        };
        if ("requestIdleCallback" in window) {
            const id = requestIdleCallback(preload, { timeout: 2000 });
            return () => cancelIdleCallback(id);
        }
        const id = setTimeout(preload, 500);
        return () => clearTimeout(id);
    });

    // the built dialogs' code, loaded once the app is idle, so a dialog opens at once rather than
    // after a spinner the first time (it's still left out of the app's first download). Not while
    // offline; and one that fails ahead loads again when it's opened
    $effect(() => {
        const prefetch = () => {
            if (!navigator.onLine) return;
            builtDialogScreens().forEach((load) => screenLoader(load).prefetch());
        };
        if ("requestIdleCallback" in window) {
            const id = requestIdleCallback(prefetch, { timeout: 5000 });
            return () => cancelIdleCallback(id);
        }
        const id = setTimeout(prefetch, 2000);
        return () => clearTimeout(id);
    });
    $effect(() => subscribe("profile", () => openLinked({ kind: "profile" })));
    $effect(() => subscribe("upgrade", () => openLinked({ kind: "diamond" })));
    // the old UI's way to a daily puzzle (a daily result message's Play …)
    $effect(() =>
        subscribe("dailyPuzzle", ({ gameId }) => {
            if (!disableChit.value) openLinked({ kind: "puzzle", gameId });
        }),
    );
    // the old UI's way to the daily claim (the prize message's CHIT link …)
    $effect(() =>
        subscribe("claimDailyChit", () => {
            if (!disableChit.value) openLinked({ kind: "chit" });
        }),
    );

    $effect(() => {
        const opened = (e: Event) => {
            const card = profileCard((e as CustomEvent<ProfileLinkClickedEvent>).detail);
            const bot = clickedBot(
                card.userId,
                selectedChatSummaryStore.value,
                botState.externalBots,
            );
            // one card at a time, as the old Home showed it
            stack.replace(
                bot === undefined ? { kind: "user", ...card } : { kind: "bot", ...bot },
                (open) => open.kind === "user" || open.kind === "bot",
            );
        };
        document.body.addEventListener("profile-clicked", opened);
        return () => document.body.removeEventListener("profile-clicked", opened);
    });

    $effect(() => {
        const opened = (e: Event) => {
            const subject = (e as CustomEvent<CashtagClickedEvent>).detail;
            stack.replace({ kind: "cashtag", subject }, (open) => open.kind === "cashtag");
        };
        document.body.addEventListener("cashtag-clicked", opened);
        return () => document.body.removeEventListener("cashtag-clicked", opened);
    });
</script>

{#if linked !== undefined}
    <!-- another linked dialog is another screen -->
    {#key linked.kind}
        <DialogScreen
            dialog={linked}
            claimInPlace={() => (claimInPlace(linked.kind) ? "veil" : undefined)}
            onClose={() => closeLinked(linked)}
            dialogs={stack} />
    {/key}
{/if}

{#each stack.items as dialog (dialog)}
    <!-- a bot has no card, checked as its user loads (as the old Home did) -->
    {#if dialog.kind !== "user" || profileCardShows($allUsersStore.get(dialog.userId))}
        <DialogScreen
            {dialog}
            claimInPlace={() => stack.claimHandOffBackdrop(dialog)}
            onClose={() => stack.close(dialog)}
            dialogs={stack} />
    {/if}
{/each}

<!-- sending in a chat whose rules the reader hasn't accepted asks for them first, and a transfer
     that needs the PIN asks for it; the client waits for the answer, so neither is one of the
     dialogs a navigation closes (another chat declines them, above) -->
{#if prompt.kind === "rules"}
    <RulesDialog
        rules={client.combineRulesText($selectedChatRulesStore, $selectedCommunityRulesStore)}
        answer={prompt.request.resolve} />
{:else if prompt.kind === "pin"}
    {#key prompt.request}
        <PinPromptHost request={prompt.request} />
    {/key}
{/if}

{#if recoveryEmail !== undefined}
    <RecoveryEmailDialog email={recoveryEmail} onClose={closeRecoveryEmail} />
{/if}

{#if appDialog?.kind === "suspending"}
    <SuspendUserDialog userId={appDialog.userId} onClose={onCloseAppDialog} />
{:else if appDialog !== undefined}
    <AppEventDialogs dialog={appDialog} onClose={onCloseAppDialog} />
{/if}
