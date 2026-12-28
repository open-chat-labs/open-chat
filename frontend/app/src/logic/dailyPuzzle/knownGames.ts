import { ANON_USER_ID } from "@client";

// The daily puzzle's games this user knows how to play, on this device: their tutorial was skipped
// or gone through, or a puzzle of theirs was started. Play then opens on the board, not on the
// tutorial again. By game, as today's may be one they've never met. Another device shows each
// tutorial once more.

function storageKey(userId: string): string {
    return `daily_puzzle_known_games_${userId}`;
}

function readKnown(userId: string): string[] {
    if (userId === ANON_USER_ID) return [];
    try {
        const value: unknown = JSON.parse(localStorage.getItem(storageKey(userId)) ?? "[]");
        return Array.isArray(value) ? value.filter((id) => typeof id === "string") : [];
    } catch {
        return [];
    }
}

export function knowsGame(userId: string, gameId: string): boolean {
    return readKnown(userId).includes(gameId);
}

export function rememberGame(userId: string, gameId: string): void {
    if (userId === ANON_USER_ID) return;
    const known = readKnown(userId);
    if (known.includes(gameId)) return;
    try {
        localStorage.setItem(storageKey(userId), JSON.stringify([...known, gameId]));
    } catch {
        // storage unavailable: its tutorial shows again next time
    }
}
