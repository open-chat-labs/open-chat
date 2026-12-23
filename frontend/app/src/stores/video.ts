/**
 * We need to make sure that we have one and only one video call in progress at any one time. For this reason we will keep the
 * DailyCall object in a store
 */

// type-only so daily-js is not pulled into the initial bundle (verbatimModuleSyntax keeps `import { type X }`)
import type {
    DailyCall,
    DailyEventObjectAppMessage,
    DailyParticipantUpdateOptions,
    DailyThemeConfig,
} from "@daily-co/daily-js";
import {
    keepCallTeardownTokenFresh,
    nativeCallControl,
    reportCallActive,
    reportCallEnded,
    type CallOutput,
    type NativeCallControl,
} from "../utils/native/call_bridge";
import { isAndroidTauriApp, isIosTauriApp } from "@shared";
import {
    chatIdentifiersEqual,
    type ChatIdentifier,
    type PubSubEvents,
    type VideoCallType,
} from "@client";
import { get, type Subscriber, writable } from "svelte/store";
import { createLocalStorageStore } from "../utils/store";

export type InterCallMessage =
    | RequestToSpeakMessage
    | RequestToSpeakMessageResponse
    | DemoteParticipantMessage;

export type RequestToSpeak = {
    kind: "ask_to_speak";
    participantId: string;
    userId: string;
};

export type DemoteParticipant = {
    kind: "demote_participant";
    participantId: string;
    userId: string;
};

export type RequestToSpeakResponse = {
    kind: "ask_to_speak_response";
    participantId: string;
    userId: string;
    approved: boolean;
};

export type RequestToSpeakMessage = DailyEventObjectAppMessage<RequestToSpeak>;
export type RequestToSpeakMessageResponse = DailyEventObjectAppMessage<RequestToSpeakResponse>;
export type DemoteParticipantMessage = DailyEventObjectAppMessage<DemoteParticipant>;

const MAX_PREVIOUS_CALLS = 100;
const previousCalls = new Set<bigint>();

export type IncomingVideoCall = {
    chatId: ChatIdentifier;
    userId: string;
    messageId: bigint;
    callType: VideoCallType;
};

export type VideoCallView = "fullscreen" | "minimised" | "default";

export type ActiveVideoCall = {
    status: "joining" | "joined";
    chatId: ChatIdentifier;
    call?: DailyCall;
    view: VideoCallView;
    threadOpen: boolean;
    participantsOpen: boolean;
    accessRequests: RequestToSpeak[];
    messageId?: bigint;
    isOwner: boolean;
    callType: VideoCallType;
};

const activeStore = writable<ActiveVideoCall | undefined>(undefined);
// Stops the shell's end-token refresh for the active direct call (#9559).
let stopEndTokenRefresh: () => void = () => undefined;
const incomingStore = writable<IncomingVideoCall | undefined>(undefined);

export const microphone = writable<boolean>(false);
// The audio route the platform reports for the active call in the Android shell (#9559).
export const speaker = writable<boolean>(false);
export const hasPresence = writable<boolean>(false);
export const camera = writable<boolean>(false);

// The outputs the Android shell can put the call's audio on, and the one in use (N14); undefined
// where the shell doesn't list them (an older shell, or no call).
export const callOutputs = writable<{ route: string; outputs: CallOutput[] } | undefined>(
    undefined,
);

// The Android app is showing the call in picture in picture (N14).
export const callPip = writable<boolean>(false);
export const sharing = writable<boolean>(false);
export const selectedRingtone = createLocalStorageStore("openchat_ringtone", "boring");

function rememberCall(messageId: bigint) {
    previousCalls.add(messageId);
    if (previousCalls.size > MAX_PREVIOUS_CALLS) {
        previousCalls.delete(previousCalls.values().next().value as bigint);
    }
}

const RING_WINDOW_MS = 2 * 60 * 60 * 1000;

// A call started elsewhere rings unless this user is already in it, has been in it, or it
// started more than two hours ago
export function ringForRemoteCall(ev: PubSubEvents["remoteVideoCallStarted"], now = Date.now()) {
    if (
        chatIdentifiersEqual(get(activeStore)?.chatId, ev.chatId) ||
        ev.currentUserIsParticipant ||
        Number(ev.timestamp) < now - RING_WINDOW_MS
    ) {
        return;
    }
    incomingVideoCall.set(ev);
}

// A call that ended elsewhere stops ringing
export function stopRingingForRemoteCall(messageId: bigint) {
    if (get(incomingStore)?.messageId === messageId) {
        incomingStore.set(undefined);
    }
}

/**
 * A ringing call whose chat goes away (deleted, or the user removed from it) stops ringing. It
 * doesn't ring again if the chat comes back: `set` remembers its message. `before` and `after` are
 * the chats either side of a change, and only a chat that was there and now isn't counts (#11363).
 */
export function stopRingingForGoneChats(
    before: { has(id: ChatIdentifier): boolean },
    after: { has(id: ChatIdentifier): boolean },
): void {
    const ringing = get(incomingStore);
    if (ringing === undefined) return;
    if (before.has(ringing.chatId) && !after.has(ringing.chatId)) {
        incomingStore.set(undefined);
    }
}

export const incomingVideoCall = {
    subscribe: (subscriber: Subscriber<IncomingVideoCall | undefined>, invalidate?: () => void) =>
        incomingStore.subscribe(subscriber, invalidate),
    current: (): IncomingVideoCall | undefined => get(incomingStore),
    set: (call: IncomingVideoCall | undefined) => {
        if (call === undefined) {
            incomingStore.set(undefined);
        } else {
            // The native shells ring for every call themselves; the in-app sheet and its
            // ringtone never show there (native calls M2, #9510; #10398 invariant 16).
            if (isAndroidTauriApp() || isIosTauriApp()) return;
            // only register an incoming call if we have not already done so. This prevents us ringing twice via a different mechanism for the same call.
            if (!previousCalls.has(call.messageId)) {
                incomingStore.set(call);
                rememberCall(call.messageId);
            }
        }
    },
};

function updateCall(fn: (call: ActiveVideoCall) => ActiveVideoCall) {
    activeStore.update((current) => {
        return current === undefined ? undefined : fn(current);
    });
}

function findParticipantId(call: DailyCall, userId: string): string | undefined {
    const participants = call.participants();
    const p = Object.values(participants).find((v) => v.user_id === userId);
    if (p !== undefined) {
        return p.session_id;
    }
}

function updateParticipant(
    call: DailyCall,
    participantId: string,
    options: DailyParticipantUpdateOptions,
): Promise<DailyCall> {
    return new Promise((resolve) => {
        call.updateParticipant(participantId, options);
        window.setTimeout(() => resolve(call), 500);
    });
}

export type ActiveVideoCallStore = typeof activeVideoCall;

export const activeVideoCall = {
    subscribe: (subscriber: Subscriber<ActiveVideoCall | undefined>, invalidate?: () => void) =>
        activeStore.subscribe(subscriber, invalidate),
    current: (): ActiveVideoCall | undefined => get(activeStore),
    // How many are in the active call as far as this user can tell. A user without presence,
    // such as a broadcast's audience, counts nobody.
    present: (): number => {
        const call = get(activeStore)?.call;
        return call !== undefined && get(hasPresence) ? call.participantCounts().present : 0;
    },
    // The user's own microphone, camera and screen share in the active call: set to a value (the
    // new UI's controls) or flipped from where Daily has them (the old ones)
    setMicrophone: (on: boolean) => get(activeStore)?.call?.setLocalAudio(on),
    setCamera: (on: boolean) => get(activeStore)?.call?.setLocalVideo(on),
    setSharing: (on: boolean) => {
        const call = get(activeStore)?.call;
        if (call === undefined) return;
        if (on) {
            call.startScreenShare();
        } else {
            call.stopScreenShare();
        }
    },
    toggleMicrophone: () => {
        const call = get(activeStore)?.call;
        call?.setLocalAudio(!call.localAudio());
    },
    toggleCamera: () => {
        const call = get(activeStore)?.call;
        call?.setLocalVideo(!call.localVideo());
    },
    toggleSharing: () => activeVideoCall.setSharing(!get(sharing)),
    // A native surface acted on the call (#9559): the ongoing notification's hang-up, a
    // headset, Telecom. Applied only to the call that is active, by message id.
    applyNativeControl: (control: NativeCallControl) => {
        const current = get(activeStore);
        if (current?.call === undefined || current.messageId !== control.messageId) return;
        switch (control.kind) {
            case "hangup":
                // leaving fires left-meeting, which ends the call
                current.call.leave();
                break;
            case "mute":
                current.call.setLocalAudio(!control.muted);
                break;
            case "route":
                // the in-app speaker control follows the platform; nothing to apply to Daily
                speaker.set(control.speaker);
                break;
            case "outputs":
                callOutputs.set({ route: control.route, outputs: control.outputs });
                break;
            case "pip":
                callPip.set(control.on);
                break;
        }
    },
    setCall: (
        chatId: ChatIdentifier,
        messageId: bigint,
        call: DailyCall,
        title = "",
        teardownToken?: (kind: "end" | "leave") => Promise<string>,
    ) => {
        // The shell keeps the process alive and owns the audio route for an active call
        // (native calls M4, #9559). Video is anything with a camera, so audio-only is the
        // only voice call.
        const current = get(activeStore);
        reportCallActive(chatId, messageId, current?.callType !== "audio", title);
        stopEndTokenRefresh();
        if (teardownToken !== undefined) {
            let sessionId: string | undefined;
            try {
                sessionId = call.participants().local?.session_id;
            } catch {
                sessionId = undefined;
            }
            stopEndTokenRefresh = keepCallTeardownTokenFresh(
                chatId,
                messageId,
                teardownToken,
                sessionId,
            );
        }
        return updateCall((current) => ({
            ...current,
            chatId,
            call,
            messageId,
            status: "joined",
        }));
    },
    setView: (view: VideoCallView) => {
        // iOS: the native call screen is up whenever the call isn't minimised
        if (view !== "minimised" && get(activeStore)?.view === "minimised") {
            void nativeCallControl({ kind: "show", on: true });
        }
        return updateCall((current) => ({ ...current, view }));
    },

    askToSpeak: (userId: string) => {
        const current = get(activeStore);
        if (current?.call) {
            const participants = current.call.participants();
            const me = participants.local;
            Object.entries(participants).map(([key, val]) => {
                if (key !== "local") {
                    if (val.permissions.hasPresence && val.permissions.canAdmin) {
                        current.call?.sendAppMessage(
                            {
                                kind: "ask_to_speak",
                                participantId: me.session_id,
                                userId,
                            },
                            val.session_id,
                        );
                    }
                }
            });
        }
    },
    demote: (userId: string) => {
        const current = get(activeStore);
        if (current?.call) {
            const participantId = findParticipantId(current.call, userId);
            if (participantId) {
                updateParticipant(current.call, participantId, {
                    updatePermissions: {
                        hasPresence: false,
                        canSend: [],
                    },
                }).then((call) => {
                    call.sendAppMessage(
                        {
                            kind: "demote_participant",
                            participantId: participantId,
                            userId: userId,
                        },
                        participantId,
                    );
                });
            }
        }
    },
    rejectAccessRequest: (req: RequestToSpeak) => {
        return updateCall((current) => {
            if (current.call) {
                current.call.sendAppMessage(
                    {
                        kind: "ask_to_speak_response",
                        participantId: req.participantId,
                        userId: req.userId,
                        approved: false,
                    },
                    req.participantId,
                );
            }
            return {
                ...current,
                accessRequests: current.accessRequests.filter(
                    (r) => r.participantId !== req.participantId,
                ),
            };
        });
    },
    approveAccessRequest: (req: RequestToSpeak) => {
        return updateCall((current) => {
            if (current.call) {
                updateParticipant(current.call, req.participantId, {
                    updatePermissions: {
                        hasPresence: true,
                        canSend: new Set(["audio", "video"]),
                    },
                }).then((call) => {
                    call.sendAppMessage(
                        {
                            kind: "ask_to_speak_response",
                            participantId: req.participantId,
                            userId: req.userId,
                            approved: true,
                        },
                        req.participantId,
                    );
                });
            }
            return {
                ...current,
                accessRequests: current.accessRequests.filter(
                    (r) => r.participantId !== req.participantId,
                ),
            };
        });
    },
    captureAccessRequest: (req: RequestToSpeak) => {
        return updateCall((current) => ({
            ...current,
            accessRequests: [...current.accessRequests, req],
        }));
    },
    threadOpen: (threadOpen: boolean) => {
        return updateCall((current) => ({
            ...current,
            threadOpen,
            participantsOpen: false,
        }));
    },
    isOwner: (isOwner: boolean) => {
        return updateCall((current) => ({
            ...current,
            isOwner,
        }));
    },
    participantsOpen: (participantsOpen: boolean) => {
        return updateCall((current) => ({
            ...current,
            participantsOpen,
            threadOpen: false,
        }));
    },
    endCall: () => {
        stopEndTokenRefresh();
        stopEndTokenRefresh = () => undefined;
        return activeStore.update((current) => {
            if (current?.messageId !== undefined) {
                reportCallEnded(current.chatId, current.messageId);
            }
            current?.call?.destroy();
            microphone.set(false);
            camera.set(false);
            sharing.set(false);
            hasPresence.set(false);
            callOutputs.set(undefined);
            callPip.set(false);
            return undefined;
        });
    },
    changeTheme: (theme: DailyThemeConfig) => {
        return activeStore.update((current) => {
            current?.call?.setTheme(theme);
            return current;
        });
    },
    joining: (chatId: ChatIdentifier, callType: VideoCallType) => {
        return activeStore.set({
            status: "joining",
            chatId,
            view: "default",
            threadOpen: false,
            participantsOpen: false,
            accessRequests: [],
            isOwner: false,
            callType,
        });
    },
};

export { Ringtone, ringtoneUrls, type RingtoneKey } from "./ringtone.svelte";
