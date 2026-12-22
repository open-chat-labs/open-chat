import type { OpenChat } from "@client";
import { isIosTauriApp } from "@shared";
import { invoke } from "@tauri-apps/api/core";
import { coldStartIntents } from "./coldStart.svelte";

// An invite link that opened the app while no one is signed in waits for sign-in with the other
// intents (the deep link listeners start then: nativeApp), but Pick a username's inviter card needs
// its referrer before that. So the link's `ref` goes to the client at once, and the link itself
// stays parked for the router to open once someone is signed in.

/** A link's `ref`, exactly as it has it; none when it has none or doesn't parse. */
export function referralCodeOf(url: string): string | undefined {
    try {
        return new URL(url).searchParams.get("ref") ?? undefined;
    } catch {
        return undefined;
    }
}

/**
 * Native apps only, at start, signed in or not: hands the `ref` of the link the app was started
 * with to the client. Android's shell hands its link out once (get_pending_deep_link), so it's
 * parked here for after sign-in; iOS's deep link plugin keeps it, and the deep link listeners park
 * it then (expectDeepLinks).
 */
export async function handOverInviteReferral(
    client: Pick<OpenChat, "captureReferralCode">,
): Promise<void> {
    const url = await startLink();
    if (url === undefined) return;
    const code = referralCodeOf(url);
    if (code !== undefined) client.captureReferralCode(code);
}

async function startLink(): Promise<string | undefined> {
    try {
        if (isIosTauriApp()) {
            const { getCurrent } = await import("@tauri-apps/plugin-deep-link");
            return (await getCurrent())?.[0];
        }
        const pending = await invoke<{ url?: string }>("plugin:oc|get_pending_deep_link");
        if (pending?.url) coldStartIntents.parkDeepLink(pending.url);
        return pending?.url;
    } catch (err) {
        console.warn("Couldn't read the link the app was started with", err);
        return undefined;
    }
}
