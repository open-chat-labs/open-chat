import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Handler = (...args: unknown[]) => void;

class FakeConn {
    open = true;
    sent: unknown[] = [];
    handlers = new Map<string, Handler>();
    constructor(public peer: string) {}
    on(evt: string, h: Handler) {
        this.handlers.set(evt, h);
    }
    send(m: unknown) {
        this.sent.push(m);
    }
    peerConnection = { connectionState: "connected" };
    closed = false;
    close() {
        this.open = false;
        this.closed = true;
    }
    emit(evt: string, ...args: unknown[]) {
        this.handlers.get(evt)?.(...args);
    }
}

const peers = vi.hoisted(() => ({ instances: [] as FakePeer[] }));

class FakePeer {
    destroyed = false;
    disconnected = false;
    reconnects = 0;
    reconnect() {
        this.reconnects += 1;
        this.disconnected = false;
    }
    handlers = new Map<string, Handler>();
    connections: FakeConn[] = [];
    constructor(
        public id: string,
        public options: unknown,
    ) {
        peers.instances.push(this);
    }
    on(evt: string, h: Handler) {
        this.handlers.set(evt, h);
    }
    connect(id: string) {
        // as peerjs does while disconnected from the signalling server
        if (this.disconnected) return undefined;
        const c = new FakeConn(id);
        this.connections.push(c);
        return c;
    }
    emit(evt: string, ...args: unknown[]) {
        this.handlers.get(evt)?.(...args);
    }
}

vi.mock("peerjs", () => ({ default: FakePeer }));

// whether the app is offline, as the client's store says
const network = vi.hoisted(() => {
    let offline = false;
    const subscribers = new Set<(offline: boolean) => void>();
    return {
        setOffline(value: boolean) {
            offline = value;
            subscribers.forEach((s) => s(value));
        },
        offlineStore: {
            subscribe(fn: (offline: boolean) => void) {
                subscribers.add(fn);
                fn(offline);
                return () => subscribers.delete(fn);
            },
        },
    };
});

vi.mock("../stores/network", () => ({ offlineStore: network.offlineStore }));

// whether the chats are in, and what waits for them
const chats = vi.hoisted(() => ({ in: true, waiting: [] as (() => void)[] }));

vi.mock("./whenChatsAreIn", () => ({
    whenChatsAreIn: (fn: () => void) => (chats.in ? fn() : chats.waiting.push(fn)),
}));

const iceServers = [{ urls: "turn:example" }];

describe("RtcConnectionsManager", () => {
    beforeEach(() => {
        peers.instances.length = 0;
        vi.stubGlobal(
            "fetch",
            vi.fn(() => Promise.resolve({ json: () => Promise.resolve(iceServers) })),
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
        network.setOffline(false);
        chats.in = true;
        chats.waiting.length = 0;
    });

    async function setup() {
        vi.resetModules();
        const { RtcConnectionsManager } = await import("./rtcConnectionsManager");
        const mgr = new RtcConnectionsManager();
        const initPromise = mgr.init("me", "api-key");
        await vi.waitFor(() => expect(peers.instances.length).toBe(1));
        const peer = peers.instances[0];
        peer.emit("open", peer.id);
        await initPromise;
        return { mgr, peer };
    }

    it("creates one peer with fetched ice servers and a prefixed id", async () => {
        const { peer } = await setup();
        expect(fetch).toHaveBeenCalledWith(
            "https://openchat.metered.live/api/v1/turn/credentials?apiKey=api-key",
        );
        expect(peer.id).toBe("d_me");
        expect(peer.options).toEqual({ config: { iceServers } });
    });

    // Invariants: starting PeerJS doesn't hold up the chats, and a connection asked for before
    // they're in is made once they are
    it("starts no peer until the chats are in, and then connects to whom it was asked to", async () => {
        chats.in = false;
        vi.resetModules();
        const { RtcConnectionsManager } = await import("./rtcConnectionsManager");
        const mgr = new RtcConnectionsManager();
        mgr.create("me", "them", "api-key");
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(peers.instances.length).toBe(0);

        chats.waiting.forEach((fn) => fn());
        await vi.waitFor(() => expect(peers.instances.length).toBe(1));
        const peer = peers.instances[0];
        peer.emit("open", peer.id);
        await vi.waitFor(() =>
            expect(peer.connections.map((c) => c.peer)).toEqual(["m_them", "d_them"]),
        );
    });

    it("connects directly only when the TURN service refuses the key", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(() =>
                Promise.resolve({ json: () => Promise.resolve({ error: "Invalid API Key" }) }),
            ),
        );
        const { peer } = await setup();
        expect(peer.options).toEqual({ config: { iceServers: [] } });
    });

    it("connects directly only when the TURN service can't be reached", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(() => Promise.reject(new Error("offline"))),
        );
        const { peer } = await setup();
        expect(peer.options).toEqual({ config: { iceServers: [] } });
    });

    it("asks for no TURN credentials without a key", async () => {
        vi.resetModules();
        const { RtcConnectionsManager } = await import("./rtcConnectionsManager");
        const initPromise = new RtcConnectionsManager().init("me", "");
        await vi.waitFor(() => expect(peers.instances.length).toBe(1));
        const peer = peers.instances[0];
        peer.emit("open", peer.id);
        await initPromise;
        expect(fetch).not.toHaveBeenCalled();
        expect(peer.options).toEqual({ config: { iceServers: [] } });
    });

    it("makes one peer for inits made while it's on its way", async () => {
        vi.resetModules();
        const { RtcConnectionsManager } = await import("./rtcConnectionsManager");
        const mgr = new RtcConnectionsManager();
        const first = mgr.init("me", "api-key");
        const second = mgr.init("me", "api-key");
        await vi.waitFor(() => expect(peers.instances.length).toBe(1));
        const peer = peers.instances[0];
        peer.emit("open", peer.id);
        expect(await first).toBe(peer);
        expect(await second).toBe(peer);
        expect(peers.instances.length).toBe(1);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("makes an init that comes once the peer is made, before it opens, wait for it", async () => {
        vi.resetModules();
        const { RtcConnectionsManager } = await import("./rtcConnectionsManager");
        const mgr = new RtcConnectionsManager();
        const first = mgr.init("me", "api-key");
        await vi.waitFor(() => expect(peers.instances.length).toBe(1));
        const peer = peers.instances[0];
        let opened = false;
        const second = mgr.init("me", "api-key").then((p) => {
            opened = true;
            return p;
        });
        await Promise.resolve();
        expect(opened).toBe(false);
        peer.emit("open", peer.id);
        expect(await first).toBe(peer);
        expect(await second).toBe(peer);
        expect(peers.instances.length).toBe(1);
    });

    it("makes a new peer on the next init when one closes before it opens", async () => {
        vi.resetModules();
        const { RtcConnectionsManager } = await import("./rtcConnectionsManager");
        const mgr = new RtcConnectionsManager();
        const first = mgr.init("me", "api-key");
        await vi.waitFor(() => expect(peers.instances.length).toBe(1));
        peers.instances[0].emit("close");
        await expect(first).rejects.toThrow();

        const second = mgr.init("me", "api-key");
        await vi.waitFor(() => expect(peers.instances.length).toBe(2));
        const peer = peers.instances[1];
        peer.emit("open", peer.id);
        expect(await second).toBe(peer);
    });

    it("reuses the existing peer on subsequent init", async () => {
        const { mgr } = await setup();
        await mgr.init("me", "api-key");
        expect(peers.instances.length).toBe(1);
    });

    it("connects to both device ids of a user and sends only on open connections", async () => {
        const { mgr, peer } = await setup();
        mgr.create("me", "them", "api-key");
        await vi.waitFor(() => expect(peer.connections.length).toBe(2));
        expect(peer.connections.map((c) => c.peer)).toEqual(["m_them", "d_them"]);

        peer.connections[0].emit("open");
        peer.connections[1].open = false;
        peer.connections[1].emit("open");

        const msg = { kind: "remote_user_typing" } as never;
        mgr.sendMessage(["them"], msg);
        expect(peer.connections[0].sent).toEqual([msg]);
        expect(peer.connections[1].sent).toEqual([]);

        mgr.disconnectFromUser("them");
        mgr.sendMessage(["them"], msg);
        expect(peer.connections[0].sent).toEqual([msg]);
    });

    // #11497: opening a chat again, or loading more of it, asks for the same connections again
    it("doesn't connect again to a device it's connected or connecting to, until it gives up", async () => {
        const { mgr, peer } = await setup();
        vi.useFakeTimers();
        const create = async () => {
            mgr.create("me", "them", "api-key");
            await vi.advanceTimersByTimeAsync(0);
        };
        await create();
        const [mobile, desktop] = peer.connections;
        mobile.emit("open");
        desktop.open = false; // they have no desktop open
        await create();
        expect(peer.connections.length).toBe(2);

        await vi.advanceTimersByTimeAsync(30_000);
        expect(mobile.closed).toBe(false);
        expect(desktop.closed).toBe(true);
        await create();
        expect(peer.connections.map((c) => c.peer)).toEqual(["m_them", "d_them", "d_them"]);
    });

    // #11497: a closed connection left in place kept the devices apart until a reload
    it("connects again to a device whose connection closed", async () => {
        const { mgr, peer } = await setup();
        mgr.create("me", "them", "api-key");
        await vi.waitFor(() => expect(peer.connections.length).toBe(2));
        const [mobile, desktop] = peer.connections;
        mobile.emit("open");
        desktop.emit("open");
        mobile.emit("close");
        mgr.create("me", "them", "api-key");
        await vi.waitFor(() => expect(peer.connections.length).toBe(3));
        expect(peer.connections[2].peer).toBe("m_them");
    });

    // #11497: PeerJS doesn't close a connection that's been lost
    it("connects again to a device whose connection failed, and leaves a disconnected one", async () => {
        const { mgr, peer } = await setup();
        mgr.create("me", "them", "api-key");
        await vi.waitFor(() => expect(peer.connections.length).toBe(2));
        const [mobile, desktop] = peer.connections;
        mobile.emit("open");
        desktop.emit("open");
        mobile.peerConnection.connectionState = "failed";
        desktop.peerConnection.connectionState = "disconnected";
        mgr.create("me", "them", "api-key");
        await vi.waitFor(() => expect(peer.connections.length).toBe(3));
        expect(peer.connections[2].peer).toBe("m_them");
        expect(mobile.closed).toBe(true);
        expect(desktop.closed).toBe(false);
    });

    // #11497
    it("keeps the newer connection to a device when an old one closes late", async () => {
        const { mgr, peer } = await setup();
        const [old, newer] = [new FakeConn("m_them"), new FakeConn("m_them")];
        for (const conn of [old, newer]) {
            peer.emit("connection", conn);
            conn.emit("open");
        }
        old.emit("close");

        const msg = { kind: "remote_user_typing" } as never;
        mgr.sendMessage(["them"], msg);
        expect(newer.sent).toEqual([msg]);
    });

    // Rollbar #32194: connect() returns undefined while the peer is disconnected
    it("makes no connections while the peer is disconnected, and connects once it's back", async () => {
        const { mgr, peer } = await setup();
        const unhandled = vi.fn();
        process.on("unhandledRejection", unhandled);
        try {
            peer.disconnected = true;
            mgr.create("me", "them", "api-key");
            await new Promise((r) => setTimeout(r, 0));
            expect(unhandled).not.toHaveBeenCalled();
            expect(peer.connections.length).toBe(0);

            peer.disconnected = false;
            mgr.create("me", "them", "api-key");
            await vi.waitFor(() => expect(peer.connections.length).toBe(2));
        } finally {
            process.off("unhandledRejection", unhandled);
        }
    });

    it("delivers incoming data to the subscriber", async () => {
        const { mgr, peer } = await setup();
        const received: unknown[] = [];
        mgr.subscribe((m) => received.push(m));
        const incoming = new FakeConn("m_other");
        peer.emit("connection", incoming);
        incoming.emit("data", { hello: 1 });
        expect(received).toEqual([{ hello: 1 }]);
    });

    describe("reconnecting to the signalling server", () => {
        function disconnect(peer: FakePeer) {
            peer.disconnected = true;
            peer.emit("disconnected", peer.id);
        }

        it("reconnects at once while online, then backs off, and starts again once open", async () => {
            const { peer } = await setup();
            vi.useFakeTimers();

            disconnect(peer);
            vi.advanceTimersByTime(0);
            expect(peer.reconnects).toBe(1);

            // the attempt failed
            disconnect(peer);
            vi.advanceTimersByTime(999);
            expect(peer.reconnects).toBe(1);
            vi.advanceTimersByTime(1);
            expect(peer.reconnects).toBe(2);

            // and failed again
            disconnect(peer);
            vi.advanceTimersByTime(1_999);
            expect(peer.reconnects).toBe(2);
            vi.advanceTimersByTime(1);
            expect(peer.reconnects).toBe(3);

            peer.emit("open", peer.id);
            disconnect(peer);
            vi.advanceTimersByTime(0);
            expect(peer.reconnects).toBe(4);
        });

        it("waits while offline, then reconnects as soon as the app is back", async () => {
            const { peer } = await setup();
            vi.useFakeTimers();
            network.setOffline(true);

            disconnect(peer);
            vi.advanceTimersByTime(10 * 60_000);
            expect(peer.reconnects).toBe(0);

            network.setOffline(false);
            vi.advanceTimersByTime(0);
            expect(peer.reconnects).toBe(1);
        });

        it("waits for the app to be back when it goes offline during the backoff", async () => {
            const { peer } = await setup();
            vi.useFakeTimers();

            disconnect(peer);
            vi.advanceTimersByTime(0);
            network.setOffline(true);
            // the attempt failed, offline
            disconnect(peer);
            vi.advanceTimersByTime(10 * 60_000);
            expect(peer.reconnects).toBe(1);

            network.setOffline(false);
            vi.advanceTimersByTime(0);
            expect(peer.reconnects).toBe(2);
        });

        it("drops a pending reconnect when the peer closes", async () => {
            const { peer } = await setup();
            vi.useFakeTimers();
            network.setOffline(true);

            disconnect(peer);
            peer.destroyed = true;
            peer.emit("close");
            network.setOffline(false);
            vi.advanceTimersByTime(60_000);
            expect(peer.reconnects).toBe(0);
        });
    });
});
