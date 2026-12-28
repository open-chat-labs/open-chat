import { expect, type Locator } from "@playwright/test";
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
    const builder = await openPrizeBuilder(host);
    if (host.tree === "mobile") {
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

/** Opens the prize builder on the open chat: a dialog in v3 desktop, a pushed screen in v3 mobile. */
export async function openPrizeBuilder({ page, tree }: User): Promise<Locator> {
    await page.getByRole("button", { name: "Add to message" }).click();
    if (tree === "mobile") {
        await page
            .getByRole("group", { name: "Attach" })
            .getByRole("button", { name: "Prize" })
            .click();
        return page.getByRole("region", { name: "Prize" });
    }
    await page.getByRole("menuitem", { name: "Prize message" }).click();
    return page.getByRole("dialog", { name: "Create a prize" });
}

/**
 * Posts a prize of `shares` (e8s of ICP, one for each winner) that ends in `endsInMs`, through
 * `host`'s client: the builder's shortest runs an hour. Returns what it takes from the host's wallet.
 */
export async function postShortPrize(
    host: User,
    groupId: string,
    shares: bigint[],
    endsInMs: number,
): Promise<bigint> {
    const fee = 10_000n;
    const fund = shares.reduce((total, share) => total + share, 0n);
    // OpenChat's 5%, and a transfer for each winner
    const amountE8s = fund + fund / 20n + fee * BigInt(shares.length);
    const outcome = await host.page.evaluate(
        ({ groupId, shares, fund, amountE8s, fee, endsInMs, ledger }) =>
            window.__ocTest!.client.sendContent(
                { chatId: { kind: "group_chat", groupId } },
                {
                    kind: "prize_content_initial",
                    endDate: BigInt(Date.now() + endsInMs),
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
                        amountE8s,
                        feeE8s: fee,
                        createdAtNanos: BigInt(Date.now()) * 1_000_000n,
                    },
                    amount: fund,
                    fees: amountE8s - fund + 2n * fee,
                    prizes: shares,
                },
            ),
        { groupId, shares, fund, amountE8s, fee, endsInMs, ledger: ICP_LEDGER },
    );
    expect(outcome.kind).toBe("posted");
    // the fund's own transfer, and the approval before it
    return amountE8s + 2n * fee;
}

/**
 * Posts a prize of 0.5 ICP for one winner, open for a day, in `host`'s group, through their client:
 * the setup for specs about one someone else made. The host has the ICP, and has the group open.
 */
export async function postPrize(host: User, groupId: string): Promise<void> {
    await postShortPrize(host, groupId, [50_000_000n], 86_400_000);
}
