<!-- The QR code of the reader's invite (referral) link, as the profile's invite section and the
     OpenChat bot's referral card show it: as the old UI's QRCode, a spinner while it loads, and a
     failure says so. It fills the box its host gives it. -->
<script lang="ts">
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import { _ } from "svelte-i18n";

    interface Props {
        link: string;
    }

    let { link }: Props = $props();
</script>

{#await import("svelte-qrcode-image")}
    <div class="qr-state"><Spinner size={24} /></div>
{:then { QRCodeImage }}
    <QRCodeImage
        text={link}
        errorCorrectionLevel="Q"
        margin={0}
        altText={$_("ui.profileDialog.invite.qrAlt")} />
{:catch}
    <div class="qr-state">{$_("qrCodeLoadFailed")}</div>
{/await}

<style lang="scss">
    .qr-state {
        display: grid;
        place-items: center;
        width: 100%;
        height: 100%;
        text-align: center;
        font: var(--weight-regular) var(--text-sm) / 1.3 var(--font-sans);
        color: var(--ink-3);
    }
</style>
