<!-- One of the website's other ways to sign in, in a phone's browser (#11015): "Sign in with …". -->
<script lang="ts">
    import type { OtherWay } from "@src/logic/auth/signInWays";
    import { _ } from "svelte-i18n";
    import SignInWay from "./SignInWay.svelte";
    import { otherWayCard } from "./start.adapter";

    type Props = { way: OtherWay; busy: boolean; disabled: boolean; onClick: () => void };

    let { way, busy, disabled, onClick }: Props = $props();

    const card = $derived(otherWayCard(way, (key) => $_(key)));
</script>

<SignInWay
    label={$_(card.key, { values: card.values })}
    icon={card.icon}
    {busy}
    {disabled}
    {onClick} />
