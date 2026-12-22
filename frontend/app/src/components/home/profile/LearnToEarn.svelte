<script lang="ts">
    import {
        OpenChat,
        achievementList,
        achievements,
        achievementsStore,
        currentUserIdStore,
        currentUserStore,
        iconSize,
        type ExternalAchievement,
    } from "@client";
    import { partnerAchievementUrl } from "@src/logic/chit/achievements";
    import { getContext, onMount } from "svelte";
    import CheckCircle from "svelte-material-icons/CheckCircle.svelte";
    import CheckCircleOutline from "svelte-material-icons/CheckCircleOutline.svelte";
    import InformationOutline from "svelte-material-icons/InformationOutline.svelte";
    import Tooltip from "../../../components/tooltip/Tooltip.svelte";
    import { i18nKey } from "../../../i18n/i18n";
    import { now } from "../../../stores/time";
    import Button from "../../Button.svelte";
    import ModalContent from "../../ModalContent.svelte";
    import Overlay from "../../Overlay.svelte";
    import Progress from "../../Progress.svelte";
    import Translatable from "@shared_components/Translatable.svelte";
    import ExternalLink from "../../landingpages/ExternalLink.svelte";

    const client = getContext<OpenChat>("client");
    interface Props {
        onClose: () => void;
    }
    let { onClose }: Props = $props();

    let selectedTab: "todo" | "done" | "external" = $state("todo");

    function selectTab(tab: "todo" | "done" | "external") {
        selectedTab = tab;
    }

    onMount(() => {
        client.getExternalAchievements().then((achievements) => {
            externalAchievements = achievements;
        });
    });
    let externalAchievements: ExternalAchievement[] = $state([]);
    let user = $derived({ userId: $currentUserIdStore, username: $currentUserStore.username });
    // the old "Learn to earn" list, and what each pays (achievementList in @client)
    let list = $derived(
        achievementList(achievements, $achievementsStore, externalAchievements, $now),
    );
    let internalNotAchieved = $derived(
        list.flatMap((a) => (a.kind === "internal" && !a.done ? [a.id] : [])),
    );
    let achieved = $derived(
        list.flatMap((a) =>
            !a.done ? [] : a.kind === "internal" ? [`learnToEarn.${a.id}`] : [a.achievement.name],
        ),
    );
    // of every achievement offered or earned and every partner one, as the old list counted them
    let percComplete = $derived(
        Math.round(
            (achieved.length /
                (list.filter((a) => a.kind === "internal").length + externalAchievements.length)) *
                100,
        ),
    );
    let validExternalNotAchieved = $derived(
        list.flatMap((a) => (a.kind === "external" && !a.done ? [a.achievement] : [])),
    );
</script>

<Overlay {onClose} dismissible>
    <ModalContent closeIcon {onClose}>
        {#snippet header()}
            <span class="header"><Translatable resourceKey={i18nKey("learnToEarn.title")} /></span>
        {/snippet}

        {#snippet body()}
            <div class="body">
                <div class="tabs">
                    <!-- svelte-ignore a11y_click_events_have_key_events -->
                    <div
                        tabindex="0"
                        role="button"
                        onclick={() => selectTab("todo")}
                        class:selected={selectedTab === "todo"}
                        class="tab">
                        <Translatable resourceKey={i18nKey("learnToEarn.todo")} />
                    </div>
                    {#if externalAchievements.length > 0}
                        <!-- svelte-ignore a11y_click_events_have_key_events -->
                        <div
                            tabindex="0"
                            role="button"
                            onclick={() => selectTab("external")}
                            class:selected={selectedTab === "external"}
                            class="tab">
                            <Translatable resourceKey={i18nKey("learnToEarn.external")} />
                            <div class="icon">
                                <Tooltip position={"bottom"} align={"end"}>
                                    <InformationOutline
                                        size={"1.2em"}
                                        color={selectedTab === "external"
                                            ? "var(--txt)"
                                            : "var(--txt-light)"} />
                                    {#snippet popupTemplate()}
                                        <Translatable
                                            resourceKey={i18nKey("learnToEarn.externalInfo")} />
                                    {/snippet}
                                </Tooltip>
                            </div>
                        </div>
                    {/if}
                    <!-- svelte-ignore a11y_click_events_have_key_events -->
                    <div
                        tabindex="0"
                        role="button"
                        onclick={() => selectTab("done")}
                        class:selected={selectedTab === "done"}
                        class="tab">
                        <Translatable resourceKey={i18nKey("learnToEarn.done")} />
                    </div>
                </div>
                {#if selectedTab === "todo"}
                    <div class="list">
                        {#if internalNotAchieved.length === 0}
                            <div class="empty">
                                <div class="emoji">😎</div>
                                <div class="msg">
                                    <Translatable
                                        resourceKey={i18nKey("learnToEarn.nothingLeftToDo")} />
                                </div>
                            </div>
                        {:else}
                            {#each internalNotAchieved as achievement}
                                <div class="achievement">
                                    <div class="no icon">
                                        <CheckCircleOutline size={$iconSize} color={"#ccc"} />
                                    </div>
                                    <Translatable
                                        resourceKey={i18nKey(`learnToEarn.${achievement}`)} />
                                </div>
                            {/each}
                        {/if}
                    </div>
                {/if}
                {#if selectedTab === "done"}
                    <div class="list">
                        {#if achieved.length === 0}
                            <div class="empty">
                                <div class="emoji">😢</div>
                                <div class="msg">
                                    <Translatable
                                        resourceKey={i18nKey("learnToEarn.nothingDone")} />
                                </div>
                            </div>
                        {:else}
                            {#each achieved as achievement}
                                <div class="achievement">
                                    <div class="yes icon">
                                        <CheckCircle
                                            size={$iconSize}
                                            color={"var(--toast-success-bg)"} />
                                    </div>
                                    <Translatable resourceKey={i18nKey(achievement)} />
                                </div>
                            {/each}
                        {/if}
                    </div>
                {/if}
                {#if selectedTab === "external"}
                    <div class="list">
                        {#if validExternalNotAchieved.length === 0}
                            <div class="empty">
                                <div class="emoji">😎</div>
                                <div class="msg">
                                    <Translatable
                                        resourceKey={i18nKey("learnToEarn.nothingLeftToDo")} />
                                </div>
                            </div>
                        {:else}
                            {#each validExternalNotAchieved as achievement}
                                <div class="achievement external">
                                    <div class="external icon">
                                        <img
                                            class="logo"
                                            src={client.achievementLogo(achievement.id)}
                                            alt={achievement.name} />
                                        <ExternalLink
                                            iconColor={"var(--txt)"}
                                            href={partnerAchievementUrl(achievement, user)}>
                                            {achievement.name}
                                        </ExternalLink>
                                        <div class="reward">
                                            {achievement.chitReward.toLocaleString()}
                                        </div>
                                    </div>
                                </div>
                            {/each}
                        {/if}
                    </div>
                {/if}
            </div>
        {/snippet}

        {#snippet footer()}
            <span class="footer">
                <div class="perc">
                    <Progress size={"45px"} percent={percComplete}>
                        <Translatable
                            resourceKey={i18nKey("learnToEarn.percentageComplete", {
                                perc: percComplete,
                            })} />
                    </Progress>
                </div>
                <Button small onClick={onClose}>
                    <Translatable resourceKey={i18nKey("close")} />
                </Button>
            </span>
        {/snippet}
    </ModalContent>
</Overlay>

<style lang="scss">
    :global(.tab .icon .noselect) {
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .achievement {
        display: flex;
        gap: $sp3;

        &.external {
            margin-bottom: $sp2;
        }
    }

    .perc {
        flex: auto;
        color: var(--txt);
    }

    .footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: $sp4;
    }

    .tabs {
        display: flex;
        align-items: center;
        @include font(medium, normal, fs-90);
        color: var(--txt-light);
        gap: $sp5;
        border-bottom: 1px solid var(--bd);
        cursor: pointer;
        margin-bottom: $sp5;

        @include mobile() {
            gap: $sp4;
        }

        .tab {
            padding-bottom: 10px;
            margin-bottom: -2px;
            border-bottom: 3px solid transparent;
            white-space: nowrap;
            display: flex;
            align-items: center;
            gap: $sp2;

            &.selected {
                color: var(--txt);
                border-bottom: 3px solid var(--txt);
            }
        }
    }

    .list {
        height: 400px;
        @include nice-scrollbar();
    }

    .empty {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        height: 100%;
        padding: 0 25%;
        gap: $sp4;
        text-align: center;

        .emoji {
            @include font(book, normal, fs-260);
        }
        .msg {
            @include font(bold, normal, fs-140);
        }
    }

    .logo {
        width: toRem(20);
        height: toRem(20);
    }

    .external {
        display: flex;
        align-items: center;
        gap: $sp3;
    }

    .reward {
        background: var(--button-bg);
        color: var(--button-txt);
        padding: $sp1 $sp2;
        border-radius: $sp2;
        @include font(light, normal, fs-70);
    }
</style>
