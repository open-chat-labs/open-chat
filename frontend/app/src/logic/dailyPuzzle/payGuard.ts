// Whether a press on a button that charges CHIT was meant for it. The puzzle dialog's paid buttons
// (Start, Use a hint) appear, as a view changes or a call returns, where the button just pressed
// was, so the next press of a double click, of repeated clicks or of a held key would pay before
// its price was seen.
//
// Presses in the same place, each soon after the last, are one run. A press pays only when its run
// began once the offer had been showing for a moment: a run under way as the offer comes never
// pays, however long it goes on, and a single press on an offer that's been there always does.

/** How long an offer shows before it can be taken, and the longest gap within a run of presses (a
 *  double click's, by default half a second on the desktop systems, and a little over). */
export const SETTLE_MS = 600;

/** How far apart presses are aimed at different things. */
const SAME_PLACE_PX = 40;

export type PressPlace = { x: number; y: number };

export class PayGuard {
    #offer: string | undefined;
    #offeredAt = 0;
    #runStart = 0;
    #last: { at: number; place: PressPlace | undefined } | undefined;

    /**
     * What the paid button offers now, by a key that changes with anything it charges for
     * (undefined: nothing to pay). A new one starts the wait again; the same one doesn't.
     */
    offer(key: string | undefined, now: number): void {
        if (key === this.#offer) return;
        this.#offer = key;
        this.#offeredAt = now;
    }

    /** Any press in the window, a held key's repeats included; a key's has no `place`. */
    press(now: number, place?: PressPlace): void {
        const last = this.#last;
        const sameRun =
            last !== undefined && now - last.at < SETTLE_MS && !apart(last.place, place);
        if (!sameRun) this.#runStart = now;
        this.#last = { at: now, place };
    }

    /** Whether the press being made pays for the offer. */
    allows(): boolean {
        return (
            this.#offer !== undefined &&
            this.#last !== undefined &&
            this.#runStart >= this.#offeredAt + SETTLE_MS
        );
    }
}

// a key's press has no place of its own, so it's never taken as aimed elsewhere
function apart(a: PressPlace | undefined, b: PressPlace | undefined): boolean {
    return a !== undefined && b !== undefined && Math.hypot(a.x - b.x, a.y - b.y) > SAME_PLACE_PX;
}
