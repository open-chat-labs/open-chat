<script lang="ts">
    import { subscribe } from "@client";
    import { flushPendingNavigation, navigate } from "@utils/navigation";
    import { onMount } from "svelte";
    import Overlay from "../components/Overlay.svelte";
    import SignInWithMagicLink from "../components/SignInWithMagicLink.svelte";

    // Where an emailed link lands (`/home?auth…`) when it's opened at phone width: the page to
    // enter its code on, as the desktop home page shows it. Anything else that comes to `/home`
    // here goes to the app.
    const emailedLink = new URLSearchParams(window.location.search).has("auth");

    onMount(() => {
        // nothing else is mounted here to see a navigation through (Home's SlidingModals does it)
        const unsubscribe = subscribe("closeModalStack", flushPendingNavigation);
        if (!emailedLink) navigate("/");
        return unsubscribe;
    });
</script>

{#if emailedLink}
    <Overlay>
        <SignInWithMagicLink onClose={() => navigate("/")} />
    </Overlay>
{/if}
