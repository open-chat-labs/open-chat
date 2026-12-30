<script lang="ts">
    import { identityStateStore, locationStore, OpenChat } from "@client";
    import { switchInterface, useInterfaceSwitch } from "@src/logic/layout/siteSwitch";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import Launch from "./Launch.svelte";
    import Link from "./Link.svelte";

    const client = getContext<OpenChat>("client");

    interface Props {
        showBlog: boolean;
    }

    let { showBlog }: Props = $props();

    // for someone who picked the classic interface
    const interfaceSwitch = useInterfaceSwitch();
</script>

<div class="menu-items">
    <div class="nav">
        <div class="menu-item">
            <Link selected={$locationStore === "/features"} mode={"menu"} path="features"
                >Features</Link
            >
        </div>
        <div class="menu-item">
            <Link selected={$locationStore === "/roadmap"} mode={"menu"} path="roadmap"
                >Roadmap</Link
            >
        </div>
        <div class="menu-item">
            <Link selected={$locationStore === "/whitepaper"} mode={"menu"} path="whitepaper"
                >Whitepaper</Link
            >
        </div>
        <div class="menu-item">
            <Link selected={$locationStore === "/architecture"} mode={"menu"} path="architecture"
                >Architecture</Link
            >
        </div>
        {#if showBlog}
            <div class="menu-item">
                <Link selected={$locationStore.startsWith("/blog")} mode={"menu"} path="blog"
                    >Blog</Link
                >
            </div>
        {/if}
        <div class="menu-item">
            <Link selected={$locationStore.startsWith("/faq")} mode={"menu"} path="faq">FAQs</Link>
        </div>
        <div class="menu-item">
            <Link selected={$locationStore.startsWith("/terms")} mode={"menu"} path="terms"
                >Terms</Link
            >
        </div>
        <div class="menu-item">
            <Link selected={$locationStore.startsWith("/privacy")} mode={"menu"} path="privacy"
                >Privacy</Link
            >
        </div>
        {#if interfaceSwitch === "new"}
            <Link onLinkClicked={() => switchInterface("new")} mode={"menu"}
                >{$_("layoutSwitch.toNew")}</Link
            >
        {/if}
        {#if $identityStateStore.kind === "logged_in"}
            <Link onLinkClicked={() => client.logout()} mode={"menu"}>Logout</Link>
        {/if}
        <div class="menu-item">
            <Launch />
        </div>
    </div>
</div>

<style lang="scss">
    a {
        color: inherit;
    }

    .menu-items {
        @include font(bold, normal, fs-100);
        display: flex;
        justify-content: space-between;
        align-items: center;
        width: 100%;
        gap: $sp5;

        .nav {
            display: flex;
            justify-content: flex-start;
            align-items: center;
            gap: $sp5;
        }
    }
</style>
