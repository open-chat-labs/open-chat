import type { User } from "./users";

/**
 * Makes an ICP prize in the builder, split equally, and sends it in the open chat. `diamondOnly`
 * keeps it to Diamond members, and `exclude` (a username) can't claim it. A builder starts from the
 * settings its user last used, so the host is a person of the test's own.
 */
export async function sendPrize(
    host: User,
    prize: { icp: string; winners: number; diamondOnly?: boolean; exclude?: string },
): Promise<void> {
    const { page } = host;
    await page.getByRole("button", { name: "Add to message" }).click();
    if (host.tree === "mobile") {
        await page
            .getByRole("group", { name: "Attach" })
            .getByRole("button", { name: "Prize" })
            .click();
        const builder = page.getByRole("region", { name: "Prize" });
        await builder.getByRole("textbox", { name: "Total prize" }).fill(prize.icp);
        await builder
            .getByRole("textbox", { name: "Number of winners" })
            .fill(String(prize.winners));
        if (prize.diamondOnly) {
            await builder.getByRole("checkbox", { name: "Diamond", exact: true }).click();
        }
        await builder.getByRole("button", { name: /^More options/ }).click();
        const more = page.getByRole("dialog", { name: "More options" });
        await more.getByRole("switch", { name: /^Equal split/ }).click();
        if (prize.exclude !== undefined) {
            await more.getByPlaceholder("Exclude someone").fill(prize.exclude);
            await more.getByRole("button", { name: `@${prize.exclude}`, exact: true }).click();
        }
        await more.getByRole("button", { name: "Done" }).click();
        await builder.getByRole("button", { name: /^Attach .* prize$/ }).click();
    } else {
        await page.getByRole("menuitem", { name: "Prize message" }).click();
        const builder = page.getByRole("dialog", { name: "Create a prize" });
        await builder.getByRole("textbox", { name: "Total prize amount" }).fill(prize.icp);
        await builder.getByRole("button", { name: /^Winners/ }).click();
        await builder.getByLabel("Number of winners").fill(String(prize.winners));
        await builder.getByRole("switch", { name: /^Split evenly/ }).click();
        if (prize.diamondOnly) {
            await builder.getByRole("button", { name: /^Who can claim/ }).click();
            await builder.getByRole("button", { name: "Diamond", exact: true }).click();
        }
        if (prize.exclude !== undefined) {
            await builder.getByRole("button", { name: /^Excluded/ }).click();
            await builder.getByPlaceholder("Search for a user to exclude").fill(prize.exclude);
            await builder.getByRole("button", { name: prize.exclude, exact: true }).click();
        }
        await builder.getByRole("button", { name: "Attach prize" }).click();
    }
    await page.getByRole("button", { name: "Send message" }).click();
}
