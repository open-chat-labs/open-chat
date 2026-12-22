import { afterEach, describe, expect, test, vi } from "vitest";

// An app store build moves no crypto (the epic's store build; invariant 6): it has no wallet, so
// none of the wallet's screens (the root, a token's page, Send, Receive and Swap) is in it.
describe("an app store build's screens", () => {
    test("leave out the wallet's, flows and all", async () => {
        vi.resetModules();
        vi.doMock("@src/utils/features", async (original) => ({
            ...(await original<typeof import("@src/utils/features")>()),
            disableWalletFeature: true,
        }));
        const { screens } = await import("./screens");
        expect(screens.wallet).toBeUndefined();
        expect(screens.token).toBeUndefined();
        expect(screens.wallet_flow).toBeUndefined();
        vi.doUnmock("@src/utils/features");
    });

    test("a full build has them", async () => {
        vi.resetModules();
        vi.doMock("@src/utils/features", async (original) => ({
            ...(await original<typeof import("@src/utils/features")>()),
            disableWalletFeature: false,
        }));
        const { screens } = await import("./screens");
        expect(screens.wallet).toBeDefined();
        expect(screens.wallet_flow).toBeDefined();
        vi.doUnmock("@src/utils/features");
    });
});

// #10379 invariant 1: a store build has no way to buy streak insurance, which is paid in CHAT (the
// epic's "no purchase paid in tokens"). Run from OC_APP_STORE, as a store build sets it: there's no
// insurance screen to push, whatever pushes it, and the flag CHIT's hero hands insuranceRow
// (ChitScreen) is on, so the row is left out.
describe("streak insurance in an app store build", () => {
    const insurance = { daysInsured: 5, daysMissed: 2 };

    async function build(store: boolean) {
        vi.stubEnv("OC_APP_STORE", store ? "true" : "false");
        vi.resetModules();
        const [{ screens }, { insuranceRow }, { disableStreakInsuranceFeature }] =
            await Promise.all([
                import("./screens"),
                import("@src/logic/chit/chitScreen"),
                import("@src/utils/features"),
            ]);
        return {
            off: disableStreakInsuranceFeature,
            screen: screens.streak_insurance,
            row: insuranceRow(insurance, disableStreakInsuranceFeature),
        };
    }

    afterEach(() => {
        vi.unstubAllEnvs();
        vi.resetModules();
    });

    test("leaves out the row and the screen", async () => {
        const { off, screen, row } = await build(true);
        expect(off).toBe(true);
        expect(screen).toBeUndefined();
        expect(row).toBeUndefined();
    });

    test("a full build has both", async () => {
        const { off, screen, row } = await build(false);
        expect(off).toBe(false);
        expect(screen).toBeDefined();
        expect(row).toEqual({ held: 3, used: 2 });
    });
});
