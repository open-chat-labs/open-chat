// The state and logic for starting, joining and leaving a call, so that the components in both
// trees can be as purely presentational as possible. It returns outcomes; each tree shows them.

import type { DailyCall, DailyThemeConfig } from "@daily-co/daily-js";
import {
    currentUserIdStore,
    joinedCallType,
    startVideoOff,
    type ChatIdentifier,
    type OpenChat,
    type ResourceKey,
    type VideoCallOutcome,
    type VideoCallRoom,
    type VideoCallType,
} from "@client";
import { notifyCallJoined, setCallRingback } from "@utils/native/call_bridge";
import { createNativeCall } from "@utils/native/nativeCall";
import { isIosTauriApp } from "@shared";
import {
    activeVideoCall,
    camera,
    hasPresence,
    microphone,
    sharing,
    speaker,
    type InterCallMessage,
} from "@stores/video";
import {
    armRingOut,
    peerLeftEndsCall,
    ringOutApplies,
    type RingOutHandle,
} from "@utils/callRingOut";
import type { Theme } from "@src/theme/types";
import { i18nKey } from "@src/i18n/i18n";
import { CallMedia } from "./callMedia.svelte";
import { dailyBundlePath } from "./dailyCallMachine";

// `answer`: the user answered on the native ring, so a call in progress is replaced without asking
export type CallRequest = {
    chatId: ChatIdentifier;
    callType: VideoCallType;
    join: boolean;
    answer?: boolean;
};

// How long an answer from the native ring waits for the shell's hang-up of the call in progress
export const ANSWER_HANGUP_WAIT_MS = 3_000;

export type StartCallOutcome = VideoCallOutcome | { kind: "confirm_switch" };

/**
 * What the user is told about a call they asked for: nothing once it's joined or while a switch
 * waits for their say, that there's no call to join any more, or why it failed.
 */
export function startCallToast(
    outcome: StartCallOutcome | undefined,
): { kind: "success" | "failure"; message: ResourceKey } | undefined {
    switch (outcome?.kind) {
        case undefined:
        case "joined":
        case "confirm_switch":
            return undefined;
        case "no_meeting":
            return { kind: "success", message: i18nKey("videoCall.noMeetingToJoin") };
        case "failed":
            return { kind: "failure", message: outcome.message };
    }
}

// What a call does to the right column, which each tree keeps its own way: a thread open there
// closes when a call starts, and leaving the call goes back from what it opened (the legacy trees'
// panel history; the new UI's thread is in its URL, and the call opens nothing there)
export type CallRightPanel = {
    closeThread(): void;
    afterLeave(): void;
};

export type CallSessionOptions = {
    mode?: CallMode;
    media?: CallMedia;
    rightPanel?: CallRightPanel;
};

// How a call's media is shown: in Daily's prebuilt frame, which the legacy trees use, or by the
// app from Daily's call object (`media`), which the new UI does: it never uses the frame (#10124)
export type CallMode = "frame" | "call_object";

// How the call's frame starts, read when the user enters the call
export type CallFrameOptions = {
    // the name the call is shown under, e.g. on the phone's ongoing call notification
    title: string;
    username: string;
    speakerView: boolean;
    cameraOn: boolean;
    micOn: boolean;
    theme: DailyThemeConfig;
};

export function dailyTheme(theme: Theme): DailyThemeConfig {
    return {
        colors: {
            accent: `${theme.daily.accent}`,
            accentText: `${theme.daily.accentText}`,
            background: `${theme.daily.background}`,
            backgroundAccent: `${theme.daily.backgroundAccent}`,
            baseText: `${theme.daily.baseText}`,
            border: `${theme.daily.border}`,
            mainAreaBg: `${theme.daily.mainAreaBg}`,
            mainAreaBgAccent: `${theme.daily.mainAreaBgAccent}`,
            mainAreaText: `${theme.daily.mainAreaText}`,
            supportiveText: `${theme.daily.supportiveText}`,
        },
    };
}

export class CallSession {
    #client: OpenChat;
    #frameOptions: (chatId: ChatIdentifier) => CallFrameOptions;
    #onNoAnswer: () => void;
    #mode: CallMode;
    #rightPanel: CallRightPanel;
    #call: DailyCall | undefined;
    // Ends a direct call this client started if nobody joins within the ring window
    #ringOut: RingOutHandle | undefined;

    // A call the user asked for while already in another, waiting for them to confirm the switch
    confirmSwitchTo = $state<CallRequest>();
    hostEnded = $state(false);
    denied = $state(false);
    askedToSpeak = $state(false);
    // The call's participants and remote audio, in call-object mode
    readonly media: CallMedia;

    /**
     * `onNoAnswer` is called when a direct call this user started ends because nobody answered.
     */
    constructor(
        client: OpenChat,
        frameOptions: (chatId: ChatIdentifier) => CallFrameOptions,
        onNoAnswer: () => void,
        { mode = "frame", media = new CallMedia(), rightPanel }: CallSessionOptions = {},
    ) {
        this.#client = client;
        this.#frameOptions = frameOptions;
        this.#onNoAnswer = onNoAnswer;
        this.#mode = mode;
        this.media = media;
        this.#rightPanel = rightPanel ?? {
            closeThread: () =>
                client.filterRightPanelHistory((panel) => panel.kind !== "message_thread_panel"),
            afterLeave: () => client.popRightPanelHistory(),
        };
    }

    // Starts a call in the chat, or joins the one there, in the given element
    async startOrJoin(container: HTMLElement, request: CallRequest): Promise<StartCallOutcome> {
        const { chatId, join } = request;
        if (!(await this.#canMakeCalls())) {
            return {
                kind: "failed",
                message: { kind: "resource_key", key: "videoCall.unsupported", lowercase: false },
            };
        }
        // iOS can watch a broadcast but not host one yet (#10445): Call back on a missed one, say
        if (!join && request.callType === "broadcast" && isIosTauriApp()) {
            return {
                kind: "failed",
                message: {
                    kind: "resource_key",
                    key: "videoCall.noIosBroadcast",
                    lowercase: false,
                },
            };
        }
        const inProgress = this.#client.lookupChatSummary(chatId)?.videoCallInProgress;
        if (join && inProgress !== undefined) {
            // Joining from inside the app: the shell's native ring for this call, if any, ends as
            // answered here
            notifyCallJoined(inProgress.messageId);
        }
        const callType = join
            ? joinedCallType(request.callType, inProgress?.callType)
            : request.callType;

        if (activeVideoCall.current() !== undefined) {
            if (!request.answer) {
                this.confirmSwitchTo = { chatId, callType, join };
                return { kind: "confirm_switch" };
            }
            // The shell hung up the call in progress before it answered (Android End & answer,
            // iOS End & Accept), so this waits for that call to go rather than leave it a second
            // time. Ending it here is the fallback.
            if (!(await noActiveCall(ANSWER_HANGUP_WAIT_MS))) await this.#endForSwitch();
        }

        // close any threads we have open in the right panel
        this.#rightPanel.closeThread();

        activeVideoCall.joining(chatId, callType);

        const outcome = await this.#client.startOrJoinVideoCall(chatId, callType, join, (room) =>
            this.#enterRoom(container, chatId, room),
        );
        if (outcome.kind !== "joined") {
            activeVideoCall.endCall();
        }
        return outcome;
    }

    // A call object runs in this page, so the page has to be one Daily can make calls in: a secure
    // one with the camera and microphone APIs, in a browser Daily knows. Asked before the call is
    // started, so a call that couldn't run never shows in the chat or rings anyone. The frame and
    // iOS's native screen make their calls elsewhere.
    async #canMakeCalls(): Promise<boolean> {
        if (this.#mode !== "call_object" || isIosTauriApp()) return true;
        const { default: daily } = await import("@daily-co/daily-js");
        return daily.supportedBrowser().supported;
    }

    // Leaves the current call for the one the user asked for
    async switchCall(container: HTMLElement): Promise<StartCallOutcome | undefined> {
        const request = this.confirmSwitchTo;
        this.confirmSwitchTo = undefined;
        if (request === undefined) return;
        await this.#endForSwitch();
        return this.startOrJoin(container, request);
    }

    async #endForSwitch() {
        activeVideoCall.endCall();
        await new Promise((resolve) => window.setTimeout(resolve, 100));
    }

    cancelSwitch() {
        this.confirmSwitchTo = undefined;
    }

    askToSpeak() {
        activeVideoCall.askToSpeak(currentUserIdStore.value);
        this.askedToSpeak = true;
    }

    hangup() {
        this.#leave(false);
    }

    // `lastOneHere` when the caller already knows nobody else is in the call (the other
    // party of a direct call left), so the end does not depend on presence having been
    // reported yet
    #leave(lastOneHere: boolean) {
        const active = activeVideoCall.current();
        if (active?.call) {
            if (lastOneHere || activeVideoCall.present() === 1) {
                // I must be the last person left in the call
                this.#client.endVideoCall(active.chatId, active.messageId);
            }

            // this will trigger the left-meeting event which will in turn end the call
            active.call.leave();
            this.#rightPanel.afterLeave();
        }
    }

    // #10398 invariant 19: iOS never creates the Daily frame
    async #createCall(
        container: HTMLElement,
        room: VideoCallRoom,
        options: CallFrameOptions,
    ): Promise<DailyCall> {
        const { callType } = room;
        const url = `https://openchat.daily.co/${room.roomName}`;
        const videoOff = startVideoOff(callType, options.cameraOn);

        if (isIosTauriApp()) {
            return createNativeCall(
                {
                    url,
                    token: room.token,
                    userName: options.username,
                    title: options.title,
                    video: callType !== "audio",
                    cameraOn: !videoOff,
                    micOn: options.micOn,
                    broadcast: callType === "broadcast",
                },
                {
                    onHangup: () => this.hangup(),
                    onMinimise: () => activeVideoCall.setView("minimised"),
                    onRoute: (on) => speaker.set(on),
                },
            );
        }

        // daily-js is only loaded when a call actually starts so it stays out of the initial bundle
        const { default: daily } = await import("@daily-co/daily-js");

        if (this.#mode === "call_object") {
            return daily.createCallObject({
                url,
                token: room.token,
                userName: options.username,
                startVideoOff: videoOff,
                startAudioOff: !options.micOn,
                // Daily's code runs in our page in this mode: the pinned copies from our own origin,
                // loaded as a script, never fetched from Daily and evaluated (#10124)
                dailyConfig: {
                    avoidEval: true,
                    bundlePathOverride: dailyBundlePath(),
                },
            });
        }

        return daily.createFrame(container, {
            token: room.token,
            activeSpeakerMode: callType === "broadcast" ? true : options.speakerView,
            showLeaveButton: false,
            showFullscreenButton: false,
            startVideoOff: videoOff,
            startAudioOff: !options.micOn,
            iframeStyle: {
                width: "100%",
                height: "100%",
            },
            url,
            userName: options.username,
            theme: options.theme,
        });
    }

    async #enterRoom(container: HTMLElement, chatId: ChatIdentifier, room: VideoCallRoom) {
        const { callType, messageId } = room;
        const options = this.#frameOptions(chatId);
        // a request to speak belongs to its call
        this.askedToSpeak = false;

        if (this.#call !== undefined) {
            this.media.detach();
            await this.#call.destroy();
            this.#call = undefined;
        }

        const call = await this.#createCall(container, room, options);
        this.#call = call;
        // the page plays and draws a call object's media; on iOS the native screen does
        if (this.#mode === "call_object" && !isIosTauriApp()) {
            this.media.attach(call);
        }

        call.on("app-message", (ev: InterCallMessage | undefined) => {
            if (chatId.kind === "direct_chat") return;

            if (ev && ev.action === "app-message") {
                if (ev.data.kind === "ask_to_speak") {
                    activeVideoCall.captureAccessRequest(ev.data);
                }
                if (ev.data.kind === "demote_participant") {
                    const me = call.participants().local.session_id;
                    if (
                        ev.data.participantId === me &&
                        currentUserIdStore.value === ev.data.userId
                    ) {
                        this.askedToSpeak = false;
                        this.#client.setVideoCallPresence(chatId, messageId, "hidden");
                    }
                }
                if (ev.data.kind === "ask_to_speak_response") {
                    const me = call.participants().local.session_id;
                    if (
                        ev.data.participantId === me &&
                        currentUserIdStore.value === ev.data.userId
                    ) {
                        this.askedToSpeak = false;
                        this.denied = !ev.data.approved;
                        if (ev.data.approved) {
                            this.#client.setVideoCallPresence(chatId, messageId, "default");
                        }
                    }
                }
            }
        });

        // this only fires when *I* leave the meeting
        call.on("left-meeting", () => {
            this.#ringOut?.cancel();
            this.askedToSpeak = false;
            // at this point I have already left the meeting and so participantCount will always report 0
            // so we can't use it.
            this.media.detach();
            activeVideoCall.endCall();
        });

        // A fatal error, such as "Meeting has ended" when the bridge deletes the room
        // because the other side declined. The call object is finished; end the call here
        // rather than leave Daily reporting an unhandled error.
        call.on("error", (ev) => {
            console.warn("Video call ended with an error", ev?.errorMsg);
            this.#ringOut?.cancel();
            this.askedToSpeak = false;
            this.media.detach();
            activeVideoCall.endCall();
        });

        // this fires when a remote participant leaves the meeting
        call.on("participant-left", (ev) => {
            // if the owner leaves, end the call
            if (ev?.participant.owner && !ev.participant.local && callType === "broadcast") {
                this.hangup();
                this.hostEnded = true;
            } else if (ev && peerLeftEndsCall(chatId, ev.participant.local)) {
                this.#leave(true);
            }
        });

        call.on("participant-joined", (ev) => {
            if (!ev?.participant.local) this.#ringOut?.cancel();
        });

        call.on("joined-meeting", (ev) => {
            const me = ev?.participants?.local;
            if (!me) return;
            if (me.owner) {
                activeVideoCall.isOwner(true);
            }
        });

        call.on("participant-updated", (ev) => {
            if (ev?.participant.local) {
                microphone.set(ev?.participant.tracks.audio.state !== "off");
                camera.set(ev?.participant.tracks.video.state !== "off");
                sharing.set(ev?.participant.tracks.screenVideo.state !== "off");
                hasPresence.set(ev?.participant.permissions.hasPresence);
            } else {
                if (ev?.participant.user_name === options.username) {
                    // this means that I have joined the call from somewhere else e.g. another device
                    this.hangup();
                }
            }
        });

        await call.join();

        activeVideoCall.setCall(chatId, messageId, call, options.title, (kind) =>
            this.#client.getVideoCallTeardownToken(chatId, kind),
        );

        if (ringOutApplies(chatId, room.joining)) {
            this.#ringOut?.cancel();
            this.#ringOut = armRingOut(
                () => (call.participantCounts().present ?? 1) > 1,
                () => {
                    this.#onNoAnswer();
                    this.hangup();
                },
                setCallRingback,
            );
        }
    }
}

// True once no call is active, false if one still is after `ms`
function noActiveCall(ms: number): Promise<boolean> {
    return new Promise((resolve) => {
        if (activeVideoCall.current() === undefined) return resolve(true);
        const timer = window.setTimeout(() => {
            unsubscribe();
            resolve(false);
        }, ms);
        // The first call, made at once, sees the active call, so `unsubscribe` is set by any later one
        const unsubscribe = activeVideoCall.subscribe((current) => {
            if (current !== undefined) return;
            window.clearTimeout(timer);
            unsubscribe();
            resolve(true);
        });
    });
}
