import { generateKeyPairSync, sign } from "node:crypto";
// from the frontend's node_modules, where wagmi brings it: Node has no keccak or secp256k1 recovery
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { openOtherWays, type User } from "./users";

// Stand-in browser wallets holding a throwaway key, for signing in with Ethereum and Solana. The
// page gets a wallet object that answers the app the way a real wallet extension does, and its
// signing is done here, in Node, with the key never in the page.

/** A wallet that can be put into any number of people's browsers, all holding the same key. */
export type Wallet = {
    /** What the app lists it as, in "Choose your … wallet". */
    name: string;
    install(user: User): Promise<void>;
};

/**
 * An Ethereum wallet the app finds as browsers announce theirs (EIP-6963), answering
 * `eth_requestAccounts` and `personal_sign` (what SIWE needs).
 */
export function ethereumWallet(): Wallet {
    const account = privateKeyToAccount(generatePrivateKey());
    const name = "E2E Wallet";
    return {
        name,
        async install(user) {
            await user.context.exposeFunction("__e2eEthSign", (hex: string) =>
                account.signMessage({ message: { raw: hex as `0x${string}` } }),
            );
            await user.context.addInitScript(
                ({ address, name }) => {
                    const provider = {
                        async request({ method, params }: { method: string; params?: unknown[] }) {
                            switch (method) {
                                case "eth_requestAccounts":
                                case "eth_accounts":
                                    return [address];
                                case "eth_chainId":
                                    return "0x1";
                                case "net_version":
                                    return "1";
                                case "wallet_requestPermissions":
                                case "wallet_getPermissions":
                                    return [{ parentCapability: "eth_accounts" }];
                                case "personal_sign":
                                    return (
                                        window as unknown as {
                                            __e2eEthSign(hex: string): Promise<string>;
                                        }
                                    ).__e2eEthSign(params![0] as string);
                                default:
                                    throw Object.assign(new Error(`Unsupported: ${method}`), {
                                        code: 4200,
                                    });
                            }
                        },
                        on() {},
                        removeListener() {},
                    };
                    const detail = Object.freeze({
                        info: {
                            uuid: "8d3f7c52-6a2e-4c8e-9a51-e2e0e2e0e2e0",
                            name,
                            icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>",
                            rdns: "test.e2e.wallet",
                        },
                        provider,
                    });
                    const announce = () =>
                        window.dispatchEvent(
                            new CustomEvent("eip6963:announceProvider", { detail }),
                        );
                    window.addEventListener("eip6963:requestProvider", announce);
                    announce();
                },
                { address: account.address, name },
            );
        },
    };
}

/**
 * A Solana wallet where the Phantom adapter looks for one (`window.phantom.solana`), answering
 * `connect` and `signMessage` (what SIWS needs).
 */
export function solanaWallet(): Wallet {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    // an Ed25519 public key's DER ends with its 32 raw bytes
    const raw = [...publicKey.export({ format: "der", type: "spki" }).subarray(-32)];
    return {
        name: "Phantom",
        async install(user) {
            await user.context.exposeFunction("__e2eSolSign", (bytes: number[]) => [
                ...sign(null, Buffer.from(bytes), privateKey),
            ]);
            await user.context.addInitScript(
                ({ raw }) => {
                    const key = new Uint8Array(raw);
                    const publicKey = { toBytes: () => key, toBuffer: () => key };
                    const wallet = {
                        isPhantom: true,
                        isConnected: false,
                        publicKey: null as typeof publicKey | null,
                        async connect() {
                            wallet.isConnected = true;
                            wallet.publicKey = publicKey;
                            return { publicKey };
                        },
                        async disconnect() {
                            wallet.isConnected = false;
                            wallet.publicKey = null;
                        },
                        async signMessage(message: Uint8Array) {
                            const signature = await (
                                window as unknown as {
                                    __e2eSolSign(bytes: number[]): Promise<number[]>;
                                }
                            ).__e2eSolSign([...message]);
                            return { signature: new Uint8Array(signature), publicKey };
                        },
                        on() {},
                        off() {},
                    };
                    Object.assign(window, {
                        isPhantomInstalled: true,
                        phantom: { solana: wallet },
                    });
                },
                { raw },
            );
        },
    };
}

/** Signs in through the wallet: OpenChat's sign-in, the chain, then the wallet. */
export async function signInWithWallet(
    user: User,
    chain: "Ethereum" | "Solana",
    wallet: Wallet,
): Promise<void> {
    const page = user.page;
    await openOtherWays(user);
    const way = user.tree === "desktop" ? chain : `Sign in with ${chain}`;
    // the last one: used last, it's also on Welcome back, under this screen on a phone
    await page.getByRole("button", { name: way, exact: true }).last().click();
    await page.getByRole("button", { name: wallet.name, exact: true }).click();
}
