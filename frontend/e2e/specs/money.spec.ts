import { groupOfTwo } from "../fixtures/groups";
import { expectMessage, messageAction, messageRow, sendText } from "../fixtures/messages";
import { fundIcp, icpBalance } from "../fixtures/money";
import { expect, test } from "../fixtures/pair";
import { openDirectChat, openGroup } from "../fixtures/routes";

// Tips, prizes and Diamond (#10550 phase 3). The money moves on the suite's replica, in its test
// ICP (fixtures/money.ts). v3 mobile can't tip, build a prize or buy Diamond yet, so these are
// desktop's; a phone claiming a prize is its own spec.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

test("a tip reaches the message's author, shown on the message and in their wallet @desktop-only", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    await fundIcp(a, 1);
    const groupId = await groupOfTwo(a, b, idB, unique("tips"));
    const text = unique("tip me");
    await openGroup(b, groupId);
    await sendText(b, text);
    await openGroup(a, groupId);
    await expectMessage(a, text);
    const before = await icpBalance(b);

    await messageAction(a, text, "tip");
    const dialog = a.page.getByRole("dialog", { name: "Tip" });
    await dialog.getByRole("textbox", { name: "Amount" }).fill("0.1");
    await dialog.getByRole("button", { name: "Send" }).click();
    await expect(dialog).toBeHidden();

    await expect(messageRow(b, text)).toContainText(/0\.10?\s*ICP/);
    await expect.poll(() => icpBalance(b)).toBe(before + 10_000_000n);
});

test("a prize made in the builder can be claimed by the group's member @desktop-only", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    await fundIcp(a, 2);
    const groupId = await groupOfTwo(a, b, idB, unique("prizes"));
    await openGroup(a, groupId);
    const before = await icpBalance(b);

    await a.page.getByRole("button", { name: "Add to message" }).click();
    await a.page.getByRole("menuitem", { name: "Prize message" }).click();
    const builder = a.page.getByRole("dialog", { name: "Create a prize" });
    await builder.getByRole("textbox", { name: "Total prize amount" }).fill("0.5");
    // one winner, so the whole prize is B's (it starts at 20, in random amounts)
    await builder.getByRole("button", { name: /^Winners/ }).click();
    await builder.getByLabel("Number of winners").fill("1");
    await builder.getByRole("button", { name: "Attach prize" }).click();
    await a.page.getByRole("button", { name: "Send message" }).click();

    await openGroup(b, groupId);
    await b.page.getByRole("button", { name: "Claim prize" }).click();
    await expect(b.page.getByText("You won").first()).toBeVisible();
    await expect.poll(() => icpBalance(b)).toBe(before + 50_000_000n);
});

test("someone who buys Diamond with ICP becomes a Diamond member @desktop-only", async ({
    users,
}) => {
    // their own person: a purchase can't be undone
    const buyer = await users.signedIn("buyer");
    await fundIcp(buyer, 100);
    // the rail's own-profile button, then Profile's Diamond row
    await buyer.page.goto("/");
    await buyer.page.getByRole("button", { name: new RegExp(`@${buyer.username}$`) }).click();
    await buyer.page.getByRole("button", { name: /^Diamond/ }).click();

    await buyer.page.getByRole("button", { name: "Upgrade to Diamond" }).click();
    await buyer.page.getByRole("button", { name: /One month/ }).click();
    await buyer.page.getByRole("button", { name: /^Confirm 1 month membership/ }).click();

    await expect(buyer.page.getByText(/^Diamond until/).first()).toBeVisible();
    const status = await buyer.page.evaluate(
        async () => (await window.__ocTest!.client.getCurrentUser()).diamondStatus?.kind,
    );
    expect(status).toBe("active");
});

test("ICP sent in a direct chat reaches the other person's wallet @desktop-only", async ({
    pair,
}) => {
    const { a, b, idA, idB } = pair;
    await fundIcp(a, 1);
    await openDirectChat(b, idA);
    await sendText(b, unique("hello"));
    await openDirectChat(a, idB);
    const before = await icpBalance(b);

    await a.page.getByRole("button", { name: "Add to message" }).click();
    await a.page.getByRole("menuitem", { name: "Send crypto" }).click();
    const dialog = a.page.getByRole("dialog", { name: "Send crypto" });
    await dialog.getByRole("textbox", { name: "Amount" }).fill("0.2");
    await dialog.getByRole("button", { name: "Attach" }).click();
    // Send crypto asks once more before attaching: transfers can't be reversed (#10813)
    await a.page.getByRole("button", { name: "Confirm", exact: true }).click();
    await a.page.getByRole("button", { name: "Send message" }).click();

    await expect.poll(() => icpBalance(b)).toBe(before + 20_000_000n);
});

test("ICP sent to someone's wallet shows in it", async ({ users }) => {
    // their own person, so the balance is just what's sent here
    const user = await users.signedIn("holder");
    await fundIcp(user, 3);
    await user.page.goto("/wallet");
    // the ICP row, holding the amount as its own text (its value and rate run into it otherwise)
    const row = user.page.getByRole("button", { name: /ICP/ }).first();
    await expect(row.getByText("3", { exact: true })).toBeVisible();
});
