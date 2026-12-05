import type { Readable } from "svelte/store";
import type { ResourceKey } from "../utils";

/**
 * The panel whose action a toast is about, where a layout docks toasts by panel (the web app's
 * right column: a thread or the details). Without one it's the main panel's.
 */
export type ToastPanel = "right";

export type FailureToast = {
    kind: "failure";
    resourceKey: Readable<ResourceKey | undefined>;
    err?: unknown;
    panel?: ToastPanel;
};

export type SuccessToast = {
    kind: "success";
    resourceKey: Readable<ResourceKey | undefined>;
    panel?: ToastPanel;
};

export type Toast = SuccessToast | FailureToast;

/**
 * What an action came to, for the app to show (`toastStore.showOutcome`): its failure, or its
 * success when it has something to say. Logic modules return it; they never show a toast.
 */
export type ToastOutcome =
    | { kind: "success"; message?: ResourceKey }
    | { kind: "failed"; message: ResourceKey };
