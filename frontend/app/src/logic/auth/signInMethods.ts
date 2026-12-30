import { AuthProvider, type HandleMagicLinkResponse, type UserSummary } from "@client";
import type { PageAuth } from "@openchat/ui/src/pages/pageAuth.svelte";
import { ETH_WALLET_ICONS, ethWalletIcon, uniqueByName } from "@src/utils/ethWallets";

// Mapping between the client's sign-in (identity states, providers, responses) and AuthDialog's
// props, whose names for them the native tree's sign-in uses too. The calls themselves are in
// signIn.ts.

/** A way to sign in, as AuthDialog names it: a method, or the emailed link. */
export type AuthOption = NonNullable<PageAuth["methods"]>[number];
export type AuthMethod = Exclude<AuthOption, "email">;
export type AuthPerson = NonNullable<PageAuth["referrer"]>;
export type SignupDetails = Parameters<NonNullable<PageAuth["onSignup"]>>[0];
/** The two kinds of wallet to sign in with. */
export type WalletChain = keyof NonNullable<PageAuth["wallets"]>;
/** A wallet to pick: its id, its name and its icon. */
export type AuthWallet = Extract<
    NonNullable<PageAuth["wallets"]>[WalletChain],
    readonly unknown[]
>[number];
/** What became of an email link's code: signed in here, on the page that asked for it, or not. */
export type EmailLinkResult = "signed_in" | "elsewhere" | "expired" | "invalid";
/** Why a sign-in failed, in words to show. */
export type AuthFailure = { reason: string };
export type EmailLinkSent = { code: string };

export const PROVIDERS: Record<AuthMethod, AuthProvider> = {
    passkey: AuthProvider.PASSKEY,
    ii: AuthProvider.II,
    nfid: AuthProvider.NFID,
    eth: AuthProvider.ETH,
    sol: AuthProvider.SOL,
};

/** A sign-in option (signInOptions) as AuthDialog names it. */
export const OPTIONS: Record<AuthProvider, AuthOption> = {
    [AuthProvider.PASSKEY]: "passkey",
    [AuthProvider.EMAIL]: "email",
    [AuthProvider.II]: "ii",
    [AuthProvider.ETH]: "eth",
    [AuthProvider.SOL]: "sol",
    [AuthProvider.NFID]: "nfid",
};

/**
 * The Ethereum wallets to pick from, as the old UI's SigninWithEth lists wagmi's connectors: the
 * configured ones first, then any the browser announces (EIP-6963), one per name, with our icon
 * for the configured ones and the wallet's own for the rest.
 */
export function uniqueWallets(
    connectors: readonly { id: string; name: string; icon?: string }[],
): AuthWallet[] {
    return uniqueByName(connectors).map((c) => ({
        id: c.id,
        name: c.name,
        icon: ethWalletIcon(c),
    }));
}

export const WALLETS: Record<WalletChain, AuthWallet[]> = {
    // wagmi connector ids
    eth: [
        { id: "metaMaskSDK", name: "MetaMask", icon: ETH_WALLET_ICONS.metaMaskSDK },
        {
            id: "coinbaseWalletSDK",
            name: "Coinbase Wallet",
            icon: ETH_WALLET_ICONS.coinbaseWalletSDK,
        },
        { id: "walletConnect", name: "WalletConnect", icon: ETH_WALLET_ICONS.walletConnect },
    ],
    // Solana wallet adapter names, with our icon for an adapter that has none (solWallets)
    sol: [
        { id: "Phantom", name: "Phantom" },
        { id: "Coinbase Wallet", name: "Coinbase Wallet", icon: "/assets/coinbase.svg" },
        { id: "WalletConnect", name: "WalletConnect", icon: "/assets/walletconnect.svg" },
    ],
};

/**
 * The Solana wallets to pick from, as the old UI's SigninWithSol lists the wallet adapters: with
 * the adapter's own icon, else ours.
 */
export function solWallets(adapters: readonly { name: string; icon?: string }[]): AuthWallet[] {
    return adapters.map((a) => ({
        id: a.name,
        name: a.name,
        icon: a.icon || WALLETS.sol.find((w) => w.id === a.name)?.icon,
    }));
}

export function person(user: UserSummary): AuthPerson {
    return {
        userId: user.userId,
        name: user.displayName ?? user.username,
        handle: user.username,
        grad: "var(--accent)",
    };
}

/** What became of an email link's code (client.handleMagicLink), as AuthDialog names it. */
export function emailLinkResult(kind: HandleMagicLinkResponse["kind"]): EmailLinkResult {
    switch (kind) {
        case "success":
            return "signed_in";
        case "session_not_found":
            return "elsewhere";
        case "link_expired":
            return "expired";
        default:
            return "invalid";
    }
}
