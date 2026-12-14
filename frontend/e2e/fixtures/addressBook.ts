import type { User } from "./users";

/** Makes every load of the address book fail in `user`'s pages, from their next load on. */
export async function failAddressBook(user: User): Promise<void> {
    await user.context.addInitScript(() => {
        const post = Worker.prototype.postMessage;
        Worker.prototype.postMessage = function (
            this: Worker,
            message: { kind: string; correlationId: number },
            ...rest: unknown[]
        ) {
            if (message.kind !== "loadSavedCryptoAccounts") {
                Reflect.apply(post, this, [message, ...rest]);
                return;
            }
            // answered as the worker answers a request that failed
            const data = {
                kind: "worker_error",
                requestKind: message.kind,
                correlationId: message.correlationId,
                error: JSON.stringify({ name: "Error", message: "stubbed failure" }),
            };
            setTimeout(() => this.dispatchEvent(new MessageEvent("message", { data })));
        };
    });
}
