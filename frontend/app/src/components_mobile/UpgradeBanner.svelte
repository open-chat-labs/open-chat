<script lang="ts">
    import { Body, BodySmall, ColourVars, Column, Row } from "component-lib";
    import { useNewVersionNotice } from "@src/logic/version/newVersionNotice.svelte";
    import { i18nKey } from "../i18n/i18n";
    import Translatable from "@shared_components/Translatable.svelte";

    // the check, the countdown and the reload are logic/version's, shared with every tree
    const notice = useNewVersionNotice();
    const offer = $derived(notice.offer);

    function reload(ev: Event) {
        notice.reloadNow();
        ev.preventDefault();
    }
</script>

{#if offer !== undefined}
    <Column
        mainAxisAlignment={"center"}
        crossAxisAlignment={"center"}
        backgroundColor={ColourVars.validationWarning}
        padding={"lg"}
        supplementalClass={"upgrade_banner"}>
        <Row wrap>
            <Body width={"hug"} fontWeight={"bold"}>
                <Translatable resourceKey={offer.message} />
            </Body>
        </Row>
        <BodySmall width={"hug"} fontWeight={"light"}>
            <a href="/" onclick={reload}><Translatable resourceKey={i18nKey("updateNow")} /></a>
        </BodySmall>
    </Column>
{/if}

<style lang="scss">
    a {
        text-decoration: underline;
        text-underline-offset: $sp1;
        cursor: pointer;
        color: inherit;
    }
</style>
