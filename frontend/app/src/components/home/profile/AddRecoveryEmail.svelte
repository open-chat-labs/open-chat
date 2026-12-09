<script lang="ts">
    import { i18nKey } from "../../../i18n/i18n";
    import Overlay from "../../Overlay.svelte";
    import LinkAccounts from "./LinkAccounts.svelte";
    import LinkAccountsModal from "./LinkAccountsModal.svelte";

    // Adding a recovery email (logic/auth/recoveryEmail): with an address, the one typed when
    // signing up, the link is emailed to it straight away; without, the person picks what to add

    interface Props {
        email?: string;
        onClose: () => void;
    }

    let { email, onClose }: Props = $props();
</script>

<Overlay dismissible {onClose}>
    <LinkAccountsModal {onClose}>
        <LinkAccounts
            explanations={[i18nKey("identity.recoveryEmail.explain")]}
            iiPrincipal={undefined}
            linkInternetIdentity={false}
            recoveryEmail={email}
            onProceed={onClose}
            {onClose} />
    </LinkAccountsModal>
</Overlay>
