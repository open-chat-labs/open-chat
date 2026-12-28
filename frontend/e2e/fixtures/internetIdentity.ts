import { expect } from "@playwright/test";
import type { User } from "./users";

// Signing in with Internet Identity, as the suite's network has it (replica/replica.mjs): a dev
// build, which in place of a passkey asks for a "seed index" in a browser prompt. Each number is
// one identity, so a test's identity is the number it answers with.

/** A seed index nobody else in the run is likely to pick: each run starts from the snapshot. */
export function freshIdentitySeed(): number {
    return 1 + Math.floor(Math.random() * 1_000_000);
}

/**
 * Opens OpenChat's sign-in, picks Internet Identity and goes through its popup as the identity
 * with seed index `seed`: creating it, or with `existing`, using it from a browser that has never
 * seen it. The person is then signed in to OpenChat, or asked to create an account if the
 * identity has none.
 */
export async function signInWithInternetIdentity(
    user: User,
    seed: number,
    existing = false,
): Promise<void> {
    const page = user.page;
    await page.goto("/home");
    await page.getByRole("button", { name: "Sign in" }).first().click();
    const popupOpened = page.waitForEvent("popup");
    await page.getByRole("button", { name: "Internet ID" }).click();
    const popup = await popupOpened;
    // the prompt stops its window until it's answered
    popup.on("dialog", (dialog) => void dialog.accept(String(seed)));

    await popup.getByRole("button", { name: "Continue with passkey" }).click();
    const choice = popup.getByRole("dialog");
    if (existing) {
        await choice.getByRole("button", { name: "Use existing identity" }).click();
    } else {
        await choice.getByRole("button", { name: "Create new identity" }).click();
        await choice.getByRole("textbox", { name: "Identity name" }).fill("e2e");
        await choice.getByRole("button", { name: "Create identity" }).click();
    }
    const done = popup.getByRole("button", { name: "Continue", exact: true });
    await expect(done).toBeVisible();
    const closed = popup.waitForEvent("close");
    await done.click();
    await closed;
}
