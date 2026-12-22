<!-- Create group (native plan 11, Design Notes §3.7), pushed from the Chats tab's menu and New
     chat: two steps on one screen, Back (the header's or Android's) going a step back.
     Members: the people to invite (PeoplePicker), "No one invited yet" until there are. Details:
     GeneralPage (photo, name, description, and the Settings card: Public group, Message history,
     Disappearing messages as the TimedToggle) with the card's links to Access gates, Rules and
     Permissions, the pages Manage has, pushed over this screen on the same draft
     (`new_group_settings`, newGroupDraft). The draft is the shared UpdateGroupState on the
     client's blank group, created through it as the old pages and the web's dialog create one,
     with the people picked invited; then the new group opens in this screen's place. Leaving
     with something entered asks first (TODO(design): the plan doesn't say).
     With `channel` (a community's Channels page's New channel, N7), a new channel in that
     community: the Details step alone (the plan's Channels page has "add" and no more; people are
     added afterwards, from its Invite people), the client's blank group made a channel there,
     created and opened in the community. It starts as a kind of channel the community lets the
     user make, and Public channel is read only when they may make only one (newChannelVisibility);
     creating one they may not make says why (the web's channelVisibilityProblem). With `embedded`
     too, an embedded channel: its page's URL is asked for, and it has no Rules (no messages). -->
<script lang="ts">
    import {
        channelVisibilityProblem,
        communitiesStore,
        isDiamondStore,
        routeForChatIdentifier,
        type OpenChat,
        type UserSummary,
    } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import NativeAlert from "@openchat/ui/src/native/NativeAlert.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import SettingsLink from "@openchat/ui/src/native/SettingsLink.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { UpdateGroupState } from "@src/logic/groupOrCommunity/group.svelte";
    import { navigate } from "@src/utils/navigation";
    import { getContext, onDestroy, onMount, tick, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { aboveKeyboard } from "../../aboveKeyboard.svelte";
    import type { NativeScreen, NewGroupSettingsPage } from "../../router/locations";
    import { useOverlay } from "../../shell/overlays.svelte";
    import type { ScreenProps } from "../app/screens";
    import { manageRows } from "../details/details.adapter";
    import GeneralPage from "./GeneralPage.svelte";
    import {
        holdNewGroup,
        newChannelCandidate,
        newChannelVisibility,
        newGroupCandidate,
    } from "./newGroupDraft";
    import PeoplePicker from "./PeoplePicker.svelte";
    import {
        draftSavable,
        newGroupEntered,
        rulesProblem,
        rulesProblemKey,
        gatesSummary,
        permissionsSummary,
        rulesSummary,
    } from "./settings.adapter";

    let { screen, context }: ScreenProps<Extract<NativeScreen, { kind: "new_group" }>> =
        $props();

    const client = getContext<OpenChat>("client");
    const t = (key: string, values?: Record<string, string | number>) => $_(key, { values });
    const overlays = untrack(() => context.overlays);

    // a new channel, in this community (whether or not it's the one the chat list shows)
    const channelOf = untrack(() => screen.channel);
    const channel = channelOf !== undefined;
    // one that shows an external page in place of messages
    const embedded = untrack(() => channel && screen.embedded === true);
    const community = $derived(
        channelOf === undefined ? undefined : $communitiesStore.get(channelOf),
    );

    // the draft: the client's blank group or channel, held for the pages pushed over this screen
    const editor = new UpdateGroupState();
    // a channel starts as a kind the user may make, fixed if they may make only one
    const visibility = untrack(() =>
        community === undefined ? undefined : newChannelVisibility(community),
    );
    const blank = channel
        ? newChannelCandidate(
              client.createCandidateGroup("group", embedded),
              channelOf,
              visibility?.isPublic ?? false,
          )
        : newGroupCandidate(client.createCandidateGroup("group", false));
    editor.initialise(blank ?? client.createCandidateGroup("group", false));
    onMount(() => {
        if (blank === undefined) context.back?.();
    });
    onDestroy(holdNewGroup(editor));

    let step = $state<"members" | "details">(channel ? "details" : "members");

    // ---- Members

    const picks = $derived(editor.candidateUsers);

    function toggle(user: UserSummary) {
        if (picks.some((u) => u.userId === user.userId)) editor.deleteMember(user);
        else editor.addMember(user);
    }

    // ---- Details: the Settings card's links to the pages Manage has, on this draft

    const links = $derived(
        manageRows(t, embedded).flatMap((row) =>
            row.page === "gates" || row.page === "rules" || row.page === "permissions"
                ? [{ ...row, page: row.page as NewGroupSettingsPage }]
                : [],
        ),
    );

    // why the rules can't be created, said on their row
    const rulesIssue = $derived(rulesProblem(editor.candidateGroup.rules));

    function linkValue(page: NewGroupSettingsPage): string {
        const group = editor.candidateGroup;
        switch (page) {
            case "gates":
                return gatesSummary(group.gateConfig, t);
            case "rules":
                return rulesSummary(group.rules.enabled, t);
            case "permissions":
                return permissionsSummary(group.permissions, t);
        }
    }

    async function create() {
        // a channel of a kind the community doesn't let the user make says so (the backend would
        // refuse it with only a generic failure), as the web's Create channel does
        const visibilityProblem =
            community === undefined
                ? undefined
                : channelVisibilityProblem(community, editor.candidateGroup.public);
        if (channel && visibilityProblem !== undefined) {
            context.toast(interpolateNewUi($_, visibilityProblem));
            return;
        }
        // the name as it's checked (draftSavable): trimmed
        const name = editor.candidateGroup.name.trim();
        if (name !== editor.candidateGroup.name) editor.candidateGroup.name = name;
        if (embedded) {
            editor.candidateGroup.externalUrl = editor.candidateGroup.externalUrl?.trim();
        }
        const outcome = await editor.saveGroup(client);
        switch (outcome.kind) {
            case "created_without_invites":
            case "created":
                if (outcome.kind === "created_without_invites") {
                    context.toast(interpolateNewUi($_, outcome.message));
                }
                // the new group is in the chat list by the next tick; it opens in this screen's
                // place (the URL is still the list's), under Chats whatever the list shows: a
                // new group isn't a favourite (nor in a community). A new channel opens in its
                // community.
                await tick();
                navigate(routeForChatIdentifier(channel ? "community" : "chats", outcome.chatId));
                return;
            case "failed":
                context.toast(interpolateNewUi($_, outcome.message));
                return;
            // not valid: why is under the field, or on the Rules row
            default:
                return;
        }
    }

    // ---- Back: a step back, and from the first, away (asking first with something entered)

    // anything picked or set: the people, or anything in the draft (newGroupEntered)
    const entered = $derived(
        newGroupEntered(editor.original, editor.candidateGroup, picks.length),
    );
    let discarding = $state(false);
    // Android's back is this screen's only while it's on top (not while one of its pages is
    // pushed over it, from the moment it is until the moment it's popped: context.onTop), and
    // stays used up while the group is being created (as the header's back is)
    useOverlay(
        overlays,
        () => context.onTop() && !discarding && (step === "details" || entered),
        () => back(),
        () => editor.busy,
    );
    useOverlay(
        overlays,
        () => discarding,
        () => (discarding = false),
    );

    function back() {
        if (editor.busy) return;
        if (step === "details" && !channel) step = "members";
        else if (entered) discarding = true;
        else context.back?.();
    }
</script>

<div class="new-group">
    <NativePageHeader
        title={$_(
            embedded ? "communities.embed" : channel ? "communities.createChannel" : "newGroup",
        )}
        sub={channel
            ? (community?.name ?? "")
            : $_(
                  step === "members"
                      ? "native.groupSettings.create.membersStep"
                      : "native.groupSettings.create.detailsStep",
              )}
        onBack={back} />

    {#if step === "members"}
        <PeoplePicker
            {picks}
            onToggle={toggle}
            none={$_("native.groupSettings.create.noneInvited")} />
    {:else}
        <div class="body" {@attach aboveKeyboard()}>
            <GeneralPage
                {editor}
                creating
                publicNeedsDiamond={!channel && !$isDiamondStore}
                readOnly={visibility?.fixed ? ["visibility"] : []}
                color="violet"
                {context}>
                {#snippet settings()}
                    {#each links as link (link.page)}
                        <SettingsLink
                            icon={link.icon}
                            label={link.label}
                            value={linkValue(link.page)}
                            help={link.page === "rules" && rulesIssue !== undefined
                                ? $_(rulesProblemKey(rulesIssue))
                                : ""}
                            onClick={() => context.push({ kind: "new_group_settings", page: link.page })} />
                    {/each}
                {/snippet}
            </GeneralPage>
        </div>
    {/if}

    <div class="footer">
        {#if step === "members"}
            <Button
                label={$_("native.groupSettings.create.next")}
                size="lg"
                fullWidth
                onClick={() => (step = "details")} />
        {:else}
            <Button
                label={$_(
                    editor.busy
                        ? "native.groupSettings.create.creating"
                        : channel
                          ? "native.groupSettings.create.createChannel"
                          : "native.groupSettings.create.create",
                )}
                size="lg"
                fullWidth
                disabled={!draftSavable(editor.candidateGroup, editor.valid) || editor.busy}
                onClick={() => void create()} />
        {/if}
    </div>
</div>

<NativeAlert
    open={discarding}
    title={$_(
        channel
            ? "native.groupSettings.create.discardChannelTitle"
            : "native.groupSettings.create.discardTitle",
    )}
    message={$_("native.groupSettings.create.discardMessage")}
    confirmLabel={$_("native.groupSettings.discard")}
    cancelLabel={$_("native.groupSettings.keepEditing")}
    danger
    onConfirm={() => {
        discarding = false;
        context.back?.();
    }}
    onClose={() => (discarding = false)} />

<style lang="scss">
    .new-group {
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
        padding-bottom: var(--space-24);
    }

    .footer {
        flex: none;
        padding: 12px var(--space-16) var(--bar-end);
    }
</style>
