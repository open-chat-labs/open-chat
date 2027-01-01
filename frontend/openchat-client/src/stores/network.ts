import { setConnectionUnusable } from "@shared";
import { writable, type Readable } from "../utils/stores";

// Whether the worker finds the connection unusable, see `ConnectionHealth` in openchat-agent. The
// browser's own reports (`navigator.onLine`, `navigator.connection`) aren't used here: they can be
// stuck saying there's no network when there is, which left the app offline until it was reopened.
const connectionUnusable = writable<boolean>(false);

// Called with each change the worker reports
export function connectionUnusableChanged(unusable: boolean): void {
    setConnectionUnusable(unusable);
    connectionUnusable.set(unusable);
}

export const offlineStore: Readable<boolean> = connectionUnusable;
