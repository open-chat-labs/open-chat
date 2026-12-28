<!-- Create community (native plan 12, Design Notes §3.8), pushed from the Communities switcher's
     sheet: four steps on one screen, Back (the header's or Android's) going a step back, as the
     prototype's: 1 Details (Edit community's page without Public: the banner, the photo, the name,
     the description and the language), 2 Channels (at least one, each 3 to 40 characters and none
     the same: the backend's checks, channelNameProblems), 3 Settings (Public community, then
     Access gates, Rules and Permissions: Create group's pages, pushed over this screen on the same
     draft, `new_community_settings`, newCommunityDraft), 4 Invite people (PeoplePicker). The
     draft is the shared UpdateCommunityState on a blank community in the app's language, as the
     web's dialog starts one, created through it with the channels and the people picked invited;
     then the new community opens in this screen's place. The name isn't checked as it's typed
     (there's no API for it): a taken one fails the create, which says so. Only a Diamond member
     can create a community: anyone else gets the upsell, with Get Diamond but in an app store
     build (newCommunityOffer). Leaving with something entered asks first, as Create group does. -->
<script lang="ts">
    import { defaultChatRules, isDiamondStore, type OpenChat, type UserSummary } from "@client";
    import { supportedLanguagesByCode } from "@i18n/i18n";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import NativeAlert from "@openchat/ui/src/native/NativeAlert.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import SettingsLink from "@openchat/ui/src/native/SettingsLink.svelte";
    import SettingsSwitch from "@openchat/ui/src/native/SettingsSwitch.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import {
        channelNameProblems,
        channelNamesValid,
        channelsToCreate,
    } from "@src/logic/communities/channelNames";
    import {
        newCommunity,
        UpdateCommunityState,
    } from "@src/logic/groupOrCommunity/community.svelte";
    import {
        MAX_NAME_LENGTH as MAX_CHANNEL_NAME,
        MIN_NAME_LENGTH as MIN_CHANNEL_NAME,
    } from "@src/logic/groupOrCommunity/group.svelte";
    import { swatchFor } from "@src/logic/swatch";
    import { appStoreBuild } from "@src/utils/features";
    import { navigate } from "@src/utils/navigation";
    import { getContext, onDestroy, tick, untrack } from "svelte";
    import { _, locale } from "svelte-i18n";
    import { aboveKeyboard } from "../../aboveKeyboard.svelte";
    import {
        DIAMOND_SCREEN,
        type NativeScreen,
        type NewGroupSettingsPage,
    } from "../../router/locations";
    import { useOverlay } from "../../shell/overlays.svelte";
    import type { ScreenProps } from "../app/screens";
    import { manageRows } from "../details/details.adapter";
    import { holdNewCommunity } from "../groupSettings/newGroupDraft";
    import PeoplePicker from "../groupSettings/PeoplePicker.svelte";
    import {
        gatesSummary,
        rulesProblem,
        rulesProblemKey,
        rulesSummary,
    } from "../groupSettings/settings.adapter";
    import CommunityGeneralPage from "./CommunityGeneralPage.svelte";
    import {
        changedCommunityPermissions,
        communityDraftSavable,
        communityNameValid,
    } from "./communitySettings.adapter";
    import { newCommunityOffer } from "./newCommunity.adapter";

    let { context }: ScreenProps<Extract<NativeScreen, { kind: "new_community" }>> = $props();

    const client = getContext<OpenChat>("client");
    const t = (key: string, values?: Record<string, string | number>) => $_(key, { values });
    const overlays = untrack(() => context.overlays);

    const offer = $derived(newCommunityOffer($isDiamondStore, appStoreBuild));

    // the draft: a blank community in the app's language (the web's dialog's default), held for
    // the pages pushed over this screen
    const editor = new UpdateCommunityState();
    const blank = newCommunity();
    const language = ($locale ?? "en").split("-")[0];
    if (supportedLanguagesByCode[language] !== undefined) blank.primaryLanguage = language;
    editor.initialise(blank, defaultChatRules("community"));
    const startChannels = [...editor.channelNames];
    onDestroy(holdNewCommunity(editor));
    const color = swatchFor(blank.id.communityId);

    const STEPS = 4;
    let step = $state(0);

    // ---- Channels

    const channels = $derived(editor.channelNames);
    const problems = $derived(channelNameProblems(channels));
    const firstProblem = $derived(problems.find((p) => p !== undefined));

    function renameChannel(index: number, name: string) {
        editor.channelNames = channels.map((n, i) => (i === index ? name : n));
    }

    function removeChannel(index: number) {
        if (channels.length > 1) editor.channelNames = channels.filter((_, i) => i !== index);
    }

    function addChannel() {
        editor.channelNames = [...channels, ""];
    }

    // ---- Settings: the pages Manage has, on this draft

    const links = $derived(
        manageRows(t).flatMap((row) =>
            row.page === "gates" || row.page === "rules" || row.page === "permissions"
                ? [{ ...row, page: row.page as NewGroupSettingsPage }]
                : [],
        ),
    );
    // why the rules can't be created, said on their row
    const rulesIssue = $derived(rulesProblem(editor.rules));

    function linkValue(page: NewGroupSettingsPage): string {
        const community = editor.candidateCommunity;
        switch (page) {
            case "gates":
                return gatesSummary(community.gateConfig, t);
            case "rules":
                return rulesSummary(editor.rules.enabled, t);
            case "permissions": {
                const count = changedCommunityPermissions(community.permissions);
                return count === 0
                    ? t("native.groupSettings.permissions.default")
                    : t("native.groupSettings.permissions.changedCount", { count });
            }
        }
    }

    // ---- Invite people

    const picks = $derived(editor.candidateUsers);

    function toggle(user: UserSummary) {
        if (picks.some((u) => u.userId === user.userId)) editor.deleteMember(user);
        else editor.addMember(user);
    }

    // ---- the steps' button

    const nameOk = $derived(communityNameValid(editor.candidateCommunity.name));
    const channelsOk = $derived(channelNamesValid(channels));
    const stepOk = $derived(
        [nameOk, channelsOk, rulesIssue === undefined, true][step] &&
            communityDraftSavable(editor.candidateCommunity, step < 2 || editor.valid),
    );

    const cta = $derived.by(() => {
        if (editor.busy) return t("native.groupSettings.create.creating");
        switch (step) {
            case 0:
                return t(
                    nameOk
                        ? "native.groupSettings.create.next"
                        : "native.communitySettings.create.nameNeeded",
                );
            case 1:
                return t(
                    channelsOk
                        ? "native.groupSettings.create.next"
                        : "native.communitySettings.create.checkChannels",
                );
            case 2:
                return t("native.groupSettings.create.next");
            default:
                return picks.length > 0
                    ? t("native.communitySettings.create.createAndInvite", { count: picks.length })
                    : t("native.communitySettings.create.create");
        }
    });

    function next() {
        if (!stepOk || editor.busy) return;
        if (step < STEPS - 1) step += 1;
        else void create();
    }

    async function create() {
        // as they're checked (communityNameValid, channelNameProblems): trimmed
        const community = editor.candidateCommunity;
        const name = community.name.trim();
        if (name !== community.name) community.name = name;
        // only names the backend accepts, as they're checked: trimmed
        const names = channelsToCreate(channels);
        if (names === undefined) return;
        editor.channelNames = names;
        const outcome = await editor.saveCommunity(client);
        switch (outcome.kind) {
            case "created_without_invites":
            case "created":
                context.toast(
                    outcome.kind === "created"
                        ? t("native.communitySettings.create.created", { name })
                        : interpolateNewUi($_, outcome.message),
                );
                // the new community is in the switcher by the next tick; it opens in this
                // screen's place
                await tick();
                navigate(`/community/${outcome.id.communityId}`);
                return;
            case "failed":
                context.toast(interpolateNewUi($_, outcome.message));
                return;
            // not valid: why is on its step
            default:
                return;
        }
    }

    // ---- Back: a step back, and from the first, away (asking first with something entered)

    const entered = $derived(
        editor.hasChanges() ||
            picks.length > 0 ||
            channels.length !== startChannels.length ||
            channels.some((name, i) => name !== startChannels[i]),
    );
    let discarding = $state(false);
    // Android's back is this screen's only while it's on top (not while one of its pages is
    // pushed over it), and stays used up while the community is being created
    useOverlay(
        overlays,
        () => context.onTop() && offer === "create" && !discarding && (step > 0 || entered),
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
        if (offer === "create" && step > 0) step -= 1;
        else if (offer === "create" && entered) discarding = true;
        else context.back?.();
    }

    const titles = [
        "native.communitySettings.create.title",
        "native.communitySettings.create.channelsTitle",
        "native.communitySettings.create.settingsTitle",
        "native.communitySettings.create.inviteTitle",
    ];
</script>

<div class="new-community">
    <NativePageHeader
        title={$_(offer === "create" ? titles[step] : titles[0])}
        sub={offer === "create"
            ? t("native.communitySettings.create.step", { step: step + 1, count: STEPS })
            : undefined}
        onBack={back}
    />

    {#if offer !== "create"}
        <div class="upsell">
            <span class="upsell-tile"><span class="upsell-icon"></span></span>
            <span class="upsell-title">{$_("native.communitySettings.create.upsellTitle")}</span>
            <span class="upsell-sub">{$_("native.communitySettings.create.upsellBody")}</span>
        </div>
        {#if offer === "upsell"}
            <div class="footer">
                <Button
                    label={$_("native.communitySettings.create.getDiamond")}
                    icon="diamond"
                    size="lg"
                    fullWidth
                    onClick={() => context.push(DIAMOND_SCREEN)}
                />
            </div>
        {/if}
    {:else if step === 3}
        <PeoplePicker
            {picks}
            onToggle={toggle}
            none={$_("native.communitySettings.create.noneInvited")}
        />
    {:else}
        <div class="body" {@attach aboveKeyboard()}>
            {#if step === 0}
                <CommunityGeneralPage {editor} readOnly={[]} {color} {context} creating />
            {:else if step === 1}
                <div class="channels">
                    <p class="intro">{$_("native.communitySettings.create.channelsIntro")}</p>
                    <SettingsGroup>
                        {#each channels as channel, i (i)}
                            <div
                                class="settings-row channel"
                                class:warn={problems[i] !== undefined}
                            >
                                <span class="hash" aria-hidden="true"></span>
                                <input
                                    value={channel}
                                    oninput={(e) => renameChannel(i, e.currentTarget.value)}
                                    placeholder={$_("native.communitySettings.create.channelName")}
                                    aria-label={$_("native.communitySettings.create.channelName")}
                                    maxlength={MAX_CHANNEL_NAME}
                                    disabled={editor.busy}
                                    autocomplete="off"
                                />
                                <button
                                    type="button"
                                    class="remove"
                                    disabled={channels.length === 1 || editor.busy}
                                    aria-label={$_(
                                        "native.communitySettings.create.removeChannel",
                                        {
                                            values: { name: channel.trim() },
                                        },
                                    )}
                                    onclick={() => removeChannel(i)}
                                >
                                    <span class="remove-icon" aria-hidden="true"></span>
                                </button>
                            </div>
                        {/each}
                        <button
                            type="button"
                            class="settings-row add"
                            disabled={editor.busy}
                            onclick={addChannel}
                        >
                            <span class="add-icon" aria-hidden="true"></span>
                            {$_("native.communitySettings.channels.add")}
                        </button>
                    </SettingsGroup>
                    {#if firstProblem !== undefined}
                        <p class="note">
                            {firstProblem === "length"
                                ? $_("native.communitySettings.create.channelLength", {
                                      values: { min: MIN_CHANNEL_NAME, max: MAX_CHANNEL_NAME },
                                  })
                                : $_("native.communitySettings.create.channelDuplicate")}
                        </p>
                    {/if}
                </div>
            {:else}
                <div class="cards">
                    <SettingsGroup note={$_("native.communitySettings.create.settingsNote")}>
                        <SettingsSwitch
                            label={$_("native.communitySettings.public")}
                            help={$_("native.communitySettings.publicHelp")}
                            on={editor.candidateCommunity.public}
                            disabled={editor.busy}
                            onChange={(on) => (editor.candidateCommunity.public = on)}
                        />
                        {#each links as link (link.page)}
                            <SettingsLink
                                icon={link.icon}
                                label={link.label}
                                value={linkValue(link.page)}
                                help={link.page === "rules" && rulesIssue !== undefined
                                    ? $_(rulesProblemKey(rulesIssue))
                                    : ""}
                                onClick={() =>
                                    context.push({
                                        kind: "new_community_settings",
                                        page: link.page,
                                    })}
                            />
                        {/each}
                    </SettingsGroup>
                </div>
            {/if}
        </div>
    {/if}

    {#if offer === "create"}
        <div class="footer">
            <Button
                label={cta}
                icon={step === STEPS - 1 ? "check" : undefined}
                size="lg"
                fullWidth
                disabled={!stepOk || editor.busy}
                onClick={next}
            />
        </div>
    {/if}
</div>

<NativeAlert
    open={discarding}
    title={$_("native.communitySettings.create.discardTitle")}
    message={$_("native.groupSettings.create.discardMessage")}
    confirmLabel={$_("native.groupSettings.discard")}
    cancelLabel={$_("native.groupSettings.keepEditing")}
    danger
    onConfirm={() => {
        discarding = false;
        context.back?.();
    }}
    onClose={() => (discarding = false)}
/>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .new-community {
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

    .channels,
    .cards {
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
        padding: var(--space-8) var(--space-16) 0;
    }

    .intro,
    .note {
        margin: 0;
        padding: 0 4px;
        font: var(--weight-regular) text-size(13.5px) / 1.5 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;
    }

    .note {
        color: var(--status-warning);
    }

    .channel {
        display: flex;
        align-items: center;
        gap: var(--space-10);
        height: 56px;
        padding: 0 var(--space-8) 0 var(--space-16);

        input {
            flex: 1;
            min-width: 0;
            height: 100%;
            border: 0;
            background: none;
            outline: none;
            color: var(--ink);
            font: var(--weight-semibold) text-size(15px) / 1.2 var(--font-sans);

            &::placeholder {
                color: var(--ink-4);
                font-weight: var(--weight-medium);
            }
        }

        &.warn {
            input {
                color: var(--status-warning);
            }

            .hash {
                background: var(--status-warning);
            }
        }
    }

    .hash {
        @include icon(hash, 16px, var(--ink-3));
    }

    .remove {
        flex: none;
        display: grid;
        place-items: center;
        width: 40px;
        height: 40px;
        border: 0;
        border-radius: 50%;
        background: none;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;

        &:active:not(:disabled) {
            background: var(--overlay-1);
        }

        &:disabled {
            opacity: 0.3;
            cursor: default;
        }
    }

    .remove-icon {
        @include icon(close, 16px, var(--ink-3));
    }

    .add {
        width: 100%;
        display: flex;
        align-items: center;
        gap: var(--space-10);
        height: 52px;
        padding: 0 var(--space-16);
        border: 0;
        background: none;
        color: var(--accent);
        font: var(--weight-semibold) text-size(15px) / 1.2 var(--font-sans);
        text-align: start;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;

        &:active:not(:disabled) {
            background: var(--overlay-1);
        }
    }

    .add-icon {
        @include icon(plus, 16px, var(--accent));
    }

    .upsell {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: var(--space-8);
        padding: 0 var(--space-32);
        text-align: center;
    }

    .upsell-tile {
        display: grid;
        place-items: center;
        width: 64px;
        height: 64px;
        margin-bottom: var(--space-8);
        border-radius: 20px;
        background: color-mix(in srgb, var(--accent) 16%, transparent);
    }

    .upsell-icon {
        @include icon(diamond, 30px, var(--accent));
    }

    .upsell-title {
        font: var(--weight-bold) text-size(19px) / 1.3 var(--font-sans);
    }

    .upsell-sub {
        font: var(--weight-regular) text-size(14px) / 1.5 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;
    }

    .footer {
        flex: none;
        padding: 12px var(--space-16) var(--bar-end);
    }
</style>
