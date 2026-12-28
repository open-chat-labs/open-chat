import { createSetStore } from "./setStore";

/**
 * The channels deleted this session (chatIdentifierToString), for the lists of channels found with
 * `exploreChannels`, which hold what the community sent before. Added as the delete is sent, and
 * taken out again if it fails.
 */
export const deletedChannelsStore = createSetStore<string>();
