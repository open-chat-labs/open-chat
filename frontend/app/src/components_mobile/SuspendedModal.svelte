<script lang="ts">
    import { Body, Button, ColourVars, Column, H2, Row, Sheet } from "component-lib";
    import { currentUserStore, type OpenChat } from "@client";
    import { getContext } from "svelte";
    import RobotDead from "svelte-material-icons/RobotDeadOutline.svelte";
    import { _ } from "svelte-i18n";
    import { i18nKey, interpolate } from "../i18n/i18n";
    import { SuspensionReview, suspensionNotice } from "@src/logic/moderation/suspension.svelte";
    import Translatable from "@shared_components/Translatable.svelte";

    const client = getContext<OpenChat>("client");

    interface Props {
        onClose: () => void;
    }

    let { onClose }: Props = $props();

    const review = new SuspensionReview(client);

    let suspensionDetails = $derived($currentUserStore.suspensionDetails);
    let notice = $derived(
        suspensionDetails === undefined
            ? undefined
            : interpolate($_, suspensionNotice(suspensionDetails).appeal),
    );
</script>

<Sheet onDismiss={onClose}>
    <Column crossAxisAlignment={"center"} gap={"xl"} padding={"xl"}>
        <H2 width={"hug"} fontWeight={"bold"} colour={"primary"}>
            <Translatable resourceKey={i18nKey("accountSuspended")} />
        </H2>
        <Row padding={["lg", "zero"]} mainAxisAlignment={"center"}>
            <RobotDead color={ColourVars.primary} size={"6rem"} />
        </Row>
        <Column>
            {#if $currentUserStore.suspensionDetails?.reason !== undefined}
                <Row gap={"sm"}>
                    <Body width={"hug"} colour={"primary"}>
                        <Translatable resourceKey={i18nKey("suspendedNotice.reason")} />
                    </Body>
                    <Body width={"hug"}>{$currentUserStore.suspensionDetails?.reason}</Body>
                </Row>
            {/if}
        </Column>
        <Body colour={"textSecondary"}>{notice}</Body>
        <Body colour={"textSecondary"}>
            <Translatable resourceKey={i18nKey("suspendedContest.info")} />
        </Body>
        <Button
            loading={review.state === "requesting"}
            disabled={!review.canRequest}
            onClick={() => review.request()}>
            <Translatable resourceKey={i18nKey("suspendedContest.button")} />
        </Button>
        {#if review.outcome !== undefined}
            <Body><Translatable resourceKey={review.outcome} /></Body>
        {/if}
    </Column>
</Sheet>
