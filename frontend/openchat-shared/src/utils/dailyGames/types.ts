// The contract every daily puzzle game implements on the client. The shell (DailyPuzzleGame in
// the app) only ever talks to a game through this interface: it holds an opaque `model` (the
// parsed puzzle) and `state` (the user's marks) and never looks inside either.
//
// M = parsed description (dimensions + givens). S = the user's marks. Both are treated as
// immutable values: `tap` and `apply` return a new S rather than mutating the one passed in.

/**
 * One renderable tap target. Coordinates are in cell units with the top-left cell at (0, 0);
 * a cell is `{ x, y, w: 1, h: 1 }`, an edge is a thin rect straddling the boundary it sits on
 * (see gridSvg.ts in the app for the helpers that turn these into SVG rects). A vertex is a
 * zero-size point at a grid corner (`{ x, y, w: 0, h: 0 }`), never a tap target: it lets a
 * board paint hint focus on a corner clue.
 */
export type GameElement = {
    key: number;
    kind: "cell" | "edge" | "vertex";
    x: number;
    y: number;
    w: number;
    h: number;
    /** A given drawn on the element, e.g. a clue number. */
    label?: string;
};

/**
 * A broken rule over some keys. `kind` is game-defined and only the game's Board interprets it;
 * the shell also passes `"mistake"` for keys the server flagged in a mistake hint.
 */
export type Violation = { keys: number[]; kind: string };

/**
 * Whether a key a hint named is still for the player to act on. "context" is a key that takes
 * no mark and stays in the highlight as scenery (a clue, a vertex, an island).
 */
export type HintKeyStatus = "todo" | "done" | "context";

/**
 * A value in a hint sentence: a number as is, a list of numbers joined as the player's language
 * joins a list ("3 and 5"), or `{ key }`, a string under the game's i18n prefix translated first
 * (the name of a room's colour).
 */
export type HintCaptionParam = number | number[] | { key: string };

/** A hint's sentence: an i18n key under the game's prefix, with the values it names. */
export type HintCaption = { key: string; params?: Record<string, HintCaptionParam> };

/** What a served hint step tells the client below the reveal: no conclusions. */
export type HintStep = { technique: number; focus: number[]; target: number[] };

export interface DailyGame<M, S> {
    /** GameId as the backend names it, e.g. "light_up". */
    id: string;
    /** Dimensions + givens. Throws on bad bytes. */
    parse(description: Uint8Array): M;
    /** No marks. */
    empty(model: M): S;
    /** Renderable tap targets. */
    elements(model: M): GameElement[];
    /** Cycle the mark on `key`; returns `state` unchanged for keys that take no mark. */
    tap(model: M, state: S, key: number): S;
    /** Set a hint conclusion (key, value) as the backend encodes it. */
    apply(model: M, state: S, key: number, value: number): S;
    /**
     * (key, value) pairs the user has committed, both positive and "no" marks, in the backend's
     * conclusion encoding. Sent as `filled` with hint requests so satisfied conclusions are
     * skipped, and used by the shell to save and restore marks locally.
     */
    filled(model: M, state: S): Array<[number, number]>;
    /**
     * Optional. The pairs sent with a hint request, when the board shows the player more than
     * their own marks: CHAT Rooms crosses out for them every cell a placed CHAT rules out, and a
     * hint must not sell them a step that is already drawn. Absent, `filled`. Never saved: a
     * resume replays `filled` only.
     */
    hintFilled?(model: M, state: S): Array<[number, number]>;
    /** Broken rules, for painting. */
    check(model: M, state: S): Violation[];
    /** No violations and complete. */
    solved(model: M, state: S): boolean;
    /** Canonical submission bytes; the server compares them to the solution byte for byte. */
    toBytes(model: M, state: S): Uint8Array;
    /** Resume from saved submission bytes; undefined if they do not fit this model. */
    fromBytes(model: M, bytes: Uint8Array): S | undefined;
    /** key -> visual mark name for the Board. Keys with no mark are absent. */
    marks(model: M, state: S): Map<number, string>;
    /** Optional derived highlight (Light Up beams). */
    lit?(model: M, state: S): Set<number>;
    /**
     * Optional. Games whose hint keys are not their mark keys (Bridges: hints name cells, marks
     * are edges) say here whether a hint key is done, in their own terms. Absent, the shell
     * reads a key as done once it takes a mark and has one (#9370).
     */
    hintKeyStatus?(model: M, state: S, key: number): HintKeyStatus;
    /**
     * Optional. The sentence for a served step, worked out from the step and the board: which
     * row, column or room it is about. Absent, or undefined for a step, the technique's fixed
     * sentence (`technique.<id>`) is shown.
     */
    hintCaption?(model: M, state: S, step: HintStep): HintCaption | undefined;
    /**
     * Optional. How far the board is, for a game with parts that are each finished on their own
     * (Bridges: the islands with exactly their number).
     */
    progress?(model: M, state: S): GameProgress;
}

/** The parts of a board that are finished, of all of them. */
export type GameProgress = { done: number; total: number };
