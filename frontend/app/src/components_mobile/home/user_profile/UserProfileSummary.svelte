<script lang="ts">
    import { i18nKey, interpolate } from "@src/i18n/i18n";
    import {
        Body,
        ColourVars,
        CommonButton,
        Container,
        IconButton,
        MenuItem,
        MenuTrigger,
        StatusCard,
    } from "component-lib";
    import {
        allUsersStore,
        currentUserIdStore,
        currentUserProfileStore,
        OpenChat,
        publish,
        type LinkedAuthenticationPrincipal,
        userMetricsStore,
    } from "@client";
    import { hasOneSignInMethod, recoveryEmailToConfirm } from "@src/logic/auth/recoveryEmail.svelte";
    import { getContext, onMount } from "svelte";
    import { _ } from "svelte-i18n";
    import DotsVertical from "svelte-material-icons/DotsVertical.svelte";
    import Share from "svelte-material-icons/ShareVariantOutline.svelte";
    import Translatable from "@shared_components/Translatable.svelte";
    import AddRecoveryEmail from "../profile/AddRecoveryEmail.svelte";
    import Stats from "../Stats.svelte";
    import UserProfileSummaryCard from "./UserProfileSummaryCard.svelte";

    const client = getContext<OpenChat>("client");

    let user = $derived($allUsersStore.get($currentUserIdStore) ?? client.nullUser("unknown"));
    let profile = $derived($currentUserProfileStore);
    // the account's ways to sign in, to say so when there's only one
    let signInMethods = $state<LinkedAuthenticationPrincipal[]>();
    let addingRecoveryEmail = $state(false);

    onMount(() => {
        client.getUser($currentUserIdStore).then((u) => {
            if (u) {
                user = u;
            }
        });
        loadSignInMethods();
    });

    function loadSignInMethods() {
        client
            .getAuthenticationPrincipals()
            .then((linked) => (signInMethods = linked))
            .catch((err) => console.warn("Unable to load the ways to sign in", err));
    }

    function recoveryEmailClosed() {
        addingRecoveryEmail = false;
        loadSignInMethods();
    }

    function appSettings() {
        publish("appSettings");
    }

    function userInformation() {
        publish("userInformation");
    }

    function shareProfile() {
        publish("userProfileShare");
    }
</script>

<Container
    padding={"lg"}
    gap={"lg"}
    height={"fill"}
    crossAxisAlignment={"center"}
    direction={"vertical"}>
    <Container padding={["zero", "zero", "huge", "zero"]} gap={"xxl"} direction={"vertical"}>
        {#if user !== undefined && profile !== undefined}
            <UserProfileSummaryCard {user} {profile}>
                {#snippet buttons()}
                    <IconButton onclick={shareProfile} size={"md"} mode={"dark"}>
                        {#snippet icon(color)}
                            <Share {color} />
                        {/snippet}
                    </IconButton>
                    <MenuTrigger position={"bottom"} align={"end"}>
                        <IconButton size={"md"} mode={"dark"}>
                            {#snippet icon(color)}
                                <DotsVertical {color} />
                            {/snippet}
                        </IconButton>
                        {#snippet menuItems()}
                            <MenuItem onclick={userInformation}>
                                <Translatable resourceKey={i18nKey("Edit profile")} />
                            </MenuItem>
                            <MenuItem onclick={appSettings}>
                                <Translatable resourceKey={i18nKey("App settings")} />
                            </MenuItem>
                            <MenuItem
                                danger
                                onclick={() => client.logout()}>
                                <Translatable resourceKey={i18nKey("Logout")} />
                            </MenuItem>
                        {/snippet}
                    </MenuTrigger>
                {/snippet}
            </UserProfileSummaryCard>
        {/if}

        <!-- Unique person ("verified user") verification is suspended -->

        {#if hasOneSignInMethod(signInMethods)}
            <Container gap={"md"} direction={"vertical"} padding={["zero", "md"]}>
                <StatusCard
                    background={ColourVars.surface0}
                    mode={"warning"}
                    title={interpolate($_, i18nKey("identity.recoveryEmail.add"))}
                    body={interpolate($_, i18nKey("identity.recoveryEmail.oneMethod"))} />
                <CommonButton
                    mode={"active"}
                    size={"medium"}
                    onClick={() => (addingRecoveryEmail = true)}>
                    <Translatable resourceKey={i18nKey("identity.recoveryEmail.add")} />
                </CommonButton>
            </Container>
        {/if}

        <Container gap={"lg"} direction={"vertical"} padding={["zero", "md"]}>
            <Body colour={"textSecondary"} fontWeight={"bold"}>
                <Translatable resourceKey={i18nKey("User stats")}></Translatable>
            </Body>
            <Stats showReported stats={$userMetricsStore} />
        </Container>
    </Container>
</Container>

{#if addingRecoveryEmail}
    <AddRecoveryEmail
        email={recoveryEmailToConfirm($currentUserIdStore)}
        onClose={recoveryEmailClosed} />
{/if}

<style lang="scss">
    :global(.container.user_profile_summary_buttons) {
        margin-top: auto;
        margin-bottom: var(--sp-md);
    }
</style>
