import type { MessageContext } from "@shared";
import { writable } from "../utils/stores";

/**
 * A message the chat refused for the rules, which the user then turned down, put back into its
 * chat's (or thread's) draft (#10900): `text`, the draft's text now. The composer open there takes
 * it as it is, mounted, so what it holds outside the draft (photos and videos picked, a voice take)
 * stays. `key` tells one from the next.
 */
export type DraftRestored = { context: MessageContext; text: string; key: number };

/** The last draft put back after the rules were turned down (`DraftRestored`), if any. */
export const draftRestoredStore = writable<DraftRestored | undefined>(undefined);
