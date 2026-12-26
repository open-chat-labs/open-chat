import type { VideoCallType } from "@client";
import type { CallParticipants } from "./callPeople";

// Speaker view (#11386): a video call with one person shown large and the others beside them,
// for a user who has it switched on (`videoSpeakerView`).

/** How long someone has to stay the active speaker before they take the floor from another. */
export const TAKES_FLOOR_MS = 1000;

/**
 * What a change of Daily's active speaker does to who has the floor: nothing while it's the user
 * themselves or nobody, "now" while nobody here has it, and otherwise "after_hold", once they've
 * stayed the active speaker for `TAKES_FLOOR_MS`.
 */
export function floorChange(
    participants: CallParticipants,
    floor: string | undefined,
    speaker: string | undefined,
): "none" | "now" | "after_hold" {
    if (speaker === undefined || !isRemote(participants, speaker)) return "none";
    return floor === undefined || !isRemote(participants, floor) ? "now" : "after_hold";
}

/**
 * The session id of whoever a video call shows large, or undefined for the grid. Never the user
 * themselves, and with one other person the grid already shows that person large. Someone sharing
 * their screen comes before whoever has the floor, as a screen can't be read in a small tile.
 */
export function largePerson(
    participants: CallParticipants,
    callType: VideoCallType | undefined,
    speakerView: boolean,
    floor: string | undefined,
): string | undefined {
    if (!speakerView || callType === "audio") return undefined;
    const others = Object.values(participants).filter((p) => !p.local);
    if (others.length < 2) return undefined;
    const sharers = others.filter((p) => p.tracks.screenVideo.state === "playable");
    const choices = sharers.length > 0 ? sharers : others;
    return (choices.find((p) => p.session_id === floor) ?? choices[0]).session_id;
}

/** Whether someone other than the user is in the call with this session id. */
export function isRemote(participants: CallParticipants, sessionId: string): boolean {
    return Object.values(participants).some((p) => !p.local && p.session_id === sessionId);
}
