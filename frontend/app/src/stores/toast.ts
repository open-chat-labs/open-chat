import { type ResourceKey, type Toast, type ToastOutcome, type ToastPanel } from "@client";
import { readable, writable, type Readable } from "svelte/store";

const { subscribe, update } = writable<Toast | undefined>(undefined);

// `panel`: the panel whose action it's about, where the layout docks toasts by panel (the web
// app's right column: a thread's or the details panel's)
export const toastStore = {
    subscribe,
    showFailureToast: (
        resourceKey: ResourceKey | Readable<ResourceKey | undefined>,
        err?: unknown,
        panel?: ToastPanel,
    ): void => {
        return update(() => ({
            kind: "failure",
            resourceKey: "subscribe" in resourceKey ? resourceKey : readable(resourceKey),
            err,
            panel,
        }));
    },
    showSuccessToast: (resourceKey: ResourceKey, panel?: ToastPanel): void => {
        window.setTimeout(() => update(() => undefined), 2500);
        return update(() => ({
            kind: "success",
            resourceKey: readable(resourceKey),
            panel,
        }));
    },
    /** Shows what an action returned: its failure, or its success when it has something to say */
    showOutcome: (outcome: ToastOutcome, panel?: ToastPanel): void => {
        if (outcome.kind === "failed") {
            toastStore.showFailureToast(outcome.message, undefined, panel);
        } else if (outcome.message !== undefined) {
            toastStore.showSuccessToast(outcome.message, panel);
        }
    },
    hideToast: (): void => update(() => undefined),
};
