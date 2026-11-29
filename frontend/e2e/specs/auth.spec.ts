import {
    freshUsername,
    passkeyOf,
    signIn,
    signUp,
    test,
    userIdOf,
    expect,
} from "../fixtures/users";
import { internetIdentityContext, signInWithInternetIdentity } from "../fixtures/internetIdentity";
import { ownReplica, seedMeta } from "../replica/replica.mjs";

test("a new user signs up with a passkey and signs back in with it on another device", async ({
    users,
}) => {
    const first = await users.add("first");
    await signUp(first, freshUsername("e2eauth"));
    const userId = await userIdOf(first);

    const again = await users.add("again");
    await signIn(again, await passkeyOf(first));
    expect(await userIdOf(again)).toBe(userId);
});

test("someone new signs up with Internet Identity, and signs back in with it on another device @desktop-only", async ({
    users,
}) => {
    test.skip(
        !ownReplica || !seedMeta()?.internetIdentity,
        "needs the seed's Internet Identity build: see the README",
    );
    const first = await users.add("first", internetIdentityContext);
    const passkey = await signInWithInternetIdentity(first);
    expect(passkey).toBeDefined();

    // a new identity has no account yet
    const username = freshUsername("ii");
    const dialog = first.page.getByRole("dialog", { name: "Create your account" });
    await dialog.getByPlaceholder("Choose a username").fill(username);
    await expect(dialog.getByRole("status")).toHaveText("Available");
    await dialog.getByRole("button", { name: "Continue" }).click();
    await expect.poll(() => userIdOf(first), { timeout: 90_000 }).not.toBeUndefined();
    const userId = await userIdOf(first);

    // a browser that has never seen them, with the identity's passkey: their account, not a new one
    const second = await users.add("second", internetIdentityContext);
    await signInWithInternetIdentity(second, passkey);
    await expect.poll(() => userIdOf(second), { timeout: 90_000 }).toBe(userId);
    await expect(
        second.page.getByRole("button", { name: new RegExp(`@${username}$`) }),
    ).toBeVisible();
    await expect(second.page.getByRole("dialog", { name: "Create your account" })).toHaveCount(0);
});
