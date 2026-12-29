// Search in a chat asked for from a screen over it: its details' Search tile (native plan 10), or
// /search typed in a thread. That screen goes back to the conversation under it, which opens its
// search bar, on the words given. The conversation owns its search,
// so it registers how to open it while it's mounted, by its chat (`chatIdentifierToString`).

type Open = (words: string) => void;

const openers = new Map<string, Open>();
// a search for a conversation that isn't there yet (`searchOnceOpen`)
let waiting: { chatKey: string; words: string } | undefined;

/** Registers how the conversation for `chatKey` opens its search. Returns the call that unregisters it. */
export function onSearchRequest(chatKey: string, open: Open): () => void {
    openers.set(chatKey, open);
    const asked = waiting;
    waiting = undefined;
    if (asked?.chatKey === chatKey) open(asked.words);
    return () => {
        // a conversation for the same chat mounted since keeps its own
        if (openers.get(chatKey) === open) openers.delete(chatKey);
    };
}

/** Opens the search of the conversation for `chatKey`; whether one was there to open it. */
export function requestSearch(chatKey: string, words = ""): boolean {
    const open = openers.get(chatKey);
    open?.(words);
    return open !== undefined;
}

/** The conversation for `chatKey`, about to be opened, opens its search; any other opened first drops it. */
export function searchOnceOpen(chatKey: string, words: string): void {
    waiting = { chatKey, words };
}

/** Forgets a search still waiting for its conversation: the user went back before it opened. */
export function dropWaitingSearch(): void {
    waiting = undefined;
}
