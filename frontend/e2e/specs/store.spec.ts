import { paymentGate } from "../fixtures/gates";
import { createPublicGroup, groupOfTwo } from "../fixtures/groups";
import { expect, test } from "../fixtures/pair";
import { openGroup } from "../fixtures/routes";

// App store builds (#10550 phase 3, epic #10363): what an app store build of v3 mobile leaves out
// (utils/features.ts). They run in v3-store, against a store build: OC_E2E_STORE=true npm test.
// Store builds are the apps, which run v3 mobile, so there's no desktop project for them.

test.skip(
    process.env.OC_E2E_STORE !== "true",
    "needs an app store build: OC_E2E_STORE=true npm test",
);

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

test("a store build's composer offers no prize, crypto transfer or swap", async ({ pair }) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("store"));
    await openGroup(a, groupId);

    await a.page.getByRole("button", { name: "Add to message" }).click();
    const attach = a.page.getByRole("group", { name: "Attach" });
    await expect(attach.getByRole("button", { name: "Poll" })).toBeVisible();
    for (const name of ["Prize", "Send crypto", "Swap"]) {
        await expect(attach.getByRole("button", { name, exact: true })).toHaveCount(0);
    }
});

test("a store build has no wallet", async ({ pair }) => {
    const { a } = pair;
    await a.page.goto("/");
    const tabs = a.page.getByRole("tablist");
    await expect(tabs.getByRole("tab", { name: /^Chats/ })).toBeVisible();
    await expect(tabs.getByRole("tab", { name: /^Wallet/ })).toHaveCount(0);

    // its address lands on Chats
    await a.page.goto("/wallet");
    await expect(tabs.getByRole("tab", { name: /^Chats/ })).toHaveAttribute(
        "aria-selected",
        "true",
    );
});

test("a store build's Diamond screen offers no purchase", async ({ users }) => {
    const user = await users.signedIn("basic");
    await user.page.goto("/profile_summary?diamond");
    await expect(user.page.getByText("Diamond").first()).toBeVisible();
    await expect(
        user.page.getByRole("button", { name: /^(Upgrade to|Extend) Diamond$/ }),
    ).toHaveCount(0);
});

test("a store build can't pay a payment gate", async ({ users, pair }) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b } = pair;
    const name = unique("paid");
    const groupId = await createPublicGroup(owner, name, paymentGate(1));

    await openGroup(b, groupId);
    await b.page.getByRole("button", { name: "Review and join" }).click();
    const sheet = b.page.getByRole("dialog", { name: `Join ${name}` });
    await expect(sheet.getByText("A payment this app can't make")).toBeVisible();
    await expect(sheet.getByRole("button", { name: /and join$|^Join group$/ })).toBeDisabled();
});
