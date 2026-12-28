import type { Locator } from "@playwright/test";
import type { User } from "./users";

/** Opens the open chat's header menu: desktop's More options in the conversation, a phone's Chat options. */
export async function openChatMenu(user: User): Promise<Locator> {
    if (user.tree === "desktop") {
        await user.page.getByRole("main").getByRole("button", { name: "More options" }).click();
    } else {
        await user.page.getByRole("button", { name: "Chat options" }).click();
    }
    return user.page.getByRole("menu");
}

/** Picks `item` from the open chat's header menu. */
export async function chatMenuItem(user: User, item: string): Promise<void> {
    await openChatMenu(user);
    await user.page.getByRole("menuitem", { name: item }).click();
}
