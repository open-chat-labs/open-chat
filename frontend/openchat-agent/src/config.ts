import type { Logger } from "@shared";
import { type GroupInvite } from "@shared";

export type AgentConfig = {
    icUrl: string;
    iiDerivationOrigin?: string;
    openStorageIndexCanister: string;
    groupIndexCanister: string;
    notificationsCanister: string;
    onlineCanister: string;
    dailyPuzzleCanister: string;
    userIndexCanister: string;
    translationsCanister: string;
    registryCanister: string;
    identityCanister: string;
    internetIdentityUrl: string;
    internetIdentityCanister: string;
    nfidUrl: string;
    userGeekApiKey: string;
    enableMultiCrypto?: boolean;
    blobUrlPattern: string;
    // empty where there's no price service: the prices then come from ICPSwap
    priceServiceUrl: string;
    canisterUrlPath: string;
    proposalBotCanister: string;
    signInWithEmailCanister: string;
    signInWithEthereumCanister: string;
    signInWithSolanaCanister: string;
    oneSecForwarderCanister: string;
    oneSecMinterCanister: string;
    bitcoinMainnetEnabled: boolean;
    groupInvite?: GroupInvite;
    logger: Logger;
    accountLinkingCodesEnabled: boolean;
    websiteVersion: string;
};
