import { invoke } from "@tauri-apps/api/core";

/**
 * The phone's own text size, as a factor of the default: iOS's Dynamic Type, or Android's font
 * scale (the part the WebView doesn't already apply through its text zoom). The iOS app sends a
 * font-scale-change event, `{ scale }`, when it changes. Rejects on a shell older than the command.
 */
export async function getFontScale(): Promise<number | undefined> {
    const reply = await invoke<{ scale?: unknown }>("plugin:oc|get_font_scale");
    return typeof reply.scale === "number" ? reply.scale : undefined;
}
