import type { DailyCall, DailyParticipant, DailyTrackState } from "@daily-co/daily-js";
import type { VideoCallType } from "@client";
import { flushSync } from "svelte";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { CallMedia } from "./callMedia.svelte";
import {
    callPeople,
    callSend,
    canDemote,
    remoteAudioTracks,
    type CallParticipants,
} from "./callPeople";
import { RemoteAudio } from "./remoteAudio";
import { largePerson } from "./speakerView";

const track = (id: string) => ({ id, kind: "audio" }) as unknown as MediaStreamTrack;
const on = (t: MediaStreamTrack): DailyTrackState =>
    ({ state: "playable", subscribed: true, track: t, persistentTrack: t }) as DailyTrackState;
const off: DailyTrackState = { state: "off", subscribed: true } as DailyTrackState;

function participant(
    session: string,
    {
        local = false,
        audio = off,
        video = off,
        screenVideo = off,
        screenAudio = off,
    }: Partial<Record<"audio" | "video" | "screenVideo" | "screenAudio", DailyTrackState>> & {
        local?: boolean;
    } = {},
): DailyParticipant {
    return {
        session_id: session,
        user_id: `user-${session}`,
        user_name: session,
        local,
        tracks: { audio, video, screenVideo, screenAudio },
    } as unknown as DailyParticipant;
}

const fakeStream = (t: MediaStreamTrack) => ({ id: `stream-${t.id}` }) as unknown as MediaStream;
const face = (userId: string, userName: string) => ({
    name: userName,
    initial: userName.slice(0, 1),
    grad: userId,
    avatarUrl: `avatar/${userId}`,
});

// A Daily call object that only does what CallMedia uses of it. Like Daily's, `participants()`
// returns the same object every time, changed in place.
function fakeCall() {
    type Handler = (ev?: { activeSpeaker: { peerId: string } }) => void;
    const handlers = new Map<string, Set<Handler>>();
    const participants: CallParticipants = {};
    const call = {
        on: (event: string, handler: Handler) => {
            if (!handlers.has(event)) handlers.set(event, new Set());
            handlers.get(event)!.add(handler);
            return call;
        },
        off: (event: string, handler: Handler) => {
            handlers.get(event)?.delete(handler);
            return call;
        },
        participants: () => participants,
    };
    return {
        call: call as unknown as DailyCall,
        set(next: CallParticipants, event = "participant-updated") {
            for (const key of Object.keys(participants)) delete participants[key];
            Object.assign(participants, next);
            handlers.get(event)?.forEach((h) => h());
        },
        speaks(peerId: string) {
            handlers.get("active-speaker-change")?.forEach((h) => h({ activeSpeaker: { peerId } }));
        },
    };
}

const playing = (root: HTMLElement) =>
    [...root.querySelectorAll("audio")].map((a) => a.dataset.callAudio).sort();

describe("a call made with Daily's call object", () => {
    // jsdom can't play media
    beforeEach(() => {
        vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    // #10124 / #10125 invariant 6: Daily's call object draws nothing, so the app plays every
    // remote participant's audio itself; a missed track is someone the user can't hear
    test("invariant 6: every remote participant's audio is played while the call is up", () => {
        const root = document.createElement("div");
        const media = new CallMedia(new RemoteAudio(root, fakeStream));
        const { call, set } = fakeCall();
        media.attach(call);

        set(
            {
                local: participant("me", { local: true, audio: on(track("mine")) }),
                a: participant("a", { audio: on(track("a")) }),
                b: participant("b", { audio: on(track("b")), screenAudio: on(track("b-screen")) }),
                c: participant("c"),
            },
            "participant-joined",
        );
        // both others' voices and the sound of b's shared screen; never the user's own, nor
        // the muted c
        expect(playing(root)).toEqual(["a:audio", "b:audio", "b:screenAudio"]);

        set(
            {
                local: participant("me", { local: true }),
                b: participant("b", { audio: on(track("b")) }),
            },
            "participant-left",
        );
        expect(playing(root)).toEqual(["b:audio"]);

        // someone joins with their audio still loading, and is heard once it plays
        set(
            {
                local: participant("me", { local: true }),
                b: participant("b", { audio: on(track("b")) }),
                d: participant("d", {
                    audio: { state: "loading", subscribed: true } as DailyTrackState,
                }),
            },
            "participant-joined",
        );
        expect(playing(root)).toEqual(["b:audio"]);
        set(
            {
                local: participant("me", { local: true }),
                b: participant("b", { audio: on(track("b")) }),
                d: participant("d", { audio: on(track("d")) }),
            },
            "track-started",
        );
        expect(playing(root)).toEqual(["b:audio", "d:audio"]);

        // the call is over: nothing keeps playing
        media.detach();
        expect(playing(root)).toEqual([]);
    });

    // Daily changes its participants object in place, so the call view must still see who joins
    test("the call view follows the participants as Daily changes them", () => {
        const media = new CallMedia(new RemoteAudio(document.createElement("div"), fakeStream));
        const { call, set } = fakeCall();
        const seen: number[] = [];
        const cleanup = $effect.root(() => {
            $effect(() => {
                seen.push(Object.keys(media.participants).length);
            });
        });
        media.attach(call);
        flushSync();
        set({ a: participant("a") }, "participant-joined");
        flushSync();
        set({ a: participant("a"), b: participant("b") }, "participant-joined");
        flushSync();
        expect(seen.at(-1)).toEqual(2);
        cleanup();
        media.detach();
    });

    test("audio the browser refused to start plays on the user's next tap or key", async () => {
        const play = vi
            .spyOn(HTMLMediaElement.prototype, "play")
            .mockRejectedValueOnce(new DOMException("blocked", "NotAllowedError"))
            .mockResolvedValue(undefined);
        const root = document.body.appendChild(document.createElement("div"));
        const audio = new RemoteAudio(root, fakeStream);
        audio.sync(remoteAudioTracks({ a: participant("a", { audio: on(track("a")) }) }));
        await Promise.resolve();
        await Promise.resolve();
        expect(play).toHaveBeenCalledTimes(1);

        document.dispatchEvent(new Event("pointerdown"));
        expect(play).toHaveBeenCalledTimes(2);
        audio.clear();
        root.remove();
    });

    test("a participant whose audio track changes is played from the new track", () => {
        const root = document.createElement("div");
        const audio = new RemoteAudio(root, fakeStream);
        audio.sync(remoteAudioTracks({ a: participant("a", { audio: on(track("1")) }) }));
        const first = root.querySelector("audio");
        audio.sync(remoteAudioTracks({ a: participant("a", { audio: on(track("2")) }) }));
        const second = root.querySelector("audio");
        expect(second).not.toBe(first);
        expect((second?.srcObject as unknown as { id: string }).id).toEqual("stream-2");
    });

    // Everyone is drawn with their own picture where they have one, the user too
    test("the call view shows the others' video, mute and speaking, and the user's own", () => {
        const { people, self } = callPeople(
            {
                me: participant("me", { local: true, video: on(track("cam")) }),
                a: participant("a", { audio: on(track("a")), video: on(track("a-cam")) }),
                b: participant("b", {
                    video: on(track("b-cam")),
                    screenVideo: on(track("b-screen")),
                }),
            },
            "a",
            face,
            fakeStream,
        );
        expect(people).toEqual([
            expect.objectContaining({
                id: "a",
                avatarUrl: "avatar/user-a",
                muted: false,
                speaking: true,
                stream: fakeStream(track("a-cam")),
            }),
            // a shared screen is shown over the camera
            expect.objectContaining({
                id: "b",
                muted: true,
                speaking: false,
                stream: fakeStream(track("b-screen")),
            }),
        ]);
        expect(self).toEqual(
            expect.objectContaining({
                avatarUrl: "avatar/user-me",
                camera: true,
                muted: true,
                sharing: false,
                stream: fakeStream(track("cam")),
            }),
        );
    });

    // The user's chosen speaker plays every remote voice: the ones playing when they choose it,
    // and those that start afterwards (the call object plays them in our audio elements, so
    // Daily's own output setting would reach none of them)
    test("a chosen speaker plays every remote voice, now and later", async () => {
        const sinks: string[] = [];
        const setSinkId = vi.fn(async function (this: HTMLAudioElement, id: string) {
            sinks.push(`${this.dataset.callAudio}=${id}`);
        });
        Object.defineProperty(HTMLMediaElement.prototype, "setSinkId", {
            value: setSinkId,
            configurable: true,
        });
        try {
            const root = document.createElement("div");
            const audio = new RemoteAudio(root, fakeStream);
            const a = track("a");
            audio.sync(remoteAudioTracks({ a: participant("a", { audio: on(a) }) }));
            await audio.setSink("headset");
            audio.sync(
                remoteAudioTracks({
                    a: participant("a", { audio: on(a) }),
                    b: participant("b", { audio: on(track("b")) }),
                }),
            );
            expect(sinks.sort()).toEqual(["a:audio=headset", "b:audio=headset"]);
            expect(audio.sinkId).toEqual("headset");
        } finally {
            delete (HTMLMediaElement.prototype as { setSinkId?: unknown }).setSinkId;
        }
    });

    test("a chosen microphone or camera is the one Daily sends", async () => {
        const media = new CallMedia(new RemoteAudio(document.createElement("div"), fakeStream));
        const { call } = fakeCall();
        const setInputDevicesAsync = vi.fn(async () => ({}));
        Object.assign(call, {
            setInputDevicesAsync,
            enumerateDevices: async () => ({ devices: [] }),
            getInputDevices: async () => ({ mic: {}, camera: {}, speaker: {} }),
        });
        media.attach(call);
        await media.selectDevice("mic", "usb-mic");
        await media.selectDevice("camera", "usb-cam");
        expect(setInputDevicesAsync).toHaveBeenCalledWith({ audioDeviceId: "usb-mic" });
        expect(setInputDevicesAsync).toHaveBeenCalledWith({ videoDeviceId: "usb-cam" });
        media.detach();
    });

    // A device picked in one call is used at the next call's start, unless it has gone since:
    // asking Daily for a missing one would leave the call without a microphone or camera
    test("a picked device is used again at the next call's start, if it's still there", async () => {
        const stored = new Map<string, string>();
        const storage = {
            getItem: (key: string) => stored.get(key) ?? null,
            setItem: (key: string, value: string) => void stored.set(key, value),
        };
        const devices = [
            { kind: "audioinput", deviceId: "usb-mic", label: "USB" },
            { kind: "audioinput", deviceId: "built-in", label: "Built-in" },
            { kind: "videoinput", deviceId: "cam", label: "Camera" },
        ];
        const start = () => {
            const media = new CallMedia(
                new RemoteAudio(document.createElement("div"), fakeStream),
                storage,
            );
            const { call, set } = fakeCall();
            const setInputDevicesAsync = vi.fn(async () => ({}));
            Object.assign(call, {
                setInputDevicesAsync,
                enumerateDevices: async () => ({ devices }),
                getInputDevices: async () => ({
                    mic: { deviceId: "built-in" },
                    camera: { deviceId: "cam" },
                    speaker: {},
                }),
            });
            media.attach(call);
            return { media, set, setInputDevicesAsync };
        };

        const first = start();
        await first.media.selectDevice("mic", "usb-mic");
        await first.media.selectDevice("camera", "unplugged-cam");
        first.media.detach();

        const next = start();
        next.set({}, "joined-meeting");
        await vi.waitFor(() =>
            expect(next.setInputDevicesAsync).toHaveBeenCalledWith({
                audioDeviceId: "usb-mic",
                videoDeviceId: undefined,
            }),
        );
        next.media.detach();
    });
});

describe("a broadcast's controls", () => {
    const local = (hasPresence: boolean) =>
        ({ local: true, permissions: { hasPresence } }) as unknown as DailyParticipant;
    const broadcast = { callType: "broadcast", status: "joined" } as const;

    // A viewer without presence can't send their microphone or camera: Daily refuses it. They're
    // offered a request to speak instead, and the usual controls once the host lets them. Presence
    // is the call's own local participant's, read the moment the call is joined.
    test("a viewer without presence asks to speak, and sends once allowed", () => {
        expect(callSend(broadcast, local(false), false)).toBe("ask");
        expect(callSend(broadcast, local(false), true)).toBe("asked");
        expect(callSend(broadcast, local(true), false)).toBe("send");
        // other calls always send, whatever Daily has reported so far
        expect(callSend({ callType: "default", status: "joined" }, local(false), false)).toBe(
            "send",
        );
        // while joining, before Daily says, the usual controls show
        expect(callSend({ ...broadcast, status: "joining" }, local(false), false)).toBe("send");
        expect(callSend(broadcast, undefined, false)).toBe("send");
    });

    // #10828 invariant 1: only the broadcast's host is offered Demote
    test("invariant 1: only the broadcast's host is offered Demote", () => {
        const who = (session: string, owner: boolean, hasPresence: boolean, local = false) =>
            Object.assign(participant(session, { local }), { owner, permissions: { hasPresence } });
        const host = who("me", true, true, true);
        const speaker = who("a", false, true);
        const demotable = (local: DailyParticipant, callType?: "broadcast" | "default") =>
            callPeople({ local, a: speaker }, undefined, face, fakeStream, callType).people[0]
                .demotable;

        expect(demotable(host, "broadcast")).toBe(true);
        // a speaker who isn't the host, or a call that isn't a broadcast
        expect(demotable(who("me", false, true, true), "broadcast")).toBe(false);
        expect(demotable(host, "default")).toBe(false);
        expect(demotable(host)).toBe(false);
        // never on someone who is already a viewer, nor on the host
        expect(canDemote("broadcast", host, who("b", false, false))).toBe(false);
        expect(canDemote("broadcast", host, who("b", true, true))).toBe(false);
    });
});

// #11386: who a video call shows large, for a user with speaker view switched on
describe("speaker view", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    const me = participant("me", { local: true });
    const a = participant("a");
    const b = participant("b");
    const c = participant("c");

    function inCall(participants: CallParticipants) {
        const media = new CallMedia(new RemoteAudio(document.createElement("div"), fakeStream));
        const { call, set, speaks } = fakeCall();
        media.attach(call);
        set(participants, "participant-joined");
        const large = (speakerView = true, callType: VideoCallType = "default") =>
            largePerson(media.participants, callType, speakerView, media.floor);
        return { set, speaks, large };
    }

    test("invariant 1: whoever is talking is large with the setting on, and nobody is with it off", () => {
        const { set, speaks, large } = inCall({ local: me, a, b, c });
        // nobody has spoken yet: someone is large from the start, never the user
        expect(large()).toBe("a");
        speaks("b");
        expect(large()).toBe("b");
        expect(large(false)).toBeUndefined();
        expect(large(true, "broadcast")).toBe("b");
        // a voice call has no video to show large
        expect(large(true, "audio")).toBeUndefined();

        // they go on being large while the user answers them
        speaks("me");
        vi.advanceTimersByTime(5000);
        expect(large()).toBe("b");

        // and once they've gone, whoever is talking by then is large at once
        speaks("c");
        expect(large()).toBe("b");
        set({ local: me, a, c }, "participant-left");
        expect(large()).toBe("c");

        // one other person, or none, is the call as it always was
        set({ local: me, c }, "participant-left");
        expect(large()).toBeUndefined();
        set({ local: me }, "participant-left");
        expect(large()).toBeUndefined();
    });

    test("invariant 3: people talking over each other don't move the large tile until one of them has held the floor for a second", () => {
        const { set, speaks, large } = inCall({ local: me, a, b, c });
        speaks("a");
        for (const id of ["b", "a", "c", "b", "a", "b"]) {
            speaks(id);
            vi.advanceTimersByTime(400);
            // Daily reports people's tracks all the while
            set({ local: me, a, b, c });
            expect(large()).toBe("a");
        }
        vi.advanceTimersByTime(600);
        expect(large()).toBe("b");

        // nor does someone who speaks up and leaves within the second
        speaks("c");
        vi.advanceTimersByTime(300);
        set({ local: me, a, b }, "participant-left");
        vi.advanceTimersByTime(1000);
        expect(large()).toBe("b");
    });

    test("invariant 4: someone sharing their screen is large until they stop, whoever talks", () => {
        const { set, speaks, large } = inCall({ local: me, a, b, c });
        speaks("a");
        const sharing = participant("c", { screenVideo: on(track("c-screen")) });
        set({ local: me, a, b, c: sharing }, "track-started");
        expect(large()).toBe("c");
        speaks("b");
        vi.advanceTimersByTime(1000);
        expect(large()).toBe("c");
        // a second screen doesn't take over from the first, though its sharer is talking
        const alsoSharing = participant("d", { screenVideo: on(track("d-screen")) });
        set({ local: me, a, b, c: sharing, d: alsoSharing }, "track-started");
        speaks("d");
        vi.advanceTimersByTime(1000);
        expect(large()).toBe("c");
        speaks("b");
        vi.advanceTimersByTime(1000);
        set({ local: me, a, b, c }, "track-stopped");
        expect(large()).toBe("b");
    });
});
