// The composer that opened a builder, held while the builder is pushed over its chat or thread. A
// local screen is pushed as data (as gatesEditor), so what the builder tells the composer goes
// through here.

export type BuilderHost = {
    /** The builder published (a poll) or attached (a transfer): the attach panel under it goes. */
    done: () => void;
};

let held: BuilderHost[] = [];

/** Holds a composer's `host` for the builder it's about to push; returns what lets it go. */
export function holdBuilderHost(host: BuilderHost): () => void {
    held = [...held, host];
    return () => {
        held = held.filter((h) => h !== host);
    };
}

/** The composer that opened the newest builder, if it's still there. */
export function builderHost(): BuilderHost | undefined {
    return held.at(-1);
}
