import type { User } from "./users";

/**
 * Picks `item` from the open chat's header menu: desktop's More options in the conversation, a
 * phone's Chat options.
 */
export async function chatMenuItem(user: User, item: string): Promise<void> {
    if (user.tree === "desktop") {
        await user.page.getByRole("main").getByRole("button", { name: "More options" }).click();
    } else {
        await user.page.getByRole("button", { name: "Chat options" }).click();
    }
    await user.page.getByRole("menuitem", { name: item }).click();
}

/** Picks Copy link from the open chat's header menu, which desktop calls Copy URL. */
export async function copyChatLink(user: User): Promise<void> {
    await chatMenuItem(user, user.tree === "desktop" ? "Copy URL" : "Copy link");
}
