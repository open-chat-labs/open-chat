import { configKeys, isIosTauriApp } from "@shared";
import { LocalStorageBoolStore, type OpenChat } from "@client";
import { deleteFcmToken, getApnsDevice, getFcmToken } from "tauri-plugin-oc-api";
import { addPluginListener, type PluginListener } from "@tauri-apps/api/core";
import { expectNewFcmToken } from "./notification_channels";

// Must match the event name Swift fires in Push.didRegister
const NEW_APNS_TOKEN_EVENT = "apns-token-refresh";

// This phone's push registration: an FCM token on Android, an APNs device on iOS.
//
// Registration runs unconditionally on every login. It is last-login-wins on the backend, so it
// also reclaims a token still bound to a previous account on this device.
export function registerPushDevice(client: OpenChat) {
    if (isIosTauriApp()) {
        getApnsDevice()
            .then((device) => {
                if (!device.alertToken && !device.voipToken) {
                    console.error("No APNs token received");
                    return;
                }
                return client.addApnsDevice(device);
            })
            .catch(console.error);
        return;
    }

    getFcmToken().then((token) => {
        if (!token) {
            // Firebase gave none. Tried again at the next start, or when push is switched on.
            console.error("No FCM token received");
            return;
        }

        addFcmToken(client, token);
    });
}

// This device's push switch (You → Notifications in the v3 apps). Off unregisters this device, and it
// stays unregistered through sign-out and sign-in until it's switched back on: it's kept on the
// device, which sign-out leaves.
export const pushOff = new LocalStorageBoolStore(configKeys.pushOff, false);

export function pushOn(): boolean {
    return !pushOff.value;
}

// Unregistering takes a few seconds and ends by deleting the token on Android, so push switched back
// on before it's done waits for it, rather than register the token about to be deleted
let unregistering: Promise<void> = Promise.resolve();

/** Switches this device's push on (registering it) or off (unregistering it). */
export async function switchPush(client: OpenChat, on: boolean): Promise<void> {
    pushOff.set(!on);
    if (on) {
        await unregistering;
        if (pushOn()) registerPushDevice(client);
    } else {
        unregistering = unregisterPushDevice(client);
        await unregistering;
    }
}

// Registers the new token when the OS replaces this device's token, unless push is switched off
// (`registers`, the tree's push switch, or always on in a tree without one): on Android,
// unregistering deletes the token, and FCM may mint a new one
export function expectPushDeviceRefresh(
    client: OpenChat,
    registers: () => boolean,
): Promise<PluginListener> {
    if (isIosTauriApp()) {
        // A device is registered whole, so a new token goes with the other one the shell holds
        return addPluginListener("oc", NEW_APNS_TOKEN_EVENT, () => {
            if (!registers()) return;
            getApnsDevice()
                .then((device) => {
                    if (device.alertToken || device.voipToken) {
                        return client.addApnsDevice(device);
                    }
                })
                .catch(console.error);
        });
    }
    return expectNewFcmToken((token) => {
        if (registers()) addFcmToken(client, token);
    });
}

// Best-effort push hygiene on sign-out, while the identity is still valid: unbind this device from
// the account. On Android the device token is deleted too, so pushes to it dead-end at FCM and the
// next login mints and registers a fresh one.
export async function unregisterPushDevice(client: OpenChat): Promise<void> {
    if (isIosTauriApp()) {
        const device = await getApnsDevice().catch(
            () => ({}) as { alertToken?: string; voipToken?: string },
        );
        if (device.alertToken || device.voipToken) {
            await client.removeApnsDevice(device).catch(console.error);
        }
        return;
    }

    const token = await getFcmToken().catch(() => null);
    if (token) {
        await client.removeFcmToken(token).catch(console.error);
    }
    await deleteFcmToken().catch(console.error);
}

function addFcmToken(client: OpenChat, token: string) {
    client
        .addFcmToken(token)
        .then(() => console.info("FCM token updated successfully"))
        .catch(console.error);
}
