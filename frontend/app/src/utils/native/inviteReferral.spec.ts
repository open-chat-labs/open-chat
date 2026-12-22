import { beforeEach, expect, test, vi } from "vitest";

const tauri = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => tauri);

const shared = vi.hoisted(() => ({ isIosTauriApp: vi.fn(() => false) }));
vi.mock("@shared", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    ...shared,
}));

const deepLink = vi.hoisted(() => ({ getCurrent: vi.fn() }));
vi.mock("@tauri-apps/plugin-deep-link", () => deepLink);

import { coldStartIntents } from "./coldStart.svelte";
import { handOverInviteReferral } from "./inviteReferral";

const referrer = "rrkah-fqaaa-aaaaa-aaaaq-cai";
const link = `https://oc.app/group/2lcnt-ryaaa-aaaaf-aaula-cai?ref=${referrer}&code=abc`;

beforeEach(() => {
    coldStartIntents.take();
    shared.isIosTauriApp.mockReturnValue(false);
});

/** Invariant 1 (#10832): an invite link opened in the app while signed out credits its referrer
 * when the user signs up: its `ref` reaches the client before sign-in, exactly as the link has it
 * (the client's side: signIn.spec.ts), and the link still opens once signed in. */
test("invariant 1 an invite link's referrer goes to the client before sign-in, the link kept", async () => {
    tauri.invoke.mockResolvedValueOnce({ url: link });
    const client = { captureReferralCode: vi.fn(() => true) };
    await handOverInviteReferral(client);

    expect(tauri.invoke).toHaveBeenCalledWith("plugin:oc|get_pending_deep_link");
    expect(client.captureReferralCode).toHaveBeenCalledExactlyOnceWith(referrer);
    // Android's shell hands the link out once, so it's parked for the router
    expect(coldStartIntents.take()).toEqual({ kind: "deep_link", url: link });

    // iOS: the link the deep link plugin holds
    shared.isIosTauriApp.mockReturnValue(true);
    deepLink.getCurrent.mockResolvedValueOnce([link]);
    const ios = { captureReferralCode: vi.fn(() => true) };
    await handOverInviteReferral(ios);
    expect(ios.captureReferralCode).toHaveBeenCalledExactlyOnceWith(referrer);
});
