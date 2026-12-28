// Create community (N8b, native plan 12): who is offered it.

/**
 * What Create community shows: the steps for a Diamond member (only they can create one), and
 * anyone else the upsell, with Get Diamond except in an app store build, which never offers a
 * Diamond purchase (epic #10363 invariant 6).
 */
export type NewCommunityOffer = "create" | "upsell" | "upsell_without_purchase";

export function newCommunityOffer(isDiamond: boolean, appStoreBuild: boolean): NewCommunityOffer {
    if (isDiamond) return "create";
    return appStoreBuild ? "upsell_without_purchase" : "upsell";
}

/**
 * Whether Explore offers Create community: to someone signed in who is in no community. Anyone in
 * one has it in the switcher on their community's page, which someone in none doesn't have. Not
 * before the communities are in, when nobody seems to be in one.
 */
export function offersFirstCommunity(user: {
    signedIn: boolean;
    loaded: boolean;
    communities: number;
}): boolean {
    return user.signedIn && user.loaded && user.communities === 0;
}
