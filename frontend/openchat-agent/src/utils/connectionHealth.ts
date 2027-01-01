import { setConnectionUnusable } from "@shared";

// A query whose response hasn't started arriving after this long counts against the connection.
// Well above a normal query (under a second) and a heavy composite one (several seconds), so that
// only a connection which is barely carrying anything trips it.
export const SLOW_QUERY_MS = 10_000;

// How often the connection is probed while queries are failing. Each probe goes out whether or not
// the earlier ones have been answered.
export const PROBE_EVERY_MS = 4_000;

// The same while the app is hidden, when a probe only serves to bring a background tab back
export const HIDDEN_PROBE_EVERY_MS = 60_000;

// Failed probes in a row, with no response to anything meanwhile, which make the connection
// unusable
export const PROBES_TO_UNUSABLE = 3;

// How long after the first failure the connection is unusable if nothing has been answered,
// however many probes are still out
export const UNUSABLE_AFTER_MS = 10_000;

// How long a probe's response may take to start. Stricter than `SLOW_QUERY_MS`, so that a
// connection on the edge doesn't flip back and forth.
export const PROBE_TIMEOUT_MS = 5_000;

export type QueryOutcomes = {
    // The query's response started arriving
    good(): void;
    // The query failed, or has waited `SLOW_QUERY_MS` without a response
    bad(): void;
};

// A stretch of probing. Each has its own, so that probes still out from an earlier one aren't
// counted.
type Spell = { probesFailed: number };

/**
 * Whether the connection is usable, judged only by whether requests are answered.
 *
 * One bad query starts the probing: at once, then every `PROBE_EVERY_MS`. Once
 * `PROBES_TO_UNUSABLE` probes have failed, or `UNUSABLE_AFTER_MS` has passed, with nothing
 * answered, the connection is unusable, and the probing goes on. Any response in time, to a probe
 * (`PROBE_TIMEOUT_MS`) or a query (`SLOW_QUERY_MS`), makes it usable and stops the probing. So one bad query never takes the app offline on
 * its own, and an unusable connection always recovers once requests get through.
 *
 * The browser's own reports never decide. `navigator.connection.downlink` and the like stop
 * changing once the app stops sending, and `navigator.onLine` can be stuck on false while the
 * network is fine, which left the app offline for good. But when the browser reports no network
 * that is a reason to probe, and then one failed probe is enough: the two agree, and the app needs
 * to know quickly in order to work from its cache.
 */
export class ConnectionHealth implements QueryOutcomes {
    #probe: () => Promise<boolean>;
    #onChange: (unusable: boolean) => void;
    #isOnline: () => boolean;
    #unusable = false;
    #hidden = false;
    // Whether the last thing heard was a failure
    #failing = false;
    #spell: Spell | undefined;
    #probeTimer: ReturnType<typeof setTimeout> | undefined;
    #unusableTimer: ReturnType<typeof setTimeout> | undefined;

    /**
     * @param probe resolves to true if a small request got a response within `PROBE_TIMEOUT_MS`.
     * Must resolve, never reject or hang
     * @param onChange called whenever the connection becomes unusable or usable again
     */
    constructor(
        probe: () => Promise<boolean>,
        onChange: (unusable: boolean) => void,
        isOnline: () => boolean = () => navigator.onLine,
    ) {
        this.#probe = probe;
        this.#onChange = onChange;
        this.#isOnline = isOnline;
    }

    get unusable(): boolean {
        return this.#unusable;
    }

    good(): void {
        this.#failing = false;
        this.#endSpell();
        if (this.#unusable) {
            this.#unusable = false;
            this.#onChange(false);
        }
    }

    bad(): void {
        this.#failing = true;
        if (this.#spell === undefined) this.#startSpell();
    }

    /**
     * Something suggests the connection may have changed: the browser went offline or came back
     * online, switched network, or the app resumed. Probes now if queries were failing, or if the
     * browser reports no network.
     */
    connectionMayHaveChanged(): void {
        if (!this.#isOnline()) this.#failing = true;
        if (!this.#failing) return;
        if (this.#spell === undefined) {
            this.#startSpell();
        } else {
            // Not counted if it fails: several of these signs can come at once, just as the network
            // changes, and would otherwise use up the count in a moment
            void this.#sendProbe(this.#spell, false);
        }
    }

    /**
     * Whether the app is hidden. The OS may then cut its network access, or let its connections
     * die, though the network is fine, so failures aren't probed unless the browser reports no
     * network too. Coming back starts afresh. A connection that is unusable already is still
     * probed, so that a background tab recovers.
     */
    setHidden(hidden: boolean): void {
        if (hidden === this.#hidden) return;
        this.#hidden = hidden;
        this.#endSpell();
        if (hidden) {
            if (this.#failing) this.#startSpell();
        } else {
            this.connectionMayHaveChanged();
        }
    }

    #startSpell(): void {
        if (this.#hidden && !this.#unusable && this.#isOnline()) return;
        const spell: Spell = { probesFailed: 0 };
        this.#spell = spell;
        this.#unusableTimer = setTimeout(() => this.#becomeUnusable(), UNUSABLE_AFTER_MS);
        this.#keepProbing(spell);
    }

    #keepProbing(spell: Spell): void {
        this.#probeTimer = setTimeout(
            () => this.#keepProbing(spell),
            this.#hidden ? HIDDEN_PROBE_EVERY_MS : PROBE_EVERY_MS,
        );
        void this.#sendProbe(spell, true);
    }

    #endSpell(): void {
        this.#spell = undefined;
        clearTimeout(this.#probeTimer);
        clearTimeout(this.#unusableTimer);
    }

    async #sendProbe(spell: Spell, counted: boolean): Promise<void> {
        if (await this.#probe()) {
            this.good();
        } else if (spell === this.#spell) {
            if (counted) spell.probesFailed += 1;
            if (spell.probesFailed >= PROBES_TO_UNUSABLE || !this.#isOnline()) {
                this.#becomeUnusable();
            }
        }
    }

    #becomeUnusable(): void {
        if (this.#unusable) return;
        this.#unusable = true;
        this.#onChange(true);
    }
}

// Resolves to whether the IC's status endpoint, a few hundred bytes, starts answering within
// `PROBE_TIMEOUT_MS`
async function probeStatus(icUrl: string): Promise<boolean> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    try {
        const response = await fetch(new URL("/api/v2/status", icUrl), {
            cache: "no-store",
            signal: controller.signal,
        });
        return response.ok;
    } catch {
        return false;
    } finally {
        clearTimeout(timer);
    }
}

// The health of this context's connection. Nothing is recorded until `monitorConnection` is called.
let connectionHealth: ConnectionHealth | undefined;

export const queryOutcomes: QueryOutcomes = {
    good: () => connectionHealth?.good(),
    bad: () => connectionHealth?.bad(),
};

// Dispatches `online` whenever the connection becomes usable again
export const connectionEvents = new EventTarget();

/**
 * Starts judging the connection from this context's queries. `offline()` in this context follows
 * the result, and `onChange` is told of every change so that it can be passed on. With the browser
 * reporting no network it is probed straight away, before the app's first queries.
 */
export function monitorConnection(icUrl: string, onChange: (unusable: boolean) => void): void {
    if (connectionHealth !== undefined) return;
    connectionHealth = new ConnectionHealth(
        () => probeStatus(icUrl),
        (unusable) => {
            setConnectionUnusable(unusable);
            onChange(unusable);
            if (!unusable) connectionEvents.dispatchEvent(new Event("online"));
        },
    );
    connectionHealth.setHidden(appHidden);
    connectionHealth.connectionMayHaveChanged();
}

export function connectionMayHaveChanged(): void {
    connectionHealth?.connectionMayHaveChanged();
}

// Recorded even before `monitorConnection` is called, so that monitoring starts in the right state
let appHidden = false;

export function setAppHidden(hidden: boolean): void {
    appHidden = hidden;
    connectionHealth?.setHidden(hidden);
}
