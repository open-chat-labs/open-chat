import { expect, type Page } from "@playwright/test";
import { openOtherWays, type Credential, type User } from "./users";

// Signing in with Internet Identity. The e2e seed installs II's test build with its CAPTCHA off
// (replica/replica.mjs installInternetIdentity); it asks for a passkey, which a virtual
// authenticator on its popup gives. Its pages need `bypassCSP` on the person's browser context:
// over plain http its Content Security Policy blocks its own scripts.

/** What `users.add` needs for a person who'll use Internet Identity. */
export const internetIdentityContext = { bypassCSP: true };

/** A virtual authenticator on II's popup, holding `passkey` if there is one. */
async function authenticatorOn(user: User, popup: Page, passkey?: Credential) {
    const cdp = await user.context.newCDPSession(popup);
    await cdp.send("WebAuthn.enable");
    const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
        options: {
            protocol: "ctap2",
            transport: "internal",
            hasResidentKey: true,
            hasUserVerification: true,
            isUserVerified: true,
            automaticPresenceSimulation: true,
        },
    });
    if (passkey) await cdp.send("WebAuthn.addCredential", { authenticatorId, credential: passkey });
    return { cdp, authenticatorId };
}

/**
 * Opens OpenChat's sign-in, picks Internet Identity and goes through its popup: creating a new
 * identity, or with `passkey`, using the one it unlocks. Returns the identity's passkey, so another
 * browser can sign in with it. The person is then signed in to OpenChat, or asked to create an
 * account if the identity has none.
 */
export async function signInWithInternetIdentity(
    user: User,
    passkey?: Credential,
): Promise<Credential> {
    const page = user.page;
    await openOtherWays(user);
    const popupOpened = page.waitForEvent("popup");
    await page
        .getByRole("button", {
            name: user.tree === "desktop" ? "Internet ID" : "Sign in with Internet Identity",
        })
        .click();
    const popup = await popupOpened;
    const { cdp, authenticatorId } = await authenticatorOn(user, popup, passkey);

    await popup.getByRole("button", { name: "Continue with passkey" }).click();
    const choice = popup.getByRole("dialog");
    if (passkey) {
        await choice.getByRole("button", { name: "Use existing identity" }).click();
    } else {
        await choice.getByRole("button", { name: "Create new identity" }).click();
        await choice.getByRole("textbox", { name: "Identity name" }).fill("e2e");
        await choice.getByRole("button", { name: "Create identity" }).click();
    }
    const done = popup.getByRole("button", { name: "Continue", exact: true });
    await expect(done).toBeVisible();
    const { credentials } = await cdp.send("WebAuthn.getCredentials", { authenticatorId });
    const closed = popup.waitForEvent("close");
    await done.click();
    await closed;
    return credentials[0] as Credential;
}
