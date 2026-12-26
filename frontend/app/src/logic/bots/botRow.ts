import type { ExternalBotLike } from "@client";
import { swatchFor } from "@src/logic/swatch";

/** A bot as the library's lists show it (MemberRow): installed, one to add, or one to pick. */
export function botRow(bot: ExternalBotLike) {
    return {
        id: bot.id,
        variant: "bot" as const,
        title: bot.name,
        subtitle: bot.definition.description,
        color: swatchFor(bot.id),
        image: bot.avatarUrl,
    };
}
