import { buildUserAvatarUrl, ownUserAvatarUrl } from "@client";

/**
 * Someone's own picture from their profile (`ownUserAvatarUrl`): their avatar, a system user's
 * fixed picture, or none, where both new UIs show their swatch (the user's decision, 2026-11-10)
 * and the old trees a generated identicon.
 */
export function profileAvatarUrl(
    blobUrlPattern: string,
    userId: string,
    avatarId: bigint | undefined,
): string | undefined {
    return ownUserAvatarUrl({ blobUrl: buildUserAvatarUrl(blobUrlPattern, userId, avatarId) });
}
