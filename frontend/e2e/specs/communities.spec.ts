import { createCommunity } from "../fixtures/communities";
import { expectMessage, sendText } from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import type { User } from "../fixtures/users";

// Communities and Explore (#10550 phase 3). Making a community needs a Diamond member, and v3
// mobile can't make one yet, so specs make theirs through a Diamond member's client.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** Finds the community by searching Explore and opens its preview. */
async function findInExplore(user: User, name: string) {
    // by the name's unique part: searches take short terms
    const term = name.split(" ").pop()!;
    if (user.tree === "desktop") {
        await user.page.goto("/communities");
        await user.page.getByPlaceholder("Search by name or description").fill(term);
    } else {
        await user.page.goto("/communities");
        await user.page.getByPlaceholder("Search communities").fill(term);
    }
    await user.page
        .getByRole("button", { name: new RegExp(name) })
        .first()
        .click();
}

/** Joins the community from its preview, opened by its URL. */
async function joinCommunity(user: User, communityId: string, name: string) {
    await user.page.goto(`/community/${communityId}`);
    if (user.tree === "desktop") {
        await user.page
            .getByRole("region", { name: new RegExp(`^Previewing ${name}`) })
            .getByRole("button", { name: "Join community", exact: true })
            .click();
        await expect(user.page.getByText(`You joined ${name}`).first()).toBeVisible();
    } else {
        await user.page.getByRole("button", { name: "Join community", exact: true }).click();
        await expect(user.page.getByRole("button", { name: "Join community" })).toHaveCount(0);
    }
}

test("a community a Diamond member makes can be found in Explore and joined", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b } = pair;
    const name = unique("e2e community");
    const communityId = await createCommunity(owner, name);

    await findInExplore(b, name);
    if (b.tree === "desktop") {
        // the preview bar is a region of its own
        await b.page
            .getByRole("region", { name: new RegExp(`^Previewing ${name}`) })
            .getByRole("button", { name: "Join community", exact: true })
            .click();
        await expect(b.page.getByText(`You joined ${name}`).first()).toBeVisible();
    } else {
        await b.page.getByRole("button", { name: "Join community", exact: true }).click();
    }
    await b.page
        .getByRole("button", { name: /^#?general\b/ })
        .first()
        .click();
    const text = unique("hello all");
    await sendText(b, text);

    await owner.page.goto(`/community/${communityId}`);
    await owner.page
        .getByRole("button", { name: /^#?general\b/ })
        .first()
        .click();
    await expectMessage(owner, text);
});

test("someone who leaves a community is gone from its members", async ({ users, pair }) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b } = pair;
    const name = unique("leaving");
    const communityId = await createCommunity(owner, name);
    await joinCommunity(b, communityId, name);

    if (b.tree === "desktop") {
        await b.page.getByRole("button", { name: "More options" }).first().click();
        await b.page.getByRole("menuitem", { name: "Leave community" }).click();
        await b.page.getByRole("dialog").getByRole("button", { name: "Leave community" }).click();
    } else {
        await b.page.getByRole("button", { name: "Community options" }).click();
        await b.page.getByRole("menuitem", { name: "Leave community" }).click();
    }

    // the owner's page counts the members (B's is left alone: a phone's Leave waits out an Undo)
    await owner.page.goto(`/community/${communityId}`);
    await expect(owner.page.getByText(/\b1 member\b/).first()).toBeVisible();
});
