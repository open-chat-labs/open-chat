import { expect } from "@playwright/test";
import { ICP_LEDGER } from "./money";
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

/**
 * Posts a prize of 0.5 ICP for one winner, open for a day, in `host`'s group, through their client:
 * the setup for specs about one someone else made. The host has the ICP, and has the group open.
 */
export async function postPrize(host: User, groupId: string): Promise<void> {
    const outcome = await host.page.evaluate(
        async ({ groupId, ledger }) => {
            const now = Date.now();
            const [fund, transferFee] = [50_000_000n, 10_000n];
            // the winner's transfer fee and OpenChat's 5% (@client's prizeCosts), with the fund;
            // the fund's own transfer and its approval, besides
            const prizeFees = transferFee + (fund * 5n) / 100n;
            return window.__ocTest!.client.sendContent(
                { chatId: { kind: "group_chat", groupId } },
                {
                    kind: "prize_content_initial",
                    endDate: BigInt(now + 86_400_000),
                    diamondOnly: false,
                    lifetimeDiamondOnly: false,
                    uniquePersonOnly: false,
                    streakOnly: 0,
                    minChitEarned: 0,
                    minAccountAgeMs: 0,
                    excludedUsers: [],
                    transfer: {
                        kind: "pending",
                        ledger,
                        token: "ICP",
                        recipient: groupId,
                        amountE8s: fund + prizeFees,
                        feeE8s: transferFee,
                        createdAtNanos: BigInt(now) * 1_000_000n,
                    },
                    amount: fund,
                    fees: prizeFees + 2n * transferFee,
                    prizes: [fund],
                },
            );
        },
        { groupId, ledger: ICP_LEDGER },
    );
    expect(outcome.kind, JSON.stringify(outcome)).toBe("posted");
}
