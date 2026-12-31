import type { WebRtcMessage } from "@shared";
import type { DataConnection, default as Peer } from "peerjs";
import { reconnectDelay, whenOnline } from "./online";
import { whenChatsAreIn } from "./whenChatsAreIn";

// How long a connection has to open before it's given up on, and can be tried again
const CONNECT_TIMEOUT_MS = 30_000;

export class RtcConnectionsManager {
    private connections: Map<string, DataConnection> = new Map<string, DataConnection>();

    // The devices being connected to. Every page of a chat's events asks for its connections, and
    // most people have only one of the two devices tried, so the other's never opens: without this,
    // each page left another unopened RTCPeerConnection behind.
    private connecting: Set<string> = new Set<string>();

    private _peer: Peer | undefined;

    // the peer being made, until it's there: an init while it is (the app's at sign-in and a
    // chat's connections, as a chat opens) waits for it. Two peers made at once took the same id,
    // and the second, refused by the signalling server ("ID-TAKEN"), replaced the first, so no
    // connection was ever made.
    private _starting: Promise<Peer> | undefined;

    private _mobile: boolean;

    // A reconnect of the peer to the signalling server, waiting for the app to be online or for
    // its backoff, and the attempts made since the peer was last open
    private cancelReconnect: (() => void) | undefined;
    private reconnectAttempts = 0;

    constructor() {
        this._mobile = this.isMobileDevice();
    }

    private onMessage?: (message: unknown) => void;

    private cacheConnection(
        myConnectionId: string,
        theirConnectionId: string,
        conn: DataConnection,
    ): Promise<boolean> {
        return new Promise<boolean>((resolve) => {
            conn.on("open", () => {
                this.connections.set(theirConnectionId, conn);
                this.connecting.delete(theirConnectionId);
                console.debug("RTC: connection open: ", myConnectionId, " and ", theirConnectionId);
                resolve(true);
            });

            conn.on("data", (data) => {
                console.debug("RTC: connection received data: ", data);
                if (this.onMessage) {
                    this.onMessage(data);
                }
            });

            // The next create connects again, unless a newer connection to the device has replaced
            // this one
            conn.on("close", () => {
                if (this.connections.get(theirConnectionId) === conn) {
                    this.connections.delete(theirConnectionId);
                }
            });

            conn.on("error", (err) => {
                console.debug("RTC: connection error: ", err);
            });
        });
    }

    // The TURN servers to relay through, or none (direct connections only) when there are no
    // credentials: no key configured (a local build has no OC_METERED_APIKEY), or the service
    // refusing the key or failing. It answers a refusal with `{ "error": … }`, not a list, which
    // RTCPeerConnection throws on ("Failed to read the 'iceServers' property"), so no peer
    // connected and typing and read receipts went nowhere.
    private async getIceServers(meteredApiKey: string): Promise<RTCIceServer[]> {
        if (!meteredApiKey) return [];
        try {
            const resp = await fetch(
                `https://openchat.metered.live/api/v1/turn/credentials?apiKey=${meteredApiKey}`,
            );
            const servers: unknown = await resp.json();
            if (Array.isArray(servers)) return servers;
            console.warn("RTC: no TURN credentials, connecting directly only: ", servers);
        } catch (err) {
            console.warn("RTC: couldn't fetch TURN credentials, connecting directly only: ", err);
        }
        return [];
    }

    private isMobileDevice(): boolean {
        return /android|webos|iphone|ipad|ipod|blackberry|windows phone/i.test(navigator.userAgent);
    }

    private getMyConnectionId(userId: string) {
        const prefix = this._mobile ? "m" : "d";
        return `${prefix}_${userId}`;
    }

    public init(me: string, meteredApiKey: string): Promise<Peer> {
        // checked before `_peer`, which is set as soon as the peer is made, before it opens
        if (this._starting) return this._starting;
        if (this._peer?.destroyed) {
            this.resetAfterConnectionClosed();
        } else if (this._peer) {
            return Promise.resolve(this._peer);
        }
        this._starting = this.startPeer(me, meteredApiKey);
        return this._starting;
    }

    private async startPeer(me: string, meteredApiKey: string): Promise<Peer> {
        try {
            // peerjs (and its webrtc-adapter dependency) is only loaded once a peer is needed and
            // the chats are showing: it holds the main thread for about 75ms as it starts
            const [iceServers, { default: PeerCtor }] = await Promise.all([
                this.getIceServers(meteredApiKey),
                new Promise<void>(whenChatsAreIn).then(() => import("peerjs")),
            ]);
            return await this.makePeer(me, iceServers, PeerCtor);
        } finally {
            // the peer is open (and `_peer` from now on), or closed before it opened
            this._starting = undefined;
        }
    }

    private makePeer(me: string, iceServers: RTCIceServer[], PeerCtor: typeof Peer): Promise<Peer> {
        return new Promise((resolve, reject) => {
            const connectionId = this.getMyConnectionId(me);
            let opened = false;

            this._peer = new PeerCtor(connectionId, {
                // host: "localhost",
                // port: 4000,
                // secure: false,
                config: {
                    iceServers,
                },
            });

            this._peer.on("open", (_id) => {
                // on reconnecting too
                opened = true;
                this.reconnectAttempts = 0;
                if (this._peer) {
                    resolve(this._peer);
                }
            });

            this._peer.on("connection", (conn) => {
                console.debug("RTC: connection received on the peer: ", conn.peer);
                this.cacheConnection(connectionId, conn.peer, conn);
            });

            this._peer.on("disconnected", () => {
                console.debug("RTC: peer lost connection will try to reconnect");
                this.scheduleReconnect();
            });

            this._peer.on("close", () => {
                console.debug("RTC: peer connection closed");
                this.resetAfterConnectionClosed();
                // a peer that never opened (the signalling server refused it) fails its init, so
                // the next init makes a new one instead of waiting on this one for ever
                if (!opened) reject(new Error("RTC: peer closed before it opened"));
            });

            this._peer.on("error", (err) => {
                console.debug("RTC: peer connection error: ", err);
            });
        });
    }

    // A failed reconnect disconnects the peer again, and reconnecting straight away each time
    // made a loop of websocket connections to the signalling server for as long as the app was
    // offline. Offline, the reconnect waits for the app to be back and goes as soon as it is;
    // online, the first goes straight away, as before, and later ones back off.
    private scheduleReconnect(): void {
        this.cancelReconnect?.();
        let waitedForOnline = false;
        let cancelTimer: (() => void) | undefined;
        const cancelWait = whenOnline(() => {
            const delay = waitedForOnline ? 0 : reconnectDelay(this.reconnectAttempts);
            const timer = setTimeout(() => {
                this.cancelReconnect = undefined;
                this.reconnectAttempts += 1;
                this.reconnectNow();
            }, delay);
            cancelTimer = () => clearTimeout(timer);
        });
        // If the app is online, the callback has already run, with this still false
        waitedForOnline = true;
        this.cancelReconnect = () => {
            cancelWait();
            cancelTimer?.();
        };
    }

    private reconnectNow(): void {
        // reconnect() throws if the peer has already re-established the connection by now
        if (this._peer && !this._peer.destroyed && this._peer.disconnected) {
            try {
                this._peer.reconnect();
            } catch (err) {
                console.debug("RTC: peer reconnect failed: ", err);
            }
        }
    }

    public subscribe(onMessage: (message: unknown) => void): void {
        this.onMessage = onMessage;
    }

    public unsubscribe(): void {
        this.onMessage = undefined;
    }

    private exists(connectionId: string): boolean {
        return this.connections.has(connectionId);
    }

    // PeerJS closes a connection on `iceConnectionState` "failed", but one that's lost stays at
    // "disconnected" there in Chrome, and only `connectionState` says it failed. "disconnected" is
    // left alone: it recovers when a device that slept wakes on the same network.
    private dropIfFailed(connectionId: string): void {
        const conn = this.connections.get(connectionId);
        if (conn?.peerConnection?.connectionState === "failed") {
            this.connections.delete(connectionId);
            conn.close();
        }
    }

    public create(me: string, them: string, meteredApiKey: string): void {
        this.init(me, meteredApiKey)
            .then((peer) => {
                const connectionIds = [`m_${them}`, `d_${them}`];
                connectionIds.forEach((c) => this.dropIfFailed(c));
                connectionIds
                    .filter((c) => !this.exists(c) && !this.connecting.has(c))
                    .forEach((c) => {
                        // peerjs returns nothing from connect() while the peer is disconnected
                        // from the signalling server (Rollbar #32194); the reconnect is already
                        // scheduled, and the next create connects
                        const conn: DataConnection | undefined = peer.connect(c, {
                            serialization: "json",
                        });
                        if (conn) {
                            this.cacheConnection(peer.id, c, conn);
                            this.connecting.add(c);
                            setTimeout(() => {
                                this.connecting.delete(c);
                                if (!conn.open) conn.close();
                            }, CONNECT_TIMEOUT_MS);
                        }
                    });
            })
            .catch((err) => console.debug("RTC: no peer to connect to the user from: ", err));
    }

    public disconnectFromUser(them: string): void {
        [`m_${them}`, `d_${them}`].forEach((c) => this.connections.delete(c));
    }

    public sendMessage = (userIds: string[], message: WebRtcMessage): void => {
        const connectionIds = userIds.flatMap((u) => [`m_${u}`, `d_${u}`]);
        connectionIds.forEach((connectionId) => {
            const conn = this.connections.get(connectionId);
            if (conn && conn.open) {
                try {
                    conn.send(message);
                } catch (e) {
                    console.debug("Error sending WebRTC message to " + connectionId, e);
                }
            }
        });
    };

    private resetAfterConnectionClosed() {
        this.cancelReconnect?.();
        this.cancelReconnect = undefined;
        this.reconnectAttempts = 0;
        this.connections.clear();
        this.connecting.clear();
        this._peer = undefined;
    }
}

export const rtcConnectionsManager = new RtcConnectionsManager();
