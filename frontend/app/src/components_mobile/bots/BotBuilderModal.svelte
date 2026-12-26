<script lang="ts">
    import { Column, CommonButton, Row } from "component-lib";
    import {
        currentUserIdStore,
        OpenChat,
        type ExternalBot,
    } from "@client";
    import { getContext, onDestroy, untrack } from "svelte";
    import { i18nKey } from "../../i18n/i18n";
    import { toastStore } from "../../stores/toast";
    import { BotBuilder as BotBuilderForm } from "@src/logic/bots/botBuilder.svelte";
    import SlidingPageContent from "../home/SlidingPageContent.svelte";
    import FancyLoader from "../icons/FancyLoader.svelte";
    import Translatable from "@shared_components/Translatable.svelte";
    import BotBuilder from "./AutoBotBuilder.svelte";
    import ChooseBot from "./ChooseBot.svelte";

    const client = getContext<OpenChat>("client");

    interface Props {
        onClose: () => void;
        mode: "register" | "update" | "remove";
    }

    let { onClose, mode = "register" }: Props = $props();

    let removing = $state(false);
    let form = $state.raw(
        untrack(() =>
            mode === "register"
                ? new BotBuilderForm(client, { kind: "new", ownerId: $currentUserIdStore })
                : undefined,
        ),
    );
    // closed while it was being sent: `onClose` would close whatever has opened since
    let closed = false;
    onDestroy(() => {
        closed = true;
        form?.destroy();
    });

    async function submit() {
        const outcome = await form?.submit();
        if (outcome?.kind === "saved" && !closed) onClose();
        if (outcome?.kind === "failed") toastStore.showFailureToast(outcome.message);
    }

    function remove(id: string) {
        removing = true;
        client
            .removeBot(id)
            .then((success) => {
                if (!success) {
                    toastStore.showFailureToast(i18nKey("Unable to remove bot"));
                } else {
                    console.log("Bot removed");
                    if (!closed) onClose();
                }
            })
            .finally(() => (removing = false));
    }

    function selectBot(bot: ExternalBot) {
        if (bot.ownerId === $currentUserIdStore) {
            if (mode === "update") {
                form = new BotBuilderForm(client, bot);
            } else if (mode === "remove") {
                remove(bot.id);
            }
        }
    }

    let titleKey = $derived.by(() => {
        switch (mode) {
            case "register":
                return i18nKey("bots.builder.title");
            case "update":
                return form === undefined
                    ? i18nKey("bots.update_bot.select")
                    : i18nKey("bots.update_bot.title", { name: form.name });
            case "remove":
                return i18nKey("bots.update_bot.remove");
        }
    });
</script>

<SlidingPageContent onBack={onClose} title={titleKey}>
    <Column height={"fill"} gap={"xl"} padding={"xl"}>
        {#if form === undefined}
            {#if !removing && (mode === "update" || mode === "remove")}
                <ChooseBot ownedOnly onSelect={selectBot} />
            {/if}
            {#if mode === "remove" && removing}
                <div class="loader">
                    <FancyLoader />
                </div>
            {/if}
        {:else}
            <BotBuilder {form} />
        {/if}

        {#if form !== undefined}
            <Row crossAxisAlignment={"center"} mainAxisAlignment={"end"} gap={"md"}>
                <CommonButton onClick={onClose} size={"small_text"}>
                    <Translatable resourceKey={i18nKey("cancel")} />
                </CommonButton>
                {#if mode !== "remove"}
                    <CommonButton
                        mode={"active"}
                        size={"medium"}
                        onClick={submit}
                        disabled={!form?.valid || form.busy}
                        loading={form?.busy}>
                        <Translatable
                            resourceKey={mode === "update"
                                ? i18nKey("bots.update_bot.action")
                                : i18nKey("bots.add.action")} />
                    </CommonButton>
                {/if}
            </Row>
        {/if}
    </Column>
</SlidingPageContent>

<style lang="scss">
    .loader {
        width: toRem(50);
        height: toRem(50);
        margin: auto;
    }
</style>
