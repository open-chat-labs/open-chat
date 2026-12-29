import type { User } from "./users";

type Patches = Record<string, (response: Record<string, unknown>) => void>;

declare global {
    interface Window {
        /** What `patchReplies` does to the worker's replies, by the kind of request they answer */
        __e2ePatches?: Patches;
    }
}

/**
 * Changes what the app's worker answers in `user`'s pages from their next load on, for what the
 * suite's replica can't be made to say. `patches` runs in the page and returns, by request kind,
 * what to change in the reply.
 */
export async function patchReplies(user: User, patches: () => Patches): Promise<void> {
    await user.context.addInitScript(() => {
        type Handler = ((ev: MessageEvent) => unknown) | null;
        window.Worker = class extends Worker {
            #handler: Handler = null;
            override get onmessage() {
                return this.#handler;
            }
            override set onmessage(handler: Handler) {
                this.#handler = handler;
                super.onmessage = (ev: MessageEvent) => {
                    const reply = ev.data;
                    if (reply?.kind === "worker_response" && reply.response) {
                        window.__e2ePatches?.[reply.requestKind]?.(reply.response);
                    }
                    handler?.(ev);
                };
            }
        };
    });
    await user.context.addInitScript(`window.__e2ePatches = (${patches.toString()})();`);
}
