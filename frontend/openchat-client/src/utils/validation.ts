import { i18nKey, type ResourceKey } from "@shared";

export function isDisplayNameValid(displayName: string): boolean {
    const MIN_DISPLAY_NAME_LENGTH = 3;
    const MAX_DISPLAY_NAME_LENGTH = 25;

    if (
        displayName.length < MIN_DISPLAY_NAME_LENGTH ||
        displayName.length > MAX_DISPLAY_NAME_LENGTH
    ) {
        return false;
    }

    const invalidChars = "@<>/\\#\"'`💎\f\n\r\t\v\u00A0\u2028\u2029";

    for (let i = 0; i < displayName.length; i++) {
        if (invalidChars.includes(displayName[i])) {
            return false;
        }
    }

    if (displayName.startsWith(" ") || displayName.endsWith(" ") || displayName.includes("  ")) {
        return false;
    }

    return true;
}

const MIN_USERNAME_LENGTH = 5;
const MAX_USERNAME_LENGTH = 20;

export function isUsernameValid(displayName: string): boolean {
    if (displayName.length < MIN_USERNAME_LENGTH || displayName.length > MAX_USERNAME_LENGTH) {
        return false;
    }

    const validChars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_";

    for (let i = 0; i < displayName.length; i++) {
        if (!validChars.includes(displayName[i])) {
            return false;
        }
    }

    if (displayName.startsWith("_") || displayName.endsWith("_") || displayName.includes("__")) {
        return false;
    }

    return true;
}

/** Why `username` can't be a username (isUsernameValid), or undefined when it can. */
export function usernameFailure(username: string): ResourceKey | undefined {
    if (isUsernameValid(username)) return undefined;
    if (username.length < MIN_USERNAME_LENGTH) return i18nKey("register.usernameTooShort");
    if (username.length > MAX_USERNAME_LENGTH) return i18nKey("register.usernameTooLong");
    return i18nKey("register.usernameInvalid");
}
