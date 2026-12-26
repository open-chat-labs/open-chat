import { ANON_USER_ID } from "@client";
import { beforeEach, describe, expect, it } from "vitest";
import { knowsGame, rememberGame } from "./knownGames";

describe("the games a user knows how to play", () => {
    beforeEach(() => localStorage.clear());

    it("is by game and by user", () => {
        rememberGame("alice", "bridges");
        rememberGame("alice", "bridges");
        rememberGame("alice", "light_up");
        expect(knowsGame("alice", "bridges")).toBe(true);
        expect(knowsGame("alice", "light_up")).toBe(true);
        expect(knowsGame("alice", "tents")).toBe(false);
        expect(knowsGame("bob", "bridges")).toBe(false);
    });

    it("is none for a guest, nor for storage that doesn't read", () => {
        rememberGame(ANON_USER_ID, "bridges");
        expect(knowsGame(ANON_USER_ID, "bridges")).toBe(false);
        for (const broken of ["{", '{"bridges":true}', "null"]) {
            localStorage.setItem("daily_puzzle_known_games_alice", broken);
            expect(knowsGame("alice", "bridges")).toBe(false);
        }
        // and is written over
        rememberGame("alice", "bridges");
        expect(knowsGame("alice", "bridges")).toBe(true);
    });
});
