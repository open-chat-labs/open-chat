import { afterEach, describe, expect, test, vi } from "vitest";

// A store the client builds at import time reads the screen width through
// matchMedia, which jsdom does not provide
vi.hoisted(() => {
    window.matchMedia = ((query: string) =>
        ({
            matches: false,
            media: query,
            addEventListener: () => {},
            removeEventListener: () => {},
            addListener: () => {},
            removeListener: () => {},
            onchange: null,
            dispatchEvent: () => false,
        }) as unknown as MediaQueryList) as typeof window.matchMedia;
});

import type { IdentityState } from "@shared";
import { OpenChat } from "./openchat";
import { signedInHere } from "./utils/signedInHere";

// #11247 invariant 3: main.ts picks "/"'s UI on a phone by this, before the session has loaded
describe("whether someone is signed in here", () => {
    afterEach(() => localStorage.clear());

    test("is what the identity last settled as, else whether a sign-in method was kept", () => {
        localStorage.clear();
        expect(signedInHere()).toBe(false);
        localStorage.setItem("openchat_selected_auth_provider", "passkey");
        expect(signedInHere()).toBe(true);

        const update = (state: IdentityState) =>
            OpenChat.prototype.updateIdentityState.call({} as OpenChat, state);
        update({ kind: "anon" });
        expect(signedInHere()).toBe(false);
        // invariant 4: the home page stays put until the account a sign-up is for is made
        update({ kind: "registering" });
        expect(signedInHere()).toBe(false);
        update({ kind: "logged_in" });
        expect(signedInHere()).toBe(true);
        update({ kind: "loading_user", registering: false });
        expect(signedInHere()).toBe(true);
    });
});
