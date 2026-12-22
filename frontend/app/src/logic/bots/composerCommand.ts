import type { BotCommandResult, FlattenedCommand, MessageContext } from "@client";
import type { ComposerCommand } from "@openchat/ui/src/lib/types";
import type { CommandPicker } from "./commandPicker.svelte";

/** The same while it's the same command of the same bot. */
export function commandKey(command: FlattenedCommand): string {
    return command.kind === "external_bot"
        ? `${command.botId}/${command.name}`
        : `openchat/${command.name}`;
}

/**
 * A command as the composer's command list shows it: its name, what it does, its parameters (the
 * required ones marked) and its bot, as the old selectors do; the built-in bot's names and
 * descriptions are resource keys, a bot's own are text (`text` gives a key's words, and other
 * text as it is).
 */
export function composerCommand(
    command: FlattenedCommand,
    text: (keyOrText: string) => string,
): ComposerCommand {
    return {
        key: commandKey(command),
        name: command.name,
        description:
            command.description === undefined || command.description === ""
                ? undefined
                : text(command.description),
        botName: text(command.botName),
        avatar: command.kind === "external_bot" ? command.avatarUrl : undefined,
        params: command.params.map((p) => ({ name: text(p.name), required: p.required })),
    };
}

/**
 * Picks the command the composer's list shows as `key`, of those offered: resolves true once it's
 * on its way (the composer's text goes), false if it's dropped (the text stays). `onRunning` gets
 * one that runs straight away; one that asks for its arguments first runs from the form.
 */
export async function pickComposerCommand(
    picker: Pick<CommandPicker, "pick">,
    context: MessageContext,
    offered: FlattenedCommand[],
    key: string,
    onRunning: (result: Promise<BotCommandResult>) => void,
): Promise<boolean> {
    const command = offered.find((c) => commandKey(c) === key);
    if (command === undefined) return false;
    const pick = await picker.pick(context, offered, command);
    switch (pick.kind) {
        case "sent":
            onRunning(pick.result);
            return true;
        case "needs_args":
            return pick.sent;
        case "gone":
            return false;
    }
}
