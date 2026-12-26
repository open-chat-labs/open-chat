import type { DailyCall, DailyEvent } from "@daily-co/daily-js";
import {
    deviceLists,
    devicesToRestore,
    remoteAudioTracks,
    type CallDeviceKind,
    type CallDevices,
    type CallParticipants,
    type RememberedDevices,
} from "./callPeople";
import { RemoteAudio } from "./remoteAudio";
import { floorChange, isRemote, TAKES_FLOOR_MS } from "./speakerView";

// The devices the user last picked from the call's controls, kept on the device for the next call
const DEVICES_KEY = "openchat_call_devices";

export type DeviceStorage = Pick<Storage, "getItem" | "setItem">;

function deviceStorage(): DeviceStorage | undefined {
    try {
        return window.localStorage;
    } catch {
        return undefined;
    }
}

function rememberedDevices(storage: DeviceStorage | undefined): RememberedDevices {
    try {
        const parsed: unknown = JSON.parse(storage?.getItem(DEVICES_KEY) ?? "null");
        if (typeof parsed !== "object" || parsed === null) return {};
        const remembered: RememberedDevices = {};
        for (const kind of ["mic", "speaker", "camera"] as const) {
            const id = (parsed as Record<string, unknown>)[kind];
            if (typeof id === "string") remembered[kind] = id;
        }
        return remembered;
    } catch (err) {
        console.warn("Couldn't read the call's remembered devices", err);
        return {};
    }
}

// The events after which who is in the call, or what they send, may have changed
const CHANGES: DailyEvent[] = [
    "joined-meeting",
    "participant-joined",
    "participant-updated",
    "participant-left",
    "track-started",
    "track-stopped",
];

/**
 * The media of a call made with Daily's call object, for the new UI's call view: its participants
 * as Daily reports them, the active speaker, and its remote audio playing for as long as the call
 * is attached.
 */
export class CallMedia {
    participants = $state.raw<CallParticipants>({});
    activeSpeaker = $state<string>();
    // the other person who has the floor (speakerView): the active speaker, but not one who only
    // talks over them for a moment, and kept while nobody else talks
    floor = $state<string>();
    // the microphones, speakers and cameras to choose from, and the ones in use
    devices = $state.raw<CallDevices>({ mics: [], speakers: [], cameras: [] });

    #call: DailyCall | undefined;
    #audio: RemoteAudio;
    #streams = new WeakMap<MediaStreamTrack, MediaStream>();
    #handlers: [DailyEvent, () => void][] = [];
    #storage: DeviceStorage | undefined;
    #floorTimer: ReturnType<typeof setTimeout> | undefined;

    constructor(
        audio: RemoteAudio = new RemoteAudio(),
        storage: DeviceStorage | undefined = deviceStorage(),
    ) {
        this.#audio = audio;
        this.#storage = storage;
    }

    /**
     * One stream per track, so a video element keeps its stream while the participants update
     * around it rather than being given a new one, and flickering, on every change.
     */
    streamOf = (track: MediaStreamTrack): MediaStream => {
        let stream = this.#streams.get(track);
        if (stream === undefined) {
            stream = new MediaStream([track]);
            this.#streams.set(track, stream);
        }
        return stream;
    };

    attach(call: DailyCall): void {
        this.detach();
        this.#call = call;
        const refresh = () => this.#refresh();
        const speaker = (ev?: { activeSpeaker?: { peerId: string } }) => {
            this.activeSpeaker = ev?.activeSpeaker?.peerId;
            this.#updateFloor();
        };
        for (const event of CHANGES) {
            call.on(event, refresh);
            this.#handlers.push([event, refresh]);
        }
        call.on("active-speaker-change", speaker);
        this.#handlers.push(["active-speaker-change", speaker as () => void]);
        const devices = () => void this.#refreshDevices();
        for (const event of ["available-devices-updated", "selected-devices-updated"] as const) {
            call.on(event, devices);
            this.#handlers.push([event, devices]);
        }
        const restore = () => void this.#restoreDevices();
        call.on("joined-meeting", restore);
        this.#handlers.push(["joined-meeting", restore]);
        this.#refresh();
    }

    /** The call is over: stop its audio and forget it. */
    detach(): void {
        const call = this.#call;
        if (call !== undefined) {
            for (const [event, handler] of this.#handlers) {
                call.off(event, handler);
            }
        }
        this.#handlers = [];
        this.#call = undefined;
        this.#audio.clear();
        this.participants = {};
        this.activeSpeaker = undefined;
        clearTimeout(this.#floorTimer);
        this.floor = undefined;
        this.devices = { mics: [], speakers: [], cameras: [] };
    }

    /**
     * Uses this microphone or camera for the call, or plays the call's audio through this speaker.
     * The speaker is the app's choice, not Daily's: the call object plays nothing itself, so its
     * output setting would reach none of the call's audio (RemoteAudio plays it).
     */
    async selectDevice(kind: CallDeviceKind, id: string): Promise<void> {
        const call = this.#call;
        if (call === undefined) return;
        if (kind === "mic") await call.setInputDevicesAsync({ audioDeviceId: id });
        if (kind === "camera") await call.setInputDevicesAsync({ videoDeviceId: id });
        if (kind === "speaker") await this.#audio.setSink(id);
        this.#remember(kind, id);
        await this.#refreshDevices();
    }

    #remember(kind: CallDeviceKind, id: string) {
        try {
            const remembered = { ...rememberedDevices(this.#storage), [kind]: id };
            this.#storage?.setItem(DEVICES_KEY, JSON.stringify(remembered));
        } catch (err) {
            console.warn("Couldn't remember the call's devices", err);
        }
    }

    // As the call starts: the devices the user last picked, where they're still there
    async #restoreDevices() {
        const call = this.#call;
        if (call === undefined) return;
        await this.#refreshDevices();
        if (call !== this.#call) return;
        const restore = devicesToRestore(rememberedDevices(this.#storage), this.devices);
        try {
            if (restore.mic !== undefined || restore.camera !== undefined) {
                await call.setInputDevicesAsync({
                    audioDeviceId: restore.mic,
                    videoDeviceId: restore.camera,
                });
            }
            if (restore.speaker !== undefined) await this.#audio.setSink(restore.speaker);
        } catch (err) {
            console.warn("Couldn't use the call's remembered devices", err);
        }
        await this.#refreshDevices();
    }

    /** Turns the camera round: the front and back cameras of a phone, by their facing mode. */
    async flipCamera(): Promise<void> {
        const call = this.#call;
        if (call === undefined) return;
        await call.cycleCamera({ preferDifferentFacingMode: true });
        await this.#refreshDevices();
    }

    async #refreshDevices() {
        const call = this.#call;
        if (call === undefined) return;
        const [{ devices }, inputs] = await Promise.all([
            call.enumerateDevices(),
            call.getInputDevices(),
        ]);
        if (call !== this.#call) return;
        const lists = deviceLists(devices);
        const id = (device: object) => ("deviceId" in device ? String(device.deviceId) : undefined);
        this.devices = {
            ...lists,
            // only where the browser lets the app choose where audio plays
            speakers: this.#audio.canChooseSink ? lists.speakers : [],
            mic: id(inputs.mic),
            camera: id(inputs.camera),
            speaker: this.#audio.sinkId,
        };
    }

    // #11386 invariant 3
    #updateFloor() {
        clearTimeout(this.#floorTimer);
        const speaker = this.activeSpeaker;
        const change = floorChange(this.participants, this.floor, speaker);
        if (change === "now") this.floor = speaker;
        if (change === "after_hold") {
            this.#floorTimer = setTimeout(() => {
                // unless they've left meanwhile
                if (speaker !== undefined && isRemote(this.participants, speaker))
                    this.floor = speaker;
            }, TAKES_FLOOR_MS);
        }
    }

    #refresh() {
        // Daily changes one participants object in place, so the view is given a copy: the same
        // object again would be no change to it
        const participants = { ...(this.#call?.participants() ?? {}) };
        this.participants = participants;
        // whoever had the floor has left: the active speaker has it at once
        if (this.floor === undefined || !isRemote(participants, this.floor)) this.#updateFloor();
        this.#audio.sync(remoteAudioTracks(participants));
    }
}
